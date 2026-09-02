"use server";

/**
 * Módulo 3 — Usuarios (tabla + detalle + edición + desactivación).
 *
 * Anti-IDOR: toda operación valida el id de entrada y la existencia del
 * registro antes de leer/escribir. Toda escritura queda en `auditoria_admin`.
 */
import { safeAction } from "@/lib/result";
import { requireAdmin } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getClientIp, registrarAuditoria } from "@/lib/audit";
import { requireContratante, requireRow } from "@/lib/guard";
import { normalizePagination, paginated } from "@/lib/pagination";
import {
  desactivarUsuarioSchema,
  parseInput,
  updateUsuarioSchema,
  uuidSchema,
} from "@/lib/validation";
import type {
  ActionResult,
  BitacoraRow,
  ContratanteRow,
  CuidadorRow,
  DesactivarUsuarioInput,
  ListUsuariosInput,
  MemoriaUsuarioRow,
  Paginated,
  RecordatorioRow,
  AlertaRow,
  UpdateUsuarioInput,
  UsuarioDetalle,
  UsuarioRow,
} from "@/types/contracts";

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

export async function listUsuarios(
  input: ListUsuariosInput = {},
): Promise<ActionResult<Paginated<UsuarioRow>>> {
  return safeAction(async () => {
    await requireAdmin();
    const client = getServiceClient();
    const { page, pageSize, from, to } = normalizePagination(input);

    let query = client.from("usuarios").select("*", { count: "exact" });

    if (input.q?.trim()) {
      const q = input.q.trim();
      query = query.or(
        `nombre.ilike.%${q}%,apodo.ilike.%${q}%,telefono_whatsapp.ilike.%${q}%`,
      );
    }
    if (input.activo !== undefined) query = query.eq("activo", input.activo);
    if (input.arquetipo) query = query.eq("arquetipo", input.arquetipo);
    if (input.contratanteId) {
      query = query.eq("contratante_id", input.contratanteId);
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: input.order === "asc" })
      .range(from, to);

    if (error) throw new Error(error.message);
    return paginated<UsuarioRow>(
      (data ?? []) as UsuarioRow[],
      count ?? 0,
      page,
      pageSize,
    );
  });
}

export async function getUsuario(
  input: { id: string },
): Promise<ActionResult<UsuarioDetalle>> {
  return safeAction(async (): Promise<UsuarioDetalle> => {
    await requireAdmin();
    const id = parseInput(uuidSchema, input.id);
    const client = getServiceClient();

    const usuario = await requireRow<UsuarioRow>("usuarios", id);

    const [memoria, recordatorios, cuidadores, bitacora, alertas, contratante] =
      await Promise.all([
        client
          .from("memoria_usuario")
          .select("*")
          .eq("usuario_id", id)
          .order("created_at", { ascending: false })
          .limit(200),
        client
          .from("recordatorios")
          .select("*")
          .eq("usuario_id", id)
          .order("created_at", { ascending: false })
          .limit(200),
        client.from("cuidadores").select("*").eq("usuario_id", id),
        client
          .from("bitacora")
          .select("*")
          .eq("usuario_id", id)
          .order("created_at", { ascending: false })
          .limit(200),
        client
          .from("alertas_bienestar")
          .select("*")
          .eq("usuario_id", id)
          .order("created_at", { ascending: false })
          .limit(100),
        usuario.contratante_id
          ? client
              .from("contratantes")
              .select("*")
              .eq("id", usuario.contratante_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

    return {
      usuario,
      memoria: (memoria.data ?? []) as MemoriaUsuarioRow[],
      recordatorios: (recordatorios.data ?? []) as RecordatorioRow[],
      cuidadores: (cuidadores.data ?? []) as CuidadorRow[],
      bitacora: (bitacora.data ?? []) as BitacoraRow[],
      alertas: (alertas.data ?? []) as AlertaRow[],
      contratante: (contratante.data ?? null) as ContratanteRow | null,
    };
  });
}

export async function updateUsuario(
  input: UpdateUsuarioInput,
): Promise<ActionResult<UsuarioRow>> {
  return safeAction(async (): Promise<UsuarioRow> => {
    const admin = await requireAdmin();
    const data = parseInput(updateUsuarioSchema, input);
    const client = getServiceClient();

    const { id, ...rawPatch } = data;
    const patch = stripUndefined(rawPatch as Record<string, unknown>);

    const antes = await requireRow<UsuarioRow>("usuarios", id);
    if (patch.contratante_id) {
      await requireContratante(patch.contratante_id as string, client);
    }

    const { data: updated, error } = await client
      .from("usuarios")
      .update(patch)
      .eq("id", id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "editar",
      entidad: "usuario",
      entidadId: id,
      antes: antes as unknown as Record<string, unknown>,
      despues: updated as unknown as Record<string, unknown>,
      ip: await getClientIp(),
    });

    return updated as UsuarioRow;
  });
}

export async function desactivarUsuario(
  input: DesactivarUsuarioInput,
): Promise<ActionResult<{ id: string; activo: boolean }>> {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const data = parseInput(desactivarUsuarioSchema, input);
    const client = getServiceClient();

    const antes = await requireRow<UsuarioRow>("usuarios", data.id);

    const { data: updated, error } = await client
      .from("usuarios")
      .update({ activo: false })
      .eq("id", data.id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await registrarAuditoria({
      adminId: admin.id,
      accion: "desactivar",
      entidad: "usuario",
      entidadId: data.id,
      antes: antes as unknown as Record<string, unknown>,
      despues: {
        ...(updated as unknown as Record<string, unknown>),
        razon_desactivacion: data.razon ?? null,
      },
      ip: await getClientIp(),
    });

    return { id: data.id, activo: false };
  });
}
