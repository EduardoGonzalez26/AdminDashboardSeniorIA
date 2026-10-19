import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";

/**
 * Cliente Supabase con SERVICE ROLE — SOLO SERVIDOR/WORKER.
 *
 * ⚠️ No importar desde componentes cliente.
 *
 * - Hace bypass de RLS (acceso total a las tablas del dashboard).
 * - NUNCA se expone al navegador. Solo se importa desde Server Actions,
 *   Route Handlers, Server Components o el worker (proceso Node).
 * - Deliberadamente NO se importa `server-only`: el worker (`tsx`) también usa
 *   este módulo y ese paquete puede romper su resolución fuera de Next.
 * - Sin persistencia de sesión ni auto-refresh (no aplica a service role).
 */
let serviceClient: SupabaseClient | null = null;

export function getServiceClient(): SupabaseClient {
  if (serviceClient) return serviceClient;
  const env = getServerEnv();
  serviceClient = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );
  return serviceClient;
}

/**
 * Reinicia el cliente (útil en tests / recarga de configuración).
 */
export function resetServiceClient(): void {
  serviceClient = null;
}
