/**
 * =============================================================================
 * Worker de sync — proceso separado (Railway, `npm run worker`).
 * -----------------------------------------------------------------------------
 * Responsabilidades:
 *   1. Sync de LLAMADAS Twilio -> `public.llamadas` (upsert idempotente por
 *      `twilio_call_sid`, cursor incremental `StartTime >`, paginación, backoff
 *      ante 429).
 *   2. Sync de MENSAJES WHATSAPP Twilio -> `public.whatsapp_mensajes` (upsert
 *      idempotente por `sid`, cursor incremental `DateSent >`, paginación,
 *      backoff ante 429; liga `usuario_id` por teléfono normalizado E.164).
 *   3. Muestreo de CRÉDITOS ElevenLabs -> `public.historial_creditos`.
 *   4. Fallback documentado de purga de `logs` (72h) SOLO si
 *      WORKER_LOGS_PURGE_ENABLED=true (pg_cron ya lo hace por defecto).
 *
 * Entrada ejecutable independiente: src/worker/index.ts
 * =============================================================================
 */

import { getServiceClient } from "@/lib/supabase/service";
import {
  listTwilioCalls,
  listTwilioMessages,
  type TwilioCallRecord,
  type TwilioMessageRecord,
} from "@/lib/twilio";
import { getSubscriptionUsage } from "@/lib/elevenlabs";
import { normalizarTelefonoE164 } from "@/lib/phone";
import { withNetworkTimeout } from "@/lib/withTimeout";
import type { UsuarioRow } from "@/types/contracts";

const OVERLAP_MS = 5 * 60 * 1000; // 5 min de solape para capturar late arrivals
const INITIAL_BACKFILL_MS = 24 * 60 * 60 * 1000; // primer arranque: 24h
const PAGE_SIZE = 100;
const MAX_PAGES = 1000; // tope de seguridad por corrida
const NETWORK_TIMEOUT_MS = 20_000;

/** Envuelve una operación Supabase (thenable) con timeout. */
function withSupabaseTimeout<T>(
  label: string,
  fn: () => PromiseLike<T>,
): Promise<T> {
  return withNetworkTimeout(fn, NETWORK_TIMEOUT_MS, `Supabase ${label}`);
}

interface UsuarioMap {
  byPhone: Map<string, string>; // E.164 -> usuario_id
}

async function buildUsuarioMap(): Promise<UsuarioMap> {
  const client = getServiceClient();
  const { data, error } = await withSupabaseTimeout("usuarios.select", () =>
    client.from("usuarios").select("id, telefono_whatsapp"),
  );
  if (error) throw new Error(`No se pudo cargar usuarios: ${error.message}`);

  const byPhone = new Map<string, string>();
  for (const u of (data ?? []) as Pick<UsuarioRow, "id" | "telefono_whatsapp">[]) {
    const norm = normalizarTelefonoE164(u.telefono_whatsapp);
    if (norm) byPhone.set(norm, u.id);
    // Si norm es NULL, el dato de origen es inválido; se audita al ligar.
  }
  return { byPhone };
}

async function logWorker(
  nivel: "info" | "warn" | "error",
  mensaje: string,
  contexto?: Record<string, unknown>,
): Promise<void> {
  const client = getServiceClient();
  try {
    await withSupabaseTimeout("logs.insert", () =>
      client.from("logs").insert({
        nivel,
        servicio: "dashboard-worker",
        mensaje,
        contexto: contexto ?? null,
      }),
    );
  } catch {
    // no rompemos el loop por un fallo de logging
  }
  const fn = nivel === "error" ? console.error : nivel === "warn" ? console.warn : console.log;
  fn(`[worker] ${mensaje}`, contexto ?? "");
}

async function getLastCursor(): Promise<string> {
  const client = getServiceClient();
  const { data } = await withSupabaseTimeout("llamadas.cursor", () =>
    client
      .from("llamadas")
      .select("fecha_inicio")
      .order("fecha_inicio", { ascending: false })
      .limit(1),
  );
  const last = (data?.[0]?.fecha_inicio as string | null | undefined) ?? null;
  if (last) {
    return new Date(new Date(last).getTime() - OVERLAP_MS).toISOString();
  }
  return new Date(Date.now() - INITIAL_BACKFILL_MS).toISOString();
}

/**
 * Cursor incremental para mensajes WhatsApp: `fecha_envio` máximo ya persistido
 * en `whatsapp_mensajes`, menos un solape (captura late arrivals y cambios de
 * estado de los mensajes recientes). Si la tabla está vacía, se hace un
 * backfill inicial de `INITIAL_BACKFILL_MS`.
 */
