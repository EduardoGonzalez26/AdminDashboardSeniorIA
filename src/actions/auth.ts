"use server";

/**
 * Módulo 1 — Auth (Login / MFA / Logout).
 *
 * Flujo:
 *   1. `loginWithPassword` -> si el admin tiene MFA activo devuelve
 *      `{ status: "mfa_required", factorId }`; si no, establece sesión.
 *   2. `verifyMfaOtp` -> completa el segundo factor (challenge + verify).
 *   3. `logout` -> cierra sesión (local o global).
 *
 * La confirmación de email es OBLIGATORIA (config del proyecto). El signup
 * público está deshabilitado; los admins se crean vía `seguridad.createAdmin`.
 */
import { AuthError, RateLimitError, ValidationError } from "@/lib/errors";
import {
  guardLogin,
  guardMfa,
  recordLoginFailure,
  recordLoginSuccess,
  recordMfaFailure,
  recordMfaSuccess,
} from "@/lib/rate-limit";
import { safeAction } from "@/lib/result";
import { createSessionClient, toAdminInfo } from "@/lib/supabase/auth";
import { loginSchema, logoutSchema, parseInput, verifyMfaOtpSchema } from "@/lib/validation";
import type {
  ActionResult,
  AdminInfo,
  LoginInput,
  LoginResult,
  LogoutInput,
  VerifyMfaOtpInput,
} from "@/types/contracts";

interface MfaErrorShape {
  code?: string;
  mfa?: { factors?: { id: string }[] };
}

export async function loginWithPassword(
  input: LoginInput,
): Promise<ActionResult<LoginResult>> {
  return safeAction(async (): Promise<LoginResult> => {
    const data = parseInput(loginSchema, input);

    // Rate limiting / lockout ANTES de tocar Supabase (por IP + email).
    await guardLogin(data.email);

    const client = await createSessionClient();
    const { error } = await client.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });

    if (error) {
      const err = error as MfaErrorShape;
      // Segundo factor requerido (MFA TOTP): la contraseña ERA correcta.
      if (err.code === "mfa_login_required" && err.mfa?.factors?.length) {
        await recordLoginSuccess(data.email);
        return { status: "mfa_required", factorId: err.mfa.factors[0].id };
      }
      if (
        err.code === "over_request_rate_limit" ||
        err.code === "over_email_send_rate_limit"
      ) {
        // Throttle propio de Supabase (no es una credencial inválida).
        throw new RateLimitError(
          "Demasiados intentos de inicio de sesión. Espera unos minutos.",
        );
      }
      // invalid_credentials u otro => mensaje genérico (no filtrar qué falló)
      // y se contabiliza el fallo para el lockout.
      await recordLoginFailure(data.email);
      throw new AuthError("Credenciales inválidas");
    }

    await recordLoginSuccess(data.email);
    return { status: "ok", email: data.email };
  });
}

export async function verifyMfaOtp(
  input: VerifyMfaOtpInput,
): Promise<ActionResult<{ email: string }>> {
  return safeAction(async () => {
    const data = parseInput(verifyMfaOtpSchema, input);

    // Rate limiting de MFA (por IP + factorId; el email aún no está en sesión).
    await guardMfa(data.factorId);

    const client = await createSessionClient();

    const challenge = await client.auth.mfa.challenge({ factorId: data.factorId });
    if (challenge.error) {
      throw new AuthError("No se pudo iniciar el reto MFA");
    }

    const verify = await client.auth.mfa.verify({
      factorId: data.factorId,
      challengeId: challenge.data.id,
      code: data.code,
    });
    if (verify.error) {
      await recordMfaFailure(data.factorId);
      throw new ValidationError("Código OTP inválido o expirado");
    }

    await recordMfaSuccess(data.factorId);
    const {
      data: { user },
    } = await client.auth.getUser();
    return { email: user?.email ?? "" };
  });
}

export async function logout(
  input: LogoutInput = {},
): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const data = parseInput(logoutSchema, input);
    const client = await createSessionClient();
    const { error } = await client.auth.signOut({
      scope: data.scope ?? "local",
    });
    if (error) throw new AuthError("No se pudo cerrar la sesión");
    return null;
  });
}

/**
 * Identidad del usuario actual (para gate del layout en el cliente).
 * Devuelve `null` si no hay sesión o el usuario no es `admin`/`manager`
 * (sin error). Incluye el `role` real para que el frontend distinga
 * `admin` (escritura + seguridad) de `manager` (solo lectura).
 */
export async function getCurrentAdminAction(): Promise<
  ActionResult<AdminInfo | null>
> {
  return safeAction(async () => {
    const client = await createSessionClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) return null;
    const role = (user.app_metadata as { role?: unknown } | undefined)?.role;
    if (role !== "admin" && role !== "manager") return null;
    return toAdminInfo(user);
  });
}
