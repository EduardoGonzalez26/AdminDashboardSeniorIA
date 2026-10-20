"use server";

/**
 * Módulo 6 — Quejas / Feedback (bandeja + resolver).
 * Resolver = `feedback.resuelta = true` + auditoría.
 */
import { safeAction } from "@/lib/result";
import { requireAdmin, requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getClientIp, registrarAuditoria } from "@/lib/audit";
import { assertNotResolved, requireRow } from "@/lib/guard";
import { conUsuarioResuelto, resolverUsuarios } from "@/lib/join";
import { normalizePagination, paginated } from "@/lib/pagination";
import { parseInput, resolverFeedbackSchema } from "@/lib/validation";
import type {
  ActionResult,
  FeedbackListItem,
  FeedbackRow,
  ListFeedbackInput,
  Paginated,
  ResolverFeedbackInput,
} from "@/types/contracts";

export async function listFeedback(
  input: ListFeedbackInput = {},
): Promise<ActionResult<Paginated<FeedbackListItem>>> {
  return safeAction(async () => {
    await requireReadAccess();
    const client = getServiceClient();
    const { page, pageSize, from, to } = normalizePagination(input);

    let query = client.from("feedback").select("*", { count: "exact" });

    if (input.tipo) query = query.eq("tipo", input.tipo);
    if (input.origen) query = query.eq("origen", input.origen);
    if (input.sentimiento) query = query.eq("sentimiento", input.sentimiento);
    if (input.resuelta !== undefined) {
      query = query.eq("resuelta", input.resuelta);
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: input.order === "asc" })
      .range(from, to);

    if (error) throw new Error(error.message);

    const rows = (data ?? []) as FeedbackRow[];
    const usuarios = await resolverUsuarios(rows);
    const items = conUsuarioResuelto(rows, usuarios);

    return paginated<FeedbackListItem>(items, count ?? 0, page, pageSize);
  });
}

export async function resolverFeedback(
  input: ResolverFeedbackInput,
): Promise<ActionResult<FeedbackRow>> {
  return safeAction(async (): Promise<FeedbackRow> => {
    const admin = await requireAdmin();
    const data = parseInput(resolverFeedbackSchema, input);
    const client = getServiceClient();

    const antes = await requireRow<FeedbackRow>("feedback", data.id);
    assertNotResolved(antes);

    const { data: updated, error } = await client
      .from("feedback")
      .update({ resuelta: true })
      .eq("id", data.id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "resolver",
      entidad: "feedback",
      entidadId: data.id,
      antes: antes as unknown as Record<string, unknown>,
      despues: {
        ...(updated as unknown as Record<string, unknown>),
        resolucion: data.resolucion ?? null,
      },
      ip: await getClientIp(),
    });

    return updated as FeedbackRow;
  });
}
