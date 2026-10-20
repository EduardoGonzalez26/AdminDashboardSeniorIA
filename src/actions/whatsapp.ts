"use server";

/**
 * Módulo 5 — Mensajes WhatsApp (hilo por usuario).
 *
 * El historial de mensajes se persiste en `public.whatsapp_mensajes` (poblada
 * por el worker de sync con upsert idempotente por `sid`). El hilo se sirve
 * desde la BD local, ligado por `usuario_id`, en vez de leer Twilio en vivo.
 */
import { safeAction } from "@/lib/result";
import { requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { requireRow } from "@/lib/guard";
import { normalizarTelefonoE164 } from "@/lib/phone";
import { ValidationError } from "@/lib/errors";
import { parseInput, uuidSchema } from "@/lib/validation";
import { z } from "zod";
import type {
  ActionResult,
  GetHiloWhatsAppInput,
  UsuarioRow,
  WhatsAppHilo,
  WhatsAppMensaje,
} from "@/types/contracts";

/** Fila de `whatsapp_mensajes` tal cual vive en Postgres (columnas snake_case). */
interface WhatsAppMensajeRow {
  sid: string;
  from_number: string | null;
  to_number: string | null;
  direccion: "entrante" | "saliente" | null;
  cuerpo: string | null;
  estado: string | null;
  fecha_envio: string | null;
  num_media: number | null;
}

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1000;

const getHiloWhatsAppSchema = z.object({
  usuarioId: uuidSchema,
  limite: z.number().int().min(1).max(MAX_LIMIT).optional(),
});

export async function getHiloWhatsApp(
  input: GetHiloWhatsAppInput,
): Promise<ActionResult<WhatsAppHilo>> {
  return safeAction(async (): Promise<WhatsAppHilo> => {
    await requireReadAccess();
    const client = getServiceClient();

    const { usuarioId, limite: limiteInput } = parseInput(
      getHiloWhatsAppSchema,
      input,
    );
    const limite = Math.min(MAX_LIMIT, Math.max(1, limiteInput ?? DEFAULT_LIMIT));

    const usuario = await requireRow<UsuarioRow>("usuarios", usuarioId);
    const telefono = normalizarTelefonoE164(usuario.telefono_whatsapp);
    if (!telefono) {
      throw new ValidationError(
        `El teléfono del usuario no es un número mexicano válido (${usuario.telefono_whatsapp})`,
      );
    }

    const { data, error } = await client
      .from("whatsapp_mensajes")
      .select(
        "sid, from_number, to_number, direccion, cuerpo, estado, fecha_envio, num_media",
      )
      .eq("usuario_id", usuarioId)
      .order("fecha_envio", { ascending: false, nullsFirst: false })
      .limit(limite);

    if (error) {
      throw new Error(`Error consultando whatsapp_mensajes: ${error.message}`);
    }

    const mensajes: WhatsAppMensaje[] = ((data ?? []) as WhatsAppMensajeRow[]).map(
      (r) => ({
        sid: r.sid,
        from: r.from_number ?? "",
        to: r.to_number ?? "",
        direccion: r.direccion ?? "entrante",
        cuerpo: r.cuerpo ?? "",
        estado: r.estado ?? "",
        fechaEnvio: r.fecha_envio,
        numMedia: r.num_media ?? 0,
      }),
    );

    return {
      usuarioId: usuario.id,
      nombre: usuario.nombre,
      telefono,
      mensajes,
    };
  });
}
