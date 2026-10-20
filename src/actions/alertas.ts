"use server";

/**
 * Módulo 7 — Alertas de bienestar (lista + resolver).
 */
import { safeAction } from "@/lib/result";
import { requireAdmin, requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getClientIp, registrarAuditoria } from "@/lib/audit";
import { assertNotResolved, requireRow } from "@/lib/guard";
import { conUsuarioResuelto, resolverUsuarios } from "@/lib/join";
import { normalizePagination, paginated } from "@/lib/pagination";
import { parseInput, resolverAlertaSchema } from "@/lib/validation";
import type {
  ActionResult,
  AlertaListItem,
  AlertaRow,
  ListAlertasInput,
  Paginated,
  ResolverAlertaInput,
} from "@/types/contracts";

export async function listAlertas(
  input: ListAlertasInput = {},
): Promise<ActionResult<Paginated<AlertaListItem>>> {
  return safeAction(async () => {
    await requireReadAccess();
    const client = getServiceClient();
    const { page, pageSize, from, to } = normalizePagination(input);

    let query = client.from("alertas_bienestar").select("*", { count: "exact" });

    if (input.resuelta !== undefined) {
      query = query.eq("resuelta", input.resuelta);
    }
    if (input.tipo) query = query.eq("tipo", input.tipo);
    if (input.usuarioId) query = query.eq("usuario_id", input.usuarioId);

    const { data, count, error } = await query
      .order("created_at", { ascending: input.order === "asc" })
      .range(from, to);

    if (error) throw new Error(error.message);

    const rows = (data ?? []) as AlertaRow[];
    const usuarios = await resolverUsuarios(rows);
    const items = conUsuarioResuelto(rows, usuarios);

    return paginated<AlertaListItem>(items, count ?? 0, page, pageSize);
  });
}

export async function resolverAlerta(
  input: ResolverAlertaInput,
): Promise<ActionResult<AlertaRow>> {
  return safeAction(async (): Promise<AlertaRow> => {
    const admin = await requireAdmin();
    const data = parseInput(resolverAlertaSchema, input);
    const client = getServiceClient();

    const antes = await requireRow<AlertaRow>("alertas_bienestar", data.id);
    assertNotResolved(antes);

    const { data: updated, error } = await client
      .from("alertas_bienestar")
      .update({ resuelta: true })
      .eq("id", data.id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "resolver",
      entidad: "alerta",
      entidadId: data.id,
      antes: antes as unknown as Record<string, unknown>,
      despues: {
        ...(updated as unknown as Record<string, unknown>),
        resolucion: data.resolucion ?? null,
      },
      ip: await getClientIp(),
    });

    return updated as AlertaRow;
  });
}
