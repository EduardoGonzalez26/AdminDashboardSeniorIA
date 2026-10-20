"use server";

/**
 * Módulo 10a — Cuidadores (gestión CRUD con auditoría + anti-IDOR).
 */
import { safeAction } from "@/lib/result";
import { requireAdmin, requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getClientIp, registrarAuditoria } from "@/lib/audit";
import { requireRow, requireUsuario } from "@/lib/guard";
import { normalizePagination, paginated } from "@/lib/pagination";
import {
  createCuidadorSchema,
  parseInput,
  updateCuidadorSchema,
  uuidSchema,
} from "@/lib/validation";
import type {
  ActionResult,
  CreateCuidadorInput,
  CuidadorRow,
  ListCuidadoresInput,
  Paginated,
  UpdateCuidadorInput,
} from "@/types/contracts";

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

export async function listCuidadores(
  input: ListCuidadoresInput = {},
): Promise<ActionResult<Paginated<CuidadorRow>>> {
  return safeAction(async () => {
    await requireReadAccess();
    const client = getServiceClient();
    const { page, pageSize, from, to } = normalizePagination(input);

    let query = client.from("cuidadores").select("*", { count: "exact" });

    if (input.q?.trim()) {
      const q = input.q.trim();
      query = query.or(`nombre.ilike.%${q}%,telefono_whatsapp.ilike.%${q}%`);
    }
    if (input.usuarioId) query = query.eq("usuario_id", input.usuarioId);
    if (input.nivelEscalacion) {
      query = query.eq("nivel_escalacion", input.nivelEscalacion);
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) throw new Error(error.message);
    return paginated<CuidadorRow>(
      (data ?? []) as CuidadorRow[],
      count ?? 0,
      page,
      pageSize,
    );
  });
}

export async function createCuidador(
  input: CreateCuidadorInput,
): Promise<ActionResult<CuidadorRow>> {
  return safeAction(async (): Promise<CuidadorRow> => {
    const admin = await requireAdmin();
    const data = parseInput(createCuidadorSchema, input);
    const client = getServiceClient();

    if (data.usuario_id) {
      await requireUsuario(data.usuario_id, client);
    }

    const { data: created, error } = await client
      .from("cuidadores")
      .insert(data)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "crear",
      entidad: "cuidador",
      entidadId: created.id,
      antes: null,
      despues: created as unknown as Record<string, unknown>,
      ip: await getClientIp(),
    });

    return created as CuidadorRow;
  });
}

export async function updateCuidador(
  input: UpdateCuidadorInput,
): Promise<ActionResult<CuidadorRow>> {
  return safeAction(async (): Promise<CuidadorRow> => {
    const admin = await requireAdmin();
    const data = parseInput(updateCuidadorSchema, input);
    const client = getServiceClient();

    const { id, ...rawPatch } = data;
    const patch = stripUndefined(rawPatch as Record<string, unknown>);

    const antes = await requireRow<CuidadorRow>("cuidadores", id);
    if (patch.usuario_id) {
      await requireUsuario(patch.usuario_id as string, client);
    }

    const { data: updated, error } = await client
      .from("cuidadores")
      .update(patch)
      .eq("id", id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "editar",
      entidad: "cuidador",
      entidadId: id,
      antes: antes as unknown as Record<string, unknown>,
      despues: updated as unknown as Record<string, unknown>,
      ip: await getClientIp(),
    });

    return updated as CuidadorRow;
  });
}

export async function deleteCuidador(
  input: { id: string },
): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const id = parseInput(uuidSchema, input.id);
    const client = getServiceClient();

    const antes = await requireRow<CuidadorRow>("cuidadores", id);

    const { error } = await client.from("cuidadores").delete().eq("id", id);
    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "eliminar",
      entidad: "cuidador",
      entidadId: id,
      antes: antes as unknown as Record<string, unknown>,
      despues: null,
      ip: await getClientIp(),
    });

    return { id };
  });
}
