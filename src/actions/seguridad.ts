"use server";

/**
 * Módulo 12 — Seguridad / Perfil.
 *
 * - Gestión de admins nominados (solo vía service role `auth.admin.*`).
 *   El signup público está DESHABILITADO; `createAdmin` es la única vía.
 * - MFA (TOTP): alta (enroll), verificación del factor, listado y baja.
 * - Cierre de sesión global (revoca refresh tokens).
 *
 * NOTA DE CONFIGURACIÓN (Supabase Dashboard):
 *   - El "Email OTP" como segundo factor NO es un factor MFA nativo de Supabase;
 *     los factores nativos son TOTP (app autenticadora) y Phone (SMS/Twilio).
 *     Aquí se implementa TOTP. Para OTP por email habría que montar un factor
 *     custom (fuera del alcance actual). Ver riesgos en la respuesta final.
 */
import { safeAction } from "@/lib/result";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createSessionClient,
  requireAdmin,
  toAdminInfo,
} from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getClientIp, registrarAuditoria } from "@/lib/audit";
import { ConflictError, ForbiddenError } from "@/lib/errors";
import {
  createAdminSchema,
  enableDisableAdminSchema,
  parseInput,
  unEnrollMfaSchema,
  verifyMfaEnrollmentSchema,
} from "@/lib/validation";
import type {
  ActionResult,
  AdminInfo,
  CreateAdminInput,
  MfaEnrollment,
  MfaFactor,
  VerifyMfaEnrollmentInput,
} from "@/types/contracts";

const MAX_ADMIN_PAGES = 100;

/**
 * Estado MFA real de un admin vía `auth.admin.mfa.listFactors`.
 *
 * `auth.admin.listUsers` NO devuelve los `factors` de cada usuario, por lo que
 * `toAdminInfo` no puede inferir el MFA de admins ajenos a la sesión (los ponía
 * en `false`). Aquí se consulta cada usuario individualmente — el número de
 * admins es pequeño, así que el coste N+1 es despreciable — y se devuelve `true`
 * solo si existe al menos un factor `verified` (TOTP/phone/webauthn).
 *
 * Si GoTrue no expone el endpoint o falla, se devuelve `false` sin tumbar el
 * listado (el campo `mfaEnabled` queda como mejor-esfuerzo).
 */
async function mfaEnabledFor(
  client: SupabaseClient,
  userId: string,
): Promise<boolean> {
  try {
    const { data, error } = await client.auth.admin.mfa.listFactors({ userId });
    if (error) return false;
    const factors = data?.factors ?? [];
    return factors.some((f) => f.status === "verified");
  } catch {
    return false;
  }
}

export async function listAdmins(): Promise<ActionResult<AdminInfo[]>> {
  return safeAction(async (): Promise<AdminInfo[]> => {
    await requireAdmin();
    const client = getServiceClient();
    const admins: AdminInfo[] = [];
    let page = 1;
    let keepGoing = true;

    while (keepGoing && page <= MAX_ADMIN_PAGES) {
      const { data, error } = await client.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error) throw new Error(error.message);

      for (const u of data.users) {
        const role = (u.app_metadata as { role?: unknown } | undefined)?.role;
        if (role !== "admin") continue;
        const info = toAdminInfo(u);
        info.mfaEnabled = await mfaEnabledFor(client, u.id);
        admins.push(info);
      }
      keepGoing = data.users.length === 200;
      page += 1;
    }

    return admins.sort((a, b) => a.email.localeCompare(b.email));
  });
}

export async function createAdmin(
  input: CreateAdminInput,
): Promise<ActionResult<AdminInfo>> {
  return safeAction(async (): Promise<AdminInfo> => {
    const admin = await requireAdmin();
    const data = parseInput(createAdminSchema, input);
    const client = getServiceClient();

    // email_confirm: true => no requiere confirmación manual; el rol se fija en
    // app_metadata para que `requireAdmin` lo valide en cada operación.
    const { data: created, error } = await client.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { nombre: data.nombre ?? null },
      app_metadata: { role: "admin" },
    });

    if (error) {
      if (/already registered/i.test(error.message)) {
        throw new ConflictError("Ya existe una cuenta con ese email");
      }
      throw new Error(error.message);
    }

    await registrarAuditoria({
      adminId: admin.id,
      accion: "crear",
      entidad: "usuario", // un admin es un auth.user; ver nota de riesgos
      entidadId: created.user.id,
      antes: null,
      despues: { email: data.email, role: "admin", nombre: data.nombre ?? null },
      ip: await getClientIp(),
    });

    return toAdminInfo(created.user);
  });
}