async function getLastWhatsAppCursor(): Promise<string> {
  const client = getServiceClient();
  const { data } = await withSupabaseTimeout("whatsapp_mensajes.cursor", () =>
    client
      .from("whatsapp_mensajes")
      .select("fecha_envio")
      .order("fecha_envio", { ascending: false, nullsFirst: false })
      .limit(1),
  );
  const last = (data?.[0]?.fecha_envio as string | null | undefined) ?? null;
  if (last) {
    return new Date(new Date(last).getTime() - OVERLAP_MS).toISOString();
  }
  return new Date(Date.now() - INITIAL_BACKFILL_MS).toISOString();
}

function linkUsuario(
  call: TwilioCallRecord,
  map: UsuarioMap,
): { usuarioId: string | null; advertencias: string[] } {
  const advertencias: string[] = [];
  const fromNorm = normalizarTelefonoE164(call.from);
  const toNorm = normalizarTelefonoE164(call.to);

  if (call.from && !fromNorm) {
    advertencias.push(
      `from_number no normalizable a E.164 (mexicano): "${call.from}" (call ${call.sid})`,
    );
  }
  if (call.to && !toNorm) {
    advertencias.push(
      `to_number no normalizable a E.164 (mexicano): "${call.to}" (call ${call.sid})`,
    );
  }

  const usuarioId =
    (fromNorm && map.byPhone.get(fromNorm)) ||
    (toNorm && map.byPhone.get(toNorm)) ||
    null;

  return { usuarioId, advertencias };
}

/**
 * Liga un mensaje WhatsApp a un usuario por teléfono normalizado E.164.
 * Replica el patrón de `linkUsuario` de llamadas, con una diferencia: si los
 * números SÍ normalizan pero no corresponden a ningún usuario, se registra
 * advertencia explícita (no se pierde el ligado en silencio; el mensaje queda
 * con `usuario_id` NULL y no aparecería en ningún hilo).
 */
function linkUsuarioMensaje(
  msg: TwilioMessageRecord,
  map: UsuarioMap,
): { usuarioId: string | null; advertencias: string[] } {
  const advertencias: string[] = [];
  const fromNorm = normalizarTelefonoE164(msg.from);
  const toNorm = normalizarTelefonoE164(msg.to);

  if (msg.from && !fromNorm) {
    advertencias.push(
      `from_number no normalizable a E.164 (mexicano): "${msg.from}" (mensaje ${msg.sid})`,
    );
  }
  if (msg.to && !toNorm) {
    advertencias.push(
      `to_number no normalizable a E.164 (mexicano): "${msg.to}" (mensaje ${msg.sid})`,
    );
  }

  const usuarioId =
    (fromNorm && map.byPhone.get(fromNorm)) ||
    (toNorm && map.byPhone.get(toNorm)) ||
    null;

  // Números válidos pero sin usuario ligado: advertir, no perder en silencio.
  if (!usuarioId && (fromNorm || toNorm)) {
    advertencias.push(
      `Mensaje sin usuario ligado: from="${msg.from}" to="${msg.to}" (mensaje ${msg.sid})`,
    );
  }

  return { usuarioId, advertencias };
}

export async function syncLlamadas(): Promise<{
  upserts: number;
  advertencias: number;
}> {
  const client = getServiceClient();
  const usuarioMap = await buildUsuarioMap();

  const cursor = await getLastCursor();
  let upserts = 0;
  let advertencias = 0;
  let maxStartTime = cursor;

  // La paginación es interna en listTwilioCalls (nextPage() nativo del SDK).
  const { items, truncated } = await listTwilioCalls({
    startTime: cursor,
    pageSize: PAGE_SIZE,
    maxPages: MAX_PAGES,
  });

  for (const call of items) {
    const { usuarioId, advertencias: warns } = linkUsuario(call, usuarioMap);

    for (const w of warns) {
      await logWorker("warn", w, { twilio_call_sid: call.sid });
      advertencias += 1;
    }

    const { error } = await withSupabaseTimeout("llamadas.upsert", () =>
      client.from("llamadas").upsert(
        {
          twilio_call_sid: call.sid,
          usuario_id: usuarioId,
          from_number: call.from || null,
          to_number: call.to || null,
          direccion: call.direction,
          estado: call.status || null,
          duracion: call.durationSecs,
          costo: call.price,
          fecha_inicio: call.startTime,
          fecha_fin: call.endTime,
        },
        { onConflict: "twilio_call_sid" },
      ),
    );
    if (error) {
      await logWorker("error", `Upsert fallido: ${error.message}`, {
        twilio_call_sid: call.sid,
      });
    } else {
      upserts += 1;
    }

    if (call.startTime && call.startTime > maxStartTime) {
      maxStartTime = call.startTime;
    }
  }

  if (truncated) {
    await logWorker("warn", "Tope de páginas alcanzado en sync de llamadas", {
      maxStartTime,
    });
  }

  return { upserts, advertencias };
}

