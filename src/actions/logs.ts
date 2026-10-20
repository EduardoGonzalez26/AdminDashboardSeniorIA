"use server";

/**
 * Módulo 9 — Logs / Errores (solo últimos 72 h).
 * La purga de >72h la hace pg_cron (migración 0004); aquí se aplica un filtro
 * adicional como defensa.
 */
import { safeAction } from "@/lib/result";
import { requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { normalizePagination, paginated } from "@/lib/pagination";
import type {
  ActionResult,
  ListLogsInput,
  LogRow,
  Paginated,
} from "@/types/contracts";

export async function listLogs(
  input: ListLogsInput = {},
): Promise<ActionResult<Paginated<LogRow>>> {
  return safeAction(async () => {
    await requireReadAccess();
    const client = getServiceClient();
    const { page, pageSize, from, to } = normalizePagination(input);

    // Retención 72h (defensa en profundidad; pg_cron ya purga).
    const desde72h = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();

    let query = client
      .from("logs")
      .select("*", { count: "exact" })
      .gte("created_at", desde72h);

    if (input.nivel) query = query.eq("nivel", input.nivel);
    if (input.servicio) query = query.eq("servicio", input.servicio);
    if (input.q?.trim()) {
      query = query.ilike("mensaje", `%${input.q.trim()}%`);
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: input.order === "asc" })
      .range(from, to);

    if (error) throw new Error(error.message);
    return paginated<LogRow>(
      (data ?? []) as LogRow[],
      count ?? 0,
      page,
      pageSize,
    );
  });
}
