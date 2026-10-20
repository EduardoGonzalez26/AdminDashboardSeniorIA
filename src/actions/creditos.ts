"use server";

/**
 * Módulo 8 — Créditos (estado actual de ElevenLabs + historial en BD).
 */
import { safeAction } from "@/lib/result";
import { requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getSubscriptionUsage } from "@/lib/elevenlabs";
import { normalizePagination, paginated } from "@/lib/pagination";
import type {
  ActionResult,
  CreditosActuales,
  HistorialCreditosRow,
  ListHistorialCreditosInput,
  Paginated,
} from "@/types/contracts";

export async function getCreditos(): Promise<ActionResult<CreditosActuales>> {
  return safeAction(async (): Promise<CreditosActuales> => {
    await requireReadAccess();
    let usados: number | null = null;
    let total: number | null = null;
    let fuente: CreditosActuales["fuente"] = "desconocida";

    try {
      const sub = await getSubscriptionUsage();
      if (sub.character_limit != null) {
        usados = sub.character_count ?? 0;
        total = sub.character_limit;
        fuente = "elevenlabs";
      }
    } catch {
      // ElevenLabs no disponible: devolvemos nulos (no tumbamos la vista).
    }

    return {
      usados,
      total,
      restantes: total != null && usados != null ? total - usados : null,
      fuente,
    };
  });
}

export async function listHistorialCreditos(
  input: ListHistorialCreditosInput = {},
): Promise<ActionResult<Paginated<HistorialCreditosRow>>> {
  return safeAction(async () => {
    await requireReadAccess();
    const client = getServiceClient();
    const { page, pageSize, from, to } = normalizePagination(input);

    let query = client.from("historial_creditos").select("*", { count: "exact" });
    if (input.desde) query = query.gte("created_at", input.desde);
    if (input.hasta) query = query.lte("created_at", input.hasta);

    const { data, count, error } = await query
      .order("created_at", { ascending: input.order === "asc" })
      .range(from, to);

    if (error) throw new Error(error.message);

    const rows = ((data ?? []) as HistorialCreditosRow[]).map((r) => ({
      ...r,
      usados: Number(r.usados),
      total: Number(r.total),
    }));

    return paginated<HistorialCreditosRow>(rows, count ?? 0, page, pageSize);
  });
}