export async function disableAdmin(
  input: { id: string },
): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const { id } = parseInput(enableDisableAdminSchema, input);
    if (admin.id === id) {
      throw new ForbiddenError("No puedes deshabilitar tu propia cuenta");
    }
    const client = getServiceClient();

    // Ban efectivo de ~100 años (Supabase no ofrece "disable" sin ban).
    const { error } = await client.auth.admin.updateUserById(id, {
      ban_duration: "876600h",
    });
    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "desactivar",
      entidad: "usuario",
      entidadId: id,
      antes: null,
      despues: { banned: true },
      ip: await getClientIp(),
    });

    return { id };
  });
}

export async function enableAdmin(
  input: { id: string },
): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const { id } = parseInput(enableDisableAdminSchema, input);
    const client = getServiceClient();

    const { error } = await client.auth.admin.updateUserById(id, {
      ban_duration: "none",
    });
    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "editar",
      entidad: "usuario",
      entidadId: id,
      antes: null,
      despues: { banned: false },
      ip: await getClientIp(),
    });

    return { id };
  });
}

/* ------------------------------ MFA (TOTP) ------------------------------ */

export async function enrollMfa(): Promise<ActionResult<MfaEnrollment>> {
  return safeAction(async (): Promise<MfaEnrollment> => {
    await requireAdmin();
    const client = await createSessionClient();

    const { data, error } = await client.auth.mfa.enroll({ factorType: "totp" });
    if (error) throw new Error(error.message);

    return {
      id: data.id,
      type: "totp",
      totpUri: data.totp?.uri ?? "",
      secret: data.totp?.secret ?? "",
    };
  });
}

export async function verifyMfaEnrollment(
  input: VerifyMfaEnrollmentInput,
): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    await requireAdmin();
    const data = parseInput(verifyMfaEnrollmentSchema, input);
    const client = await createSessionClient();

    const challenge = await client.auth.mfa.challenge({ factorId: data.factorId });
    if (challenge.error) throw new Error(challenge.error.message);

    const verify = await client.auth.mfa.verify({
      factorId: data.factorId,
      challengeId: challenge.data.id,
      code: data.code,
    });
    if (verify.error) {
      throw new ConflictError("Código inválido; el factor no se activó");
    }

    // Nota: supabase-js no expone una API para renombrar el factor (`mfa.update`
    // no existe); `name` se acepta pero no se persiste por ahora.
    return { id: data.factorId };
  });
}

export async function listMfaFactors(): Promise<ActionResult<MfaFactor[]>> {
  return safeAction(async (): Promise<MfaFactor[]> => {
    await requireAdmin();
    const client = await createSessionClient();

    const { data, error } = await client.auth.mfa.listFactors();
    if (error) throw new Error(error.message);

    return (data.all ?? []).map((f) => ({
      id: f.id,
      type: f.factor_type,
      friendlyName: f.friendly_name ?? null,
      status: f.status,
    }));
  });
}

export async function unEnrollMfa(
  input: { factorId: string },
): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    await requireAdmin();
    const { factorId } = parseInput(unEnrollMfaSchema, input);
    const client = await createSessionClient();

    const { error } = await client.auth.mfa.unenroll({ factorId });
    if (error) throw new Error(error.message);

    return { id: factorId };
  });
}

/* ------------------------- Cierre de sesión global ------------------------- */

export async function logoutAll(): Promise<ActionResult<null>> {
  return safeAction(async () => {
    await requireAdmin();
    const client = await createSessionClient();
    // scope 'global' revoca TODOS los refresh tokens de este admin.
    const { error } = await client.auth.signOut({ scope: "global" });
    if (error) throw new Error(error.message);
    return null;
  });
}
