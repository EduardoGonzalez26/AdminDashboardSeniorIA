"use server";

/**
 * Módulo 2 — Resumen / KPI.
 * Reutiliza la lógica del `monitor.js` del backend (agregados sobre Supabase
 * + estado de créditos de ElevenLabs + conteo de mensajes de Twilio).
 *
 * Nota: "hoy" = medianoche de America/Mexico_City (UTC-6 fijo, sin horario de
 * verano desde 2022); "semana" = 7 días; "mes" = 30 días (ventanas rodantes).
 */
import { safeAction } from "@/lib/result";
import { requireReadAccess } from "@/lib/supabase/auth";
import { getServiceClient } from "@/lib/supabase/service";
import { getSubscriptionUsage } from "@/lib/elevenlabs";
import { listTwilioMessages } from "@/lib/twilio";
import type { ActionResult, ResumenKpi } from "@/types/contracts";

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function isoDaysAgo(days: number): string {
  return isoHoursAgo(days * 24);
}

/**
 * ISO (instantáneo) de la medianoche de hoy en America/Mexico_City.
 *
 * México usa UTC-6 fijo (eliminó el horario de verano en 2022, sin DST), por
 * lo que "medianoche local" equivale siempre a las 06:00 UTC del mismo día.
 * Leemos el calendario local desplazando "ahora" 6 horas atrás y reconstruimos
 * el instante correspondiente a esa medianoche.
 */
function startOfTodayMexicoIso(): string {
  const OFFSET_MS = 6 * 60 * 60 * 1000; // UTC-6
  const now = new Date();
  const mexico = new Date(now.getTime() - OFFSET_MS);
  const y = mexico.getUTCFullYear();
  const m = mexico.getUTCMonth();
  const d = mexico.getUTCDate();
  // Date.UTC(y, m, d) = medianoche UTC; +6h = medianoche en UTC-6.
  return new Date(Date.UTC(y, m, d) + OFFSET_MS).toISOString();
}

/**
 * Serie temporal de llamadas de los últimos 7 días (UTC) para graficar
 * tendencia. Rellena los días sin llamadas con `total: 0` para que el eje X
 * sea continuo. Barata: una sola consulta ya acotada por `fecha_inicio`.
 */
function serieLlamadasPorDia(
  rows: { fecha_inicio: string | null }[] | null,
): { fecha: string; total: number }[] {
  const counts = new Map<string, number>();
  for (const r of rows ?? []) {
    if (!r.fecha_inicio) continue;
    const dia = r.fecha_inicio.slice(0, 10); // YYYY-MM-DD (timestamptz ISO)
    counts.set(dia, (counts.get(dia) ?? 0) + 1);
  }
  const dias: { fecha: string; total: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const fecha = new Date(Date.now() - i * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    dias.push({ fecha, total: counts.get(fecha) ?? 0 });
  }
  return dias;
}

export async function getResumen(): Promise<ActionResult<ResumenKpi>> {
  return safeAction(async (): Promise<ResumenKpi> => {
    await requireReadAccess();
    const client = getServiceClient();

    const hoyIso = startOfTodayMexicoIso();
    const semanaIso = isoDaysAgo(7);
    const mesIso = isoDaysAgo(30);

    // --- Usuarios ---
    const [totalUsers, activos, nuevosHoy] = await Promise.all([
      client.from("usuarios").select("id", { count: "exact", head: true }),
      client
        .from("usuarios")
        .select("id", { count: "exact", head: true })
        .eq("activo", true),
      client
        .from("usuarios")
        .select("id", { count: "exact", head: true })
        .gte("created_at", hoyIso),
    ]);

    // --- Llamadas ---
    const [llamadasHoy, llamadasRango, serieLlamadas] = await Promise.all([
      client
        .from("llamadas")
        .select("id", { count: "exact", head: true })
        .gte("fecha_inicio", hoyIso),
      client
        .from("llamadas")
        .select("duracion")
        .gte("fecha_inicio", hoyIso),
      client
        .from("llamadas")
        .select("fecha_inicio")
        .gte("fecha_inicio", semanaIso),
    ]);

    const duraciones = (llamadasRango.data ?? [])
      .map((r) => r.duracion)
      .filter((d): d is number => typeof d === "number");
    const duracionPromedioSeg =
      duraciones.length > 0
        ? Math.round(
            duraciones.reduce((a, b) => a + b, 0) / duraciones.length,
          )
        : null;

    // --- Alertas abiertas ---
    const alertasAbiertas = await client
      .from("alertas_bienestar")
      .select("id", { count: "exact", head: true })
      .eq("resuelta", false);

    // --- Créditos (ElevenLabs) ---
    let usados: number | null = null;
    let total: number | null = null;
    try {
      const sub = await getSubscriptionUsage();
      usados = sub.character_count;
      total = sub.character_limit;
    } catch {
      // ElevenLabs no configurado o caído: no tumbamos el resumen.
    }

    // --- Gasto (suma de costo en llamadas) ---
    const [costoHoy, costoSemana, costoMes] = await Promise.all([
      client.from("llamadas").select("costo").gte("fecha_inicio", hoyIso),
      client.from("llamadas").select("costo").gte("fecha_inicio", semanaIso),
      client.from("llamadas").select("costo").gte("fecha_inicio", mesIso),
    ]);
    const sum = (rows: { costo: number | null }[] | null) =>
      (rows ?? []).reduce<number>(
        (acc, r) => acc + (typeof r.costo === "number" ? r.costo : 0),
        0,
      );

    // --- Mensajes WhatsApp (Twilio, hoy). Conteo paginado con tope de seguridad. ---
    let mensajesHoy = 0;
    try {
      let token: string | null = null;
      let pages = 0;
      do {
        const page = await listTwilioMessages({
          dateSent: hoyIso,
          pageSize: 200,
          pageToken: token ?? undefined,
        });
        mensajesHoy += page.items.length;
        token = page.nextPageToken;
        pages += 1;
      } while (token && pages < 50); // tope 50 páginas (~10k msgs)
    } catch {
      // Sin Twilio no hay métrica de mensajes.
    }

    return {
      usuarios: {
        total: totalUsers.count ?? 0,
        activos: activos.count ?? 0,
        nuevosHoy: nuevosHoy.count ?? 0,
      },
      llamadas: {
        hoy: llamadasHoy.count ?? 0,
        duracionPromedioSeg: duracionPromedioSeg,
      },
      mensajes: { hoy: mensajesHoy },
      alertas: { abiertas: alertasAbiertas.count ?? 0 },
      creditos: {
        usados,
        total,
        restantes: total != null && usados != null ? total - usados : null,
      },
      gasto: {
        hoy: sum(costoHoy.data),
        semana: sum(costoSemana.data),
        mes: sum(costoMes.data),
      },
      llamadasPorDia: serieLlamadasPorDia(
        (serieLlamadas.data ?? []) as { fecha_inicio: string | null }[],
      ),
    };
  });
}
