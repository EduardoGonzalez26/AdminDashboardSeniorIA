"use server";

/**
 * Módulo 11 — Auditoría (historial de acciones admin).
 * Solo lectura; filtrable por admin/entidad/acción/fecha.
 */
import { safeAction } from "@/lib/result";
import { requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { normalizePagination, paginated } from "@/lib/pagination";
import type {
  ActionResult,
  AuditoriaRow,
  ListAuditoriaInput,
  Paginated,
} from "@/types/contracts";

export async function listAuditoria(
  input: ListAuditoriaInput = {},
): Promise<ActionResult<Paginated<AuditoriaRow>>> {
  return safeAction(async () => {
    await requireReadAccess();
    const client = getServiceClient();
    const { page, pageSize, from, to } = normalizePagination(input);

    let query = client.from("auditoria_admin").select("*", { count: "exact" });

    if (input.adminId) query = query.eq("admin_id", input.adminId);
    if (input.entidad) query = query.eq("entidad", input.entidad);
    if (input.accion) query = query.eq("accion", input.accion);
    if (input.desde) query = query.gte("created_at", input.desde);
    if (input.hasta) query = query.lte("created_at", input.hasta);

    const { data, count, error } = await query
      .order("created_at", { ascending: input.order === "asc" })
      .range(from, to);

    if (error) throw new Error(error.message);
    return paginated<AuditoriaRow>(
      (data ?? []) as AuditoriaRow[],
      count ?? 0,
      page,
      pageSize,
    );
  });
}
