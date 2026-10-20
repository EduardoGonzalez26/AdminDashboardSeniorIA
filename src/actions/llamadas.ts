"use server";

/**
 * Módulo 4 — Llamadas (lista filtrable + transcript).
 * El listado se sirve desde `public.llamadas` (poblada por el worker de sync).
 * El transcript se obtiene en vivo de ElevenLabs por `conversation_id`.
 */
import { safeAction } from "@/lib/result";
import { requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getConversationTranscript } from "@/lib/elevenlabs";
import { requireRow } from "@/lib/guard";
import { conUsuarioResuelto, resolverUsuarios } from "@/lib/join";
import { normalizePagination, paginated } from "@/lib/pagination";
import { ValidationError } from "@/lib/errors";
import { parseInput, uuidSchema } from "@/lib/validation";
import type {
  ActionResult,
  GetLlamadaInput,
  LlamadaListItem,
  LlamadaRow,
  ListLlamadasInput,
  Paginated,
  Transcript,
} from "@/types/contracts";

export async function listLlamadas(
  input: ListLlamadasInput = {},
): Promise<ActionResult<Paginated<LlamadaListItem>>> {
  return safeAction(async () => {
    await requireReadAccess();
    const client = getServiceClient();
    const { page, pageSize, from, to } = normalizePagination(input);

    let query = client.from("llamadas").select("*", { count: "exact" });

    if (input.q?.trim()) {
      const q = input.q.trim();
      query = query.or(`from_number.ilike.%${q}%,to_number.ilike.%${q}%`);
    }
    if (input.numero) query = query.eq("from_number", input.numero);
    if (input.direccion) query = query.eq("direccion", input.direccion);
    if (input.estado) query = query.eq("estado", input.estado);
    if (input.tipo) query = query.eq("tipo_llamada", input.tipo);
    if (input.usuarioId) query = query.eq("usuario_id", input.usuarioId);
    if (input.desde) query = query.gte("fecha_inicio", input.desde);
    if (input.hasta) query = query.lte("fecha_inicio", input.hasta);

    const { data, count, error } = await query
      .order("fecha_inicio", { ascending: input.order === "asc", nullsFirst: false })
      .range(from, to);

    if (error) throw new Error(error.message);

    const rows = (data ?? []) as LlamadaRow[];
    const usuarios = await resolverUsuarios(rows);
    const items = conUsuarioResuelto(rows, usuarios);

    return paginated<LlamadaListItem>(items, count ?? 0, page, pageSize);
  });
}

export async function getLlamada(
  input: GetLlamadaInput,
): Promise<ActionResult<LlamadaRow>> {
  return safeAction(async (): Promise<LlamadaRow> => {
    await requireReadAccess();
    const id = parseInput(uuidSchema, input.id);
    return requireRow<LlamadaRow>("llamadas", id);
  });
}

export async function getTranscript(input: {
  conversationId: string;
}): Promise<ActionResult<Transcript>> {
  return safeAction(async (): Promise<Transcript> => {
    await requireReadAccess();
    if (!input?.conversationId?.trim()) {
      throw new ValidationError("conversationId es requerido");
    }
    return getConversationTranscript(input.conversationId.trim());
  });
}
