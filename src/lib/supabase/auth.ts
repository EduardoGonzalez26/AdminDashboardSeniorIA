import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";
import { AuthError, ForbiddenError } from "@/lib/errors";
import type { AdminInfo } from "@/types/contracts";

/**
 * Roles de acceso al dashboard.
 *   - `admin`   → permisos completos (lectura + escritura + seguridad).
 *   - `manager` → solo lectura (listar/ver todos los módulos, sin escritura).
 */
export type Role = "admin" | "manager";

export interface AdminIdentity {
  id: string;
  email: string | undefined;
  role: Role;
}

/**
 * Lee el rol del claim `app_metadata.role` del usuario. Devuelve `null` si no
 * es un rol reconocido (`admin`/`manager`); no se confía en valores arbitrarios.
 */
function roleFromUser(user: User): Role | null {
  const role = (user.app_metadata as { role?: unknown } | undefined)?.role;
  return role === "admin" || role === "manager" ? role : null;
}

/**
 * =============================================================================
 * Configuración MANUAL REQUERIDA en el Dashboard de Supabase (ver también la
 * respuesta final del agente backend y supabase/README.md):
 *
 *  1. Authentication > Providers > Email:
 *       - "Confirm email" => OBLIGATORIO (on).
 *       - "Secure email change" => recomendado (on).
 *  2. Authentication > Sign In / Providers:
 *       - Deshabilitar el signup público (los admins se crean SOLO vía
 *         service role con `auth.admin.createUser` + `email_confirm: true`).
 *  3. Authentication > Multi-factor (MFA):
 *       - Habilitar TOTP (app autenticadora). NOTA: Supabase NO ofrece
 *         "Email OTP" como factor MFA nativo; los factores nativos son TOTP y
 *         Phone. Aquí se implementa TOTP (ver acciones de `seguridad`).
 *  4. Authentication > Hooks:
 *       - Crear el Custom Access Token Hook que mapea
 *         `app_metadata.role === 'admin'` -> `role = 'admin'` en el JWT
 *         (para que la RLS `TO admin` funcione por PostgREST). Ver README.
 *
 * El rol `admin` se valida en CADA operación vía claim `app_metadata` (aquí,
 * en el servidor). El redirect del cliente NO es seguridad.
 * =============================================================================
 */

function sessionKey(): string {
  const env = getServerEnv();
  // Para el flujo de sesión usamos la anon key si existe (canónico); si no,
  // caemos a service role. En ambos casos SOLO en servidor.
  return env.SUPABASE_ANON_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY;
}

/**
 * Cliente de sesión basado en cookies (@supabase/ssr), usado para:
 *   - login / MFA / logout
 *   - `getUser()` / validar rol `admin` en cada Server Action.
 */
export async function createSessionClient(): Promise<SupabaseClient> {
  const env = getServerEnv();
  const cookieStore = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, sessionKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // En Server Components no se pueden modificar cookies; las acciones
          // de auth (Server Actions) sí, que es donde se hace login/MFA/logout.
        }
      },
    },
  });
}

/**
 * Devuelve la identidad del usuario actual (admin o manager) con su `role`
 * real, o `null` si no hay sesión o el rol no es `admin`/`manager` (sin lanzar).
 */
export async function getCurrentAdmin(): Promise<AdminIdentity | null> {
  const client = await createSessionClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) return null;
  const role = roleFromUser(user);
  if (!role) return null;
  return { id: user.id, email: user.email, role };
}

/**
 * Guard de SOLO LECTURA: permite `admin` y `manager`.
 * Lanza `AuthError` (401) si no hay sesión o `ForbiddenError` (403) si el rol
 * no es `admin` ni `manager`. Devuelve la identidad con el `role` real.
 */
export async function requireReadAccess(): Promise<AdminIdentity> {
  const client = await createSessionClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();

  if (error || !user) {
    throw new AuthError("No hay sesión activa o expiró");
  }

  const role = roleFromUser(user);
  if (role !== "admin" && role !== "manager") {
    throw new ForbiddenError(
      "Requiere rol de administrador o de solo lectura (manager)",
    );
  }

  return { id: user.id, email: user.email, role };
}

/**
 * Guard de ESCRITURA/SEGURIDAD: SOLO `admin`.
 * Lanza `AuthError` (401) o `ForbiddenError` (403) si no es admin.
 */
export async function requireAdmin(): Promise<AdminIdentity> {
  const client = await createSessionClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();

  if (error || !user) {
    throw new AuthError("No hay sesión activa o expiró");
  }

  const role = roleFromUser(user);
  if (role !== "admin") {
    throw new ForbiddenError("Requiere rol de administrador");
  }

  return { id: user.id, email: user.email, role };
}

/** Convierte un `User` de Supabase Auth a `AdminInfo` para el frontend. */
export function toAdminInfo(user: User): AdminInfo {
  const factors = (user.factors as { id: string }[] | undefined) ?? [];
  // Rol real (admin/manager). Si el claim no es reconocible, degradamos a
  // "manager" (least-privilege): jamás conceder "admin" por defecto. Los
  // llamadores garantizan un rol válido, por lo que este fallback es defensivo.
  const role = roleFromUser(user) ?? "manager";
  return {
    id: user.id,
    email: user.email ?? "",
    role,
    nombre:
      (user.user_metadata as { nombre?: string } | undefined)?.nombre ?? null,
    mfaEnabled: factors.length > 0,
    createdAt: user.created_at ?? null,
    banned: Boolean(user.banned_until),
  };
}
