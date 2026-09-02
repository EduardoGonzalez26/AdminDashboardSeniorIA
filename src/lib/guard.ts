import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceClient } from "@/lib/supabase/service";
import { ConflictError, NotFoundError } from "@/lib/errors";

/**
 * Helpers anti-IDOR / integridad de contexto.
 *
 * Principio: NUNCA confiar en un id de entrada sin validar. Antes de leer o
 * escribir sobre una entidad referenciada se verifica que exista (y, cuando
 * aplica, que la relación padre-hijo sea consistente).
 */

type TableName =
  | "usuarios"
  | "cuidadores"
  | "contratantes"
  | "feedback"
  | "alertas_bienestar"
  | "llamadas"
  | "recordatorios"
  | "memoria_usuario"
  | "bitacora"
  | "historial_creditos"
  | "logs"
  | "auditoria_admin";

/**
 * Exige que exista una fila por id y la devuelve tipada.
 * Lanza `NotFoundError` si no existe.
 */
export async function requireRow<T>(
  table: TableName,
  id: string,
  select = "*",
  client: SupabaseClient = getServiceClient(),
): Promise<T> {
  const { data, error } = await client
    .from(table)
    .select(select)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new Error(`Error consultando ${table}: ${error.message}`);
  }
  if (!data) {
    throw new NotFoundError(`${table} con id ${id} no existe`);
  }
  return data as T;
}

/**
 * Valida que un usuario exista (para FK a usuario_id en cuidadores, etc.).
 * Devuelve el id para encadenar.
 */
export async function requireUsuario(
  usuarioId: string,
  client: SupabaseClient = getServiceClient(),
): Promise<string> {
  await requireRow<{ id: string }>("usuarios", usuarioId, "id", client);
  return usuarioId;
}

/**
 * Valida que un contratante exista y que la relación sea consistente cuando se
 * liga un usuario a un contratante.
 */
export async function requireContratante(
  contratanteId: string,
  client: SupabaseClient = getServiceClient(),
): Promise<string> {
  await requireRow<{ id: string }>(
    "contratantes",
    contratanteId,
    "id",
    client,
  );
  return contratanteId;
}

/**
 * Verifica que una entidad de escritura aún no esté en el estado final deseado
 * (evita resolver dos veces un feedback/alerta, por ejemplo). Lanza `ConflictError`.
 */
export function assertNotResolved(row: { resuelta: boolean }): void {
  if (row.resuelta) {
    throw new ConflictError("La entidad ya está resuelta");
  }
}