export async function syncWhatsAppMessages(): Promise<{
  upserts: number;
  advertencias: number;
}> {
  const client = getServiceClient();
  const usuarioMap = await buildUsuarioMap();

  const cursor = await getLastWhatsAppCursor();
  let upserts = 0;
  let advertencias = 0;
  let maxDateSent = cursor;

  // La paginación es interna en listTwilioMessages (nextPage() nativo del SDK).
  const { items, truncated } = await listTwilioMessages({
    dateSent: cursor,
    pageSize: PAGE_SIZE,
    maxPages: MAX_PAGES,
  });

  for (const m of items) {
    const { usuarioId, advertencias: warns } = linkUsuarioMensaje(m, usuarioMap);

    for (const w of warns) {
      await logWorker("warn", w, { sid: m.sid });
      advertencias += 1;
    }

    const { error } = await withSupabaseTimeout("whatsapp_mensajes.upsert", () =>
      client.from("whatsapp_mensajes").upsert(
        {
          sid: m.sid,
          from_number: m.from || null,
          to_number: m.to || null,
          direccion: m.direction,
          cuerpo: m.body || null,
          estado: m.status || null,
          fecha_envio: m.dateSent,
          num_media: m.numMedia ?? 0,
          usuario_id: usuarioId,
        },
        { onConflict: "sid" },
      ),
    );
    if (error) {
      await logWorker("error", `Upsert de mensaje fallido: ${error.message}`, {
        sid: m.sid,
      });
    } else {
      upserts += 1;
    }

    if (m.dateSent && m.dateSent > maxDateSent) {
      maxDateSent = m.dateSent;
    }
  }

  if (truncated) {
    await logWorker("warn", "Tope de páginas alcanzado en sync de WhatsApp", {
      maxDateSent,
    });
  }

  return { upserts, advertencias };
}

export async function syncCreditos(): Promise<void> {
  const client = getServiceClient();
  try {
    const sub = await withNetworkTimeout(
      () => getSubscriptionUsage(),
      NETWORK_TIMEOUT_MS,
      "ElevenLabs subscription",
    );
    if (sub.character_limit == null) return;

    // Solo inserta si cambió respecto del último registro (evita spam).
    const { data: last } = await withSupabaseTimeout("historial_creditos.select", () =>
      client
        .from("historial_creditos")
        .select("usados, total")
        .order("created_at", { ascending: false })
        .limit(1),
    );

    const usados = sub.character_count ?? 0;
    const total = sub.character_limit;
    const prev = last?.[0] as { usados: number; total: number } | undefined;

    if (!prev || Number(prev.usados) !== usados || Number(prev.total) !== total) {
      const { error } = await withSupabaseTimeout("historial_creditos.insert", () =>
        client.from("historial_creditos").insert({ usados, total }),
      );
      if (error) {
        await logWorker("error", `No se pudo muestrear créditos: ${error.message}`);
      }
    }
  } catch (err) {
    await logWorker("warn", `Sync de créditos omitido: ${(err as Error).message}`);
  }
}

export async function purgeLogsFallback(): Promise<number> {
  const client = getServiceClient();
  const cutoff = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
  const { error } = await withSupabaseTimeout("logs.delete", () =>
    client.from("logs").delete().lt("created_at", cutoff),
  );
  if (error) {
    await logWorker("error", `Purga de logs falló: ${error.message}`);
    return 0;
  }
  return 1;
}

export async function syncAll(): Promise<void> {
  try {
    const llamadas = await syncLlamadas();
    await logWorker("info", "Sync de llamadas completado", {
      upserts: llamadas.upserts,
      advertencias: llamadas.advertencias,
    });
  } catch (err) {
    await logWorker("error", `Sync de llamadas falló: ${(err as Error).message}`);
  }

  try {
    const wa = await syncWhatsAppMessages();
    await logWorker("info", "Sync de mensajes WhatsApp completado", {
      upserts: wa.upserts,
      advertencias: wa.advertencias,
    });
  } catch (err) {
    await logWorker("error", `Sync de WhatsApp falló: ${(err as Error).message}`);
  }

  try {
    await syncCreditos();
  } catch {
    // syncCreditos ya maneja su propio error
  }
}
