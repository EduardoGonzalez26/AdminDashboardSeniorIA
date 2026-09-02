import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceClient } from "@/lib/supabase/service";

/**
 * Resolución "decorativa" de `usuario_id` → `usuarios(nombre, telefono_whatsapp)`
 * para enriquecer listados sin tocar los Row base (que reflejan las columnas
 * reales de Postgres).
 *
 * Diseño:
 *   - Una SOLA consulta para todos los `usuario_id` de la página (evita N+1).
 *   - No falla la acción si el join falla: se registra en consola y se devuelve
 *     el listado sin los campos decorativos (los campos son opcionales).
 *   - Los ids se deduplican con un `Set`.
 */

interface UsuarioResumen {
  id: string;
  nombre: string;
  telefono_whatsapp: string;
}

export type UsuarioVinculado = {
  nombre: string;
  telefono_whatsapp: string;
};

/**
 * Devuelve un `Map` de `usuario_id` → `{ nombre, telefono_whatsapp }` para los
 * ids presentes en `rows`. Si no hay ids o la consulta falla, devuelve un mapa
 * vacío (no lanza).
 */
export async function resolverUsuarios(
  rows: ReadonlyArray<{ usuario_id?: string | null }>,
  client: SupabaseClient = getServiceClient(),
): Promise<Map<string, UsuarioVinculado>> {
  const ids = [
    ...new Set(
      rows
        .map((r) => r.usuario_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];

  const result = new Map<string, UsuarioVinculado>();
  if (ids.length === 0) return result;

  const { data, error } = await client
    .from("usuarios")
    .select("id, nombre, telefono_whatsapp")
    .in("id", ids);

  if (error) {
    console.error("[join] no se pudieron resolver usuarios:", error.message);
    return result;
  }

  for (const u of (data ?? []) as UsuarioResumen[]) {
    result.set(u.id, { nombre: u.nombre, telefono_whatsapp: u.telefono_whatsapp });
  }
  return result;
}

/**
 * Mezcla las filas con los campos decorativos (`usuario_nombre`,
 * `usuario_telefono`). Conserva la fila original y solo añade campos nuevos.
 */
export function conUsuarioResuelto<T extends { usuario_id?: string | null }>(
  rows: T[],
  usuarios: Map<string, UsuarioVinculado>,
): Array<T & { usuario_nombre: string | null; usuario_telefono: string | null }> {
  return rows.map((row) => {
    const u = row.usuario_id ? usuarios.get(row.usuario_id) : undefined;
    return {
      ...row,
      usuario_nombre: u?.nombre ?? null,
      usuario_telefono: u?.telefono_whatsapp ?? null,
    };
  });
}
