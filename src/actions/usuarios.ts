"use server";

/**
 * Módulo 3 — Usuarios (tabla + detalle + edición + desactivación + borrado).
 *
 * Anti-IDOR: toda operación valida el id de entrada y, salvo el borrado
 * definitivo (cuya existencia y confirmación valida la RPC), la existencia del
 * registro antes de leer/escribir. Toda escritura queda en `auditoria_admin`;
 * en el borrado la escribe la propia RPC dentro de su transacción.
 */
import { safeAction } from "@/lib/result";
import { requireAdmin, requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getClientIp, registrarAuditoria } from "@/lib/audit";
import { hashTelefonoE164 } from "@/lib/anonymization";
import {
  AppError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { requireContratante, requireRow } from "@/lib/guard";
import { normalizePagination, paginated } from "@/lib/pagination";
import {
  desactivarUsuarioSchema,
  eliminarUsuarioSchema,
  parseInput,
  updateUsuarioSchema,
  uuidSchema,
} from "@/lib/validation";
import type {
  ActionResult,
  AlertaRow,
  BitacoraRow,
  ContratanteRow,
  CuidadorRow,
  DesactivarUsuarioInput,
  EliminarUsuarioInput,
  EliminarUsuarioResultado,
  ListUsuariosInput,
  MemoriaUsuarioRow,
  Paginated,
  RecordatorioRow,
  UpdateUsuarioInput,
  UsuarioDetalle,
  UsuarioEliminarConteos,
  UsuarioEliminarImpacto,
  UsuarioRow,
} from "@/types/contracts";

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

interface ResultadoConteo {
  count: number | null;
  error: { message: string } | null;
}

/**
 * Extrae el total de una consulta `head: true` con `count: "exact"`.
 * Un error de PostgREST (p. ej. tabla opcional no aplicada) o un total nulo se
 * convierten en `Error` con el nombre de la tabla; `safeAction` lo oculta al
 * cliente y lo deja en los logs del servidor.
 */
function requireConteo(resultado: ResultadoConteo, tabla: string): number {
  if (resultado.error) {
    throw new Error(
      `No se pudo calcular el impacto de eliminación en "${tabla}": ${resultado.error.message}`,
    );
  }
  if (resultado.count === null) {
    throw new Error(
      `No se pudo calcular el impacto de eliminación en "${tabla}": la consulta no devolvió el total`,
    );
  }
  return resultado.count;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readConteo(conteos: Record<string, unknown>, key: string): number {
  const value = conteos[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(
      `La RPC eliminar_usuario_definitivo devolvió un conteo inválido para "${key}"`,
    );
  }
  return value;
}

/**
 * Valida en runtime la forma del `jsonb` de la RPC y mapea las claves
 * snake_case a camelCase. No se confía en el tipo `any` de Supabase.
 */
function parseEliminarUsuarioResultado(
  data: unknown,
): EliminarUsuarioResultado {
  if (!isRecord(data)) {
    throw new Error(
      "La RPC eliminar_usuario_definitivo no devolvió un resultado válido",
    );
  }

  const id = data.id;
  if (typeof id !== "string" || id.length === 0) {
    throw new Error(
      "La RPC eliminar_usuario_definitivo no devolvió un id válido",
    );
  }

  const conteos = data.conteos;
  if (!isRecord(conteos)) {
    throw new Error(
      "La RPC eliminar_usuario_definitivo no devolvió los conteos",
    );
  }

  return {
    id,
    conteos: {
      memoria: readConteo(conteos, "memoria"),
      recordatorios: readConteo(conteos, "recordatorios"),
      cuidadores: readConteo(conteos, "cuidadores"),
      bitacora: readConteo(conteos, "bitacora"),
      alertas: readConteo(conteos, "alertas"),
      feedback: readConteo(conteos, "feedback"),
      historiaVida: readConteo(conteos, "historia_vida"),
      llamadas: readConteo(conteos, "llamadas"),
      mensajesWhatsapp: readConteo(conteos, "whatsapp_mensajes"),
    },
  };
}

export async function listUsuarios(
  input: ListUsuariosInput = {},
): Promise<ActionResult<Paginated<UsuarioRow>>> {
  return safeAction(async () => {
    await requireReadAccess();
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
    await requireReadAccess();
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

/**
 * Previsualiza el impacto del borrado definitivo (solo lectura, no audita).
 *
 * Los conteos son una foto del momento y pueden variar por la actividad del
 * worker; la RPC es la autoridad final y recalcula todo dentro de su
 * transacción. Las tablas opcionales (`historia_vida`, `whatsapp_mensajes`)
 * dependen de que las migraciones estén aplicadas: si faltan, se lanza un
 * error interno en lugar de mostrar un 0 engañoso.
 *
 * Nota: esta previsualización cuenta llamadas/WhatsApp solo por `usuario_id`.
 * La RPC anonimiza además filas no ligadas (`usuario_id IS NULL`) cuyo teléfono
 * normalizado coincide con el del usuario, por lo que los conteos mostrados son
 * una estimación (normalmente menor) de lo que se anonimizará.
 */
export async function getUsuarioEliminarImpacto(
  input: { id: string },
): Promise<ActionResult<UsuarioEliminarImpacto>> {
  return safeAction(async (): Promise<UsuarioEliminarImpacto> => {
    await requireAdmin();
    const id = parseInput(uuidSchema, input.id);
    const client = getServiceClient();
    const usuario = await requireRow<UsuarioRow>("usuarios", id);

    const [
      memoria,
      recordatorios,
      cuidadores,
      bitacora,
      alertas,
      feedback,
      historiaVida,
      llamadas,
      mensajesWhatsapp,
    ] = await Promise.all([
      client
        .from("memoria_usuario")
        .select("id", { count: "exact", head: true })
        .eq("usuario_id", id),
      client
        .from("recordatorios")
        .select("id", { count: "exact", head: true })
        .eq("usuario_id", id),
      client
        .from("cuidadores")
        .select("id", { count: "exact", head: true })
        .eq("usuario_id", id),
      client
        .from("bitacora")
        .select("id", { count: "exact", head: true })
        .eq("usuario_id", id),
      client
        .from("alertas_bienestar")
        .select("id", { count: "exact", head: true })
        .eq("usuario_id", id),
      client
        .from("feedback")
        .select("id", { count: "exact", head: true })
        .eq("usuario_id", id),
      client
        .from("historia_vida")
        .select("id", { count: "exact", head: true })
        .eq("usuario_id", id),
      client
        .from("llamadas")
        .select("id", { count: "exact", head: true })
        .eq("usuario_id", id),
      client
        .from("whatsapp_mensajes")
        .select("id", { count: "exact", head: true })
        .eq("usuario_id", id),
    ]);

    const conteos: UsuarioEliminarConteos = {
      memoria: requireConteo(memoria, "memoria_usuario"),
      recordatorios: requireConteo(recordatorios, "recordatorios"),
      cuidadores: requireConteo(cuidadores, "cuidadores"),
      bitacora: requireConteo(bitacora, "bitacora"),
      alertas: requireConteo(alertas, "alertas_bienestar"),
      feedback: requireConteo(feedback, "feedback"),
      historiaVida: requireConteo(historiaVida, "historia_vida"),
      llamadas: requireConteo(llamadas, "llamadas"),
      mensajesWhatsapp: requireConteo(mensajesWhatsapp, "whatsapp_mensajes"),
    };

    return {
      id: usuario.id,
      nombre: usuario.nombre,
      telefonoWhatsapp: usuario.telefono_whatsapp,
      activo: usuario.activo,
      conteos,
    };
  });
}

/**
 * Borrado definitivo de un registro de `public.usuarios` (NO toca auth.users).
 *
 * La RPC valida existencia, confirmación del nombre, motivo y que el teléfono
 * no haya cambiado, y escribe la auditoría dentro de la MISMA transacción. Por
 * eso aquí NO se llama a `registrarAuditoria`: duplicaría la fila y podría
 * dejar constancia de un borrado que después revierte. `p_ip` viaja como
 * `inet`; sin header, null.
 *
 * La lectura previa del usuario y el envío de `p_telefono_esperado` permiten a
 * la RPC comparar contra la fila bloqueada (`FOR UPDATE`) y abortar si el
 * número cambió entre esta lectura y la confirmación. Así no se registra una
 * supresión con un teléfono obsoleto ni se anonimizan filas del número nuevo.
 *
 * `p_telefono_hash` es el HMAC-SHA256 del teléfono normalizado E.164 (o null si
 * no normaliza). Sin `ANONYMIZATION_PEPPER` válido el borrado falla cerrado:
 * continuar sin supresión permitiría la reingesta de PII en el siguiente sync.
 */
export async function eliminarUsuario(
  input: EliminarUsuarioInput,
): Promise<ActionResult<EliminarUsuarioResultado>> {
  return safeAction(async (): Promise<EliminarUsuarioResultado> => {
    const admin = await requireAdmin();
    const data = parseInput(eliminarUsuarioSchema, input);
    const client = getServiceClient();
    const ip = await getClientIp();

    // Lectura previa: necesaria para calcular el hash y para que la RPC
    // revalide el teléfono contra la fila bloqueada (p_telefono_esperado).
    const usuario = await requireRow<UsuarioRow>("usuarios", data.id);

    let telefonoHash: string | null;
    try {
      telefonoHash = hashTelefonoE164(usuario.telefono_whatsapp);
    } catch (err) {
      // Falla cerrada: sin pepper no se puede registrar la supresión y el
      // worker no podría cerrar la reingesta de PII (C1).
      throw new AppError(
        "INTERNAL",
        "El borrado definitivo no está configurado: falta ANONYMIZATION_PEPPER (mínimo 32 caracteres) en el servidor.",
        500,
        err,
      );
    }

    const { data: rpcData, error } = await client.rpc(
      "eliminar_usuario_definitivo",
      {
        p_usuario_id: data.id,
        p_admin_id: admin.id,
        p_motivo: data.motivo,
        p_confirmacion: data.confirmacion,
        p_telefono_hash: telefonoHash,
        p_telefono_esperado: usuario.telefono_whatsapp,
        p_ip: ip,
      },
    );

    if (error) {
      if (error.code === "P0002") {
        throw new NotFoundError("El usuario ya no existe o fue eliminado");
      }
      if (error.code === "P0001") {
        // P0001 cubre nombre de confirmación incorrecto y teléfono cambiado
        // entre la lectura y el bloqueo de la fila en la RPC.
        throw new ConflictError(
          "No se pudo eliminar: la confirmación no coincide con el nombre o el teléfono del usuario cambió. Recarga el detalle e inténtalo de nuevo.",
        );
      }
      if (
        error.code === "PGRST202" ||
        error.code === "42P01" ||
        error.code === "PGRST205"
      ) {
        throw new ConflictError(
          "La migración 0011 no está aplicada o PostgREST no ha recargado el esquema. Contacta al administrador del sistema.",
        );
      }
      if (error.code === "22023") {
        throw new ValidationError(
          "No se pudo eliminar: los datos de supresión o el motivo no son válidos.",
        );
      }
      if (error.code === "23503") {
        throw new ConflictError(
          "No se pudo eliminar el usuario por una referencia relacionada (datos no contemplados o una operación concurrente). No se eliminó nada.",
        );
      }
      throw new Error(error.message);
    }

    if (rpcData === null) {
      throw new Error(
        "La RPC eliminar_usuario_definitivo no devolvió resultado",
      );
    }

    return parseEliminarUsuarioResultado(rpcData);
  });
}
