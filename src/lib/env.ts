import { z } from "zod";

/**
 * Validación perezosa de variables de entorno (SÓLO SERVIDOR).
 *
 * Se valida en tiempo de ejecución (no en import), de modo que `next build` no
 * falle si el entorno aún no tiene secretos. `getServerEnv()` lanza si falta
 * o es inválida una variable requerida.
 */
const serverEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url("NEXT_PUBLIC_SUPABASE_URL debe ser una URL válida"),
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(1, "SUPABASE_SERVICE_ROLE_KEY es requerida (solo servidor)"),
  // Opcional: se usa para el flujo de sesión; si no, se cae a service role.
  SUPABASE_ANON_KEY: z.string().min(1).optional(),
  TWILIO_ACCOUNT_SID: z.string().min(1).optional(),
  TWILIO_AUTH_TOKEN: z.string().min(1).optional(),
  TWILIO_PHONE_NUMBER: z.string().optional(),
  ELEVENLABS_API_KEY: z.string().min(1).optional(),
  ELEVENLABS_AGENT_ID: z.string().optional(),
  WORKER_SYNC_INTERVAL_MS: z.coerce.number().positive().default(300_000),
  WORKER_LOGS_PURGE_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Variables de entorno inválidas o faltantes: ${details}`);
  }
  cached = parsed.data;
  return cached;
}

/** Reinicia la caché (útil en tests). */
export function resetServerEnvCache(): void {
  cached = null;
}
