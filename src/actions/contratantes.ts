"use server";

/**
 * Módulo 10b — Contratantes (gestión CRUD con auditoría + anti-IDOR).
 */
import { safeAction } from "@/lib/result";
import { requireAdmin, requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getClientIp, registrarAuditoria } from "@/lib/audit";
import { requireRow } from "@/lib/guard";
import { normalizePagination, paginated } from "@/lib/pagination";
import {
  createContratanteSchema,
  parseInput,
  updateContratanteSchema,
  uuidSchema,
} from "@/lib/validation";
import type {
  ActionResult,
  ContratanteRow,
  CreateContratanteInput,
  ListContratantesInput,
  Paginated,
  UpdateContratanteInput,
} from "@/types/contracts";

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

export async function listContratantes(
  input: ListContratantesInput = {},
): Promise<ActionResult<Paginated<ContratanteRow>>> {
  return safeAction(async () => {
    await requireReadAccess();
    const client = getServiceClient();
    const { page, pageSize, from, to } = normalizePagination(input);

    let query = client.from("contratantes").select("*", { count: "exact" });

    if (input.q?.trim()) {
      const q = input.q.trim();
      query = query.or(
        `nombre_completo.ilike.%${q}%,email.ilike.%${q}%,telefono.ilike.%${q}%`,
      );
    }
    if (input.estadoMembresia) {
      query = query.eq("estado_membresia", input.estadoMembresia);
    }
    if (input.plan) query = query.eq("plan_contratado", input.plan);

    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) throw new Error(error.message);
    return paginated<ContratanteRow>(
      (data ?? []) as ContratanteRow[],
      count ?? 0,
      page,
      pageSize,
    );
  });
}

export async function createContratante(
  input: CreateContratanteInput,
): Promise<ActionResult<ContratanteRow>> {
  return safeAction(async (): Promise<ContratanteRow> => {
    const admin = await requireAdmin();
    const data = parseInput(createContratanteSchema, input);
    const client = getServiceClient();

    const { data: created, error } = await client
      .from("contratantes")
      .insert(data)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "crear",
      entidad: "contratante",
      entidadId: created.id,
      antes: null,
      despues: created as unknown as Record<string, unknown>,
      ip: await getClientIp(),
    });

    return created as ContratanteRow;
  });
}

export async function updateContratante(
  input: UpdateContratanteInput,
): Promise<ActionResult<ContratanteRow>> {
  return safeAction(async (): Promise<ContratanteRow> => {
    const admin = await requireAdmin();
    const data = parseInput(updateContratanteSchema, input);
    const client = getServiceClient();

    const { id, ...rawPatch } = data;
    const patch = stripUndefined(rawPatch as Record<string, unknown>);

    const antes = await requireRow<ContratanteRow>("contratantes", id);

    const { data: updated, error } = await client
      .from("contratantes")
      .update(patch)
      .eq("id", id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "editar",
      entidad: "contratante",
      entidadId: id,
      antes: antes as unknown as Record<string, unknown>,
      despues: updated as unknown as Record<string, unknown>,
      ip: await getClientIp(),
    });

    return updated as ContratanteRow;
  });
}

export async function deleteContratante(
  input: { id: string },
): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const id = parseInput(uuidSchema, input.id);
    const client = getServiceClient();

    const antes = await requireRow<ContratanteRow>("contratantes", id);

    const { error } = await client.from("contratantes").delete().eq("id", id);
    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "eliminar",
      entidad: "contratante",
      entidadId: id,
      antes: antes as unknown as Record<string, unknown>,
      despues: null,
      ip: await getClientIp(),
    });

    return { id };
  });
}
