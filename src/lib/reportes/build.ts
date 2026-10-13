/**
 * Módulo 13 — Reportes · Construcción de la data agregada.
 * -----------------------------------------------------------------------------
 * `buildReporte(input, adminEmail)` resuelve el rango (calendario MX) y arma la
 * fotografía completa del periodo: KPIs, serie diaria y detalle de llamadas.
 *
 * Este módulo NO autentica: `requireAdmin()` lo hacen los entry points
 * (`getReporte` en `src/actions/reportes.ts` y el Route Handler de export).
 *
 * Decisiones:
 *   - Todas las queries usan columnas explícitas (nunca `*`) y el rango
 *     semiabierto `.gte(desdeIso).lt(hastaIso)`.
 *   - `costo`/`usados`/`total` (numeric/bigint de PostgREST) se normalizan con
 *     `Number()` para tolerar que lleguen como número o string.
 *   - Filas de `whatsapp_mensajes` con `fecha_envio NULL` quedan FUERA del
 *     reporte (no tienen día de calendario asignable); el worker las deja NULL
 *     solo si Twilio no reportó fecha.
 *   - El detalle de llamadas se acota a 5,000 filas (`detalleTruncado` avisa
 *     cuando el total del rango lo excede); la exportación PDF no incluye este
 *     detalle (solo CSV).
 *
 * Dependencias: `src/lib/reportes/rango.ts`, `src/lib/supabase/service.ts`,
 * `src/lib/join.ts`, tipos del contrato. Ver migración 0010 (índice y CHECKs
 * de auditoría que asume el entry point de export).
 */
import "server-only";
import { getServiceClient } from "@/lib/supabase/service";
import { conUsuarioResuelto, resolverUsuarios } from "@/lib/join";
import {
  enumerarYmd,
  etiquetaDia,
  resolverRangoReporte,
  ymdFromInstant,
} from "@/lib/reportes/rango";
import type {
  FeedbackRow,
  GetReporteInput,
  LlamadaRow,
  ReporteData,
  ReporteDiaDetalle,
  ReporteKpis,
  ReporteLlamadaItem,
  ReporteRango,
} from "@/types/contracts";

/** Tope del detalle de llamadas incluido en `ReporteData.llamadas`. */
export const LIMITE_DETALLE_LLAMADAS = 5000;

/** Normaliza numeric/bigint de PostgREST (puede venir como número o string). */
function numOrNull(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Redondeo determinista a `decimales` posiciones (evita binarios largos). */
function redondear(v: number, decimales: number): number {
  const factor = 10 ** decimales;
  return Math.round(v * factor) / factor;
}

/** Acumula `valor` en el día MX de `iso` dentro del mapa `porYmd`. */
function acumularPorDia(
  porYmd: Map<string, number>,
  iso: string | null | undefined,
  valor: number,
): void {
  if (!iso) return;
  const ymd = ymdFromInstant(iso);
  if (!ymd) return;
  porYmd.set(ymd, (porYmd.get(ymd) ?? 0) + valor);
}

interface ResultadoConError {
  error: { message: string } | null;
}

/** Aborta la construcción si una consulta de Supabase falló. */
function exigirOk(res: ResultadoConError, etiqueta: string): void {
  if (res.error) {
    throw new Error(`Reporte: falló la consulta "${etiqueta}": ${res.error.message}`);
  }
}

/* Tipos locales de las filas que devuelven las queries de este módulo. */

interface LlamadaLigera {
  fecha_inicio: string | null;
  duracion: number | string | null;
  costo: number | string | null;
  estado: LlamadaRow["estado"];
  direccion: LlamadaRow["direccion"];
}

interface LlamadaDetalle {
  fecha_inicio: string | null;
  from_number: string | null;
  to_number: string | null;
  direccion: LlamadaRow["direccion"];
  tipo_llamada: LlamadaRow["tipo_llamada"];
  estado: LlamadaRow["estado"];
  duracion: number | string | null;
  costo: number | string | null;
  usuario_id: string | null;
}

interface FechaFila {
  fecha_envio?: string | null;
  created_at?: string | null;
}

interface SnapshotCreditos {
  usados: number | string;
  total: number | string;
  created_at: string;
}

/**
 * Construye la data completa de un reporte. Lanza `Error` si alguna consulta
 * falla (los entry points lo convierten en respuesta genérica) o
 * `ValidationError` si el rango personalizado es inválido.
 */
export async function buildReporte(
  input: GetReporteInput,
  adminEmail: string,
): Promise<ReporteData> {
  const client = getServiceClient();
  const rangoBase = resolverRangoReporte(input);
  const { desdeIso, hastaIso } = rangoBase;

  // --- Consultas independientes en paralelo ---------------------------------
  const [
    llamadasTotalRes,
    llamadasCompletadasRes,
    llamadasFallidasRes,
    llamadasEntrantesRes,
    llamadasSalientesRes,
    llamadasFilasRes,
    mensajesTotalRes,
    mensajesEntrantesRes,
    mensajesSalientesRes,
    mensajesFilasRes,
    usuariosNuevosRes,
    usuariosActivosRes,
    alertasNuevasRes,
    alertasAbiertasRes,
    alertasFilasRes,
    feedbackRes,
    creditosCierreRes,
    creditosPrevioRes,
    detalleRes,
  ] = await Promise.all([
    // Llamadas: conteos exactos por estado/dirección (head = sin traer filas).
    client
      .from("llamadas")
      .select("id", { count: "exact", head: true })
      .gte("fecha_inicio", desdeIso)
      .lt("fecha_inicio", hastaIso),
    client
      .from("llamadas")
      .select("id", { count: "exact", head: true })
      .gte("fecha_inicio", desdeIso)
      .lt("fecha_inicio", hastaIso)
      .eq("estado", "completed"),
    client
      .from("llamadas")
      .select("id", { count: "exact", head: true })
      .gte("fecha_inicio", desdeIso)
      .lt("fecha_inicio", hastaIso)
      .in("estado", ["busy", "failed", "no-answer", "canceled"]),
    client
      .from("llamadas")
      .select("id", { count: "exact", head: true })
      .gte("fecha_inicio", desdeIso)
      .lt("fecha_inicio", hastaIso)
      .eq("direccion", "entrante"),
    client
      .from("llamadas")
      .select("id", { count: "exact", head: true })
      .gte("fecha_inicio", desdeIso)
      .lt("fecha_inicio", hastaIso)
      .eq("direccion", "saliente"),
    // Llamadas: filas ligeras para promedio/minutos/serie diaria.
    client
      .from("llamadas")
      .select("fecha_inicio, duracion, costo, estado, direccion")
      .gte("fecha_inicio", desdeIso)
      .lt("fecha_inicio", hastaIso),
    // WhatsApp: conteos por dirección (solo filas con fecha_envio en rango).
    client
      .from("whatsapp_mensajes")
      .select("id", { count: "exact", head: true })
      .gte("fecha_envio", desdeIso)
      .lt("fecha_envio", hastaIso),
    client
      .from("whatsapp_mensajes")
      .select("id", { count: "exact", head: true })
      .gte("fecha_envio", desdeIso)
      .lt("fecha_envio", hastaIso)
      .eq("direccion", "entrante"),
    client
      .from("whatsapp_mensajes")
      .select("id", { count: "exact", head: true })
      .gte("fecha_envio", desdeIso)
      .lt("fecha_envio", hastaIso)
      .eq("direccion", "saliente"),
    // WhatsApp: fechas para la serie diaria.
    client
      .from("whatsapp_mensajes")
      .select("fecha_envio")
      .gte("fecha_envio", desdeIso)
      .lt("fecha_envio", hastaIso),
    // Usuarios: nuevos en el periodo y activos al corte (global).
    client
      .from("usuarios")
      .select("id", { count: "exact", head: true })
      .gte("created_at", desdeIso)
      .lt("created_at", hastaIso),
    client
      .from("usuarios")
      .select("id", { count: "exact", head: true })
      .eq("activo", true),
    // Alertas: nuevas en el periodo y abiertas al corte (global).
    client
      .from("alertas_bienestar")
      .select("id", { count: "exact", head: true })
      .gte("created_at", desdeIso)
      .lt("created_at", hastaIso),
    client
      .from("alertas_bienestar")
      .select("id", { count: "exact", head: true })
      .eq("resuelta", false),
    client
      .from("alertas_bienestar")
      .select("created_at")
      .gte("created_at", desdeIso)
      .lt("created_at", hastaIso),
    // Feedback: total, resueltas y desglose por tipo en el periodo.
    client
      .from("feedback")
      .select("tipo, resuelta")
      .gte("created_at", desdeIso)
      .lt("created_at", hastaIso),
    // Créditos: snapshot de cierre (<= hastaIso, la 1ª fila es el corte) y
    // snapshot previo (< desdeIso). Se piden 2 filas en el cierre por diseño.
    client
      .from("historial_creditos")
      .select("usados, total, created_at")
      .lte("created_at", hastaIso)
      .order("created_at", { ascending: false })
      .limit(2),
    client
      .from("historial_creditos")
      .select("usados, total, created_at")
      .lt("created_at", desdeIso)
      .order("created_at", { ascending: false })
      .limit(1),
    // Detalle de llamadas: tope 5000, más reciente primero, con count exacto.
    client
      .from("llamadas")
      .select(
        "fecha_inicio, from_number, to_number, direccion, tipo_llamada, estado, duracion, costo, usuario_id",
        { count: "exact" },
      )
      .gte("fecha_inicio", desdeIso)
      .lt("fecha_inicio", hastaIso)
      .order("fecha_inicio", { ascending: false, nullsFirst: false })
      .range(0, LIMITE_DETALLE_LLAMADAS - 1),
  ]);

  exigirOk(llamadasTotalRes, "llamadas · total");
  exigirOk(llamadasCompletadasRes, "llamadas · completadas");
  exigirOk(llamadasFallidasRes, "llamadas · fallidas");
  exigirOk(llamadasEntrantesRes, "llamadas · entrantes");
  exigirOk(llamadasSalientesRes, "llamadas · salientes");
  exigirOk(llamadasFilasRes, "llamadas · agregados");
  exigirOk(mensajesTotalRes, "whatsapp · total");
  exigirOk(mensajesEntrantesRes, "whatsapp · entrantes");
  exigirOk(mensajesSalientesRes, "whatsapp · salientes");
  exigirOk(mensajesFilasRes, "whatsapp · serie");
  exigirOk(usuariosNuevosRes, "usuarios · nuevos");
  exigirOk(usuariosActivosRes, "usuarios · activos");
  exigirOk(alertasNuevasRes, "alertas · nuevas");
  exigirOk(alertasAbiertasRes, "alertas · abiertas");
  exigirOk(alertasFilasRes, "alertas · serie");
  exigirOk(feedbackRes, "feedback · resumen");
  exigirOk(creditosCierreRes, "créditos · cierre");
  exigirOk(creditosPrevioRes, "créditos · previo");
  exigirOk(detalleRes, "llamadas · detalle");

  // --- Llamadas: agregados del periodo --------------------------------------
  const filasLlamadas = (llamadasFilasRes.data ?? []) as unknown as LlamadaLigera[];
  const duraciones = filasLlamadas
    .map((r) => numOrNull(r.duracion))
    .filter((d): d is number => d !== null);
  const segundosTotales = duraciones.reduce((acc, d) => acc + d, 0);
  const duracionPromedioSeg =
    duraciones.length > 0 ? Math.round(segundosTotales / duraciones.length) : null;
  const minutosTotales = redondear(segundosTotales / 60, 1);
  const costoTotal = redondear(
    filasLlamadas.reduce((acc, r) => acc + (numOrNull(r.costo) ?? 0), 0),
    4,
  );

  // --- Feedback: total, resueltas y desglose por tipo ------------------------
  const filasFeedback = (feedbackRes.data ?? []) as unknown as Pick<
    FeedbackRow,
    "tipo" | "resuelta"
  >[];
  const porTipo: ReporteKpis["feedback"]["porTipo"] = {
    queja: 0,
    sugerencia: 0,
    elogio: 0,
    fallo_tecnico: 0,
  };
  let feedbackResueltas = 0;
  for (const f of filasFeedback) {
    if (f.resuelta) feedbackResueltas += 1;
    if (f.tipo && f.tipo in porTipo) porTipo[f.tipo] += 1;
  }

  // --- Créditos: consumo del periodo por diferencia de snapshots -------------
  const cierre = ((creditosCierreRes.data ?? [])[0] ?? null) as SnapshotCreditos | null;
  const previo = ((creditosPrevioRes.data ?? [])[0] ?? null) as SnapshotCreditos | null;
  const usadosCierre = cierre ? numOrNull(cierre.usados) : null;
  const usadosPrevio = previo ? numOrNull(previo.usados) : null;
  const totalCreditos = cierre ? numOrNull(cierre.total) : null;
  const consumidosEnPeriodo =
    usadosCierre !== null && usadosPrevio !== null
      ? Math.max(0, usadosCierre - usadosPrevio)
      : null;

  // --- Serie diaria (días MX continuos del rango, rellenando 0) --------------
  const llamadasPorYmd = new Map<string, number>();
  const minutosPorYmd = new Map<string, number>();
  const costoPorYmd = new Map<string, number>();
  for (const r of filasLlamadas) {
    acumularPorDia(llamadasPorYmd, r.fecha_inicio, 1);
    const dur = numOrNull(r.duracion);
    if (dur !== null) acumularPorDia(minutosPorYmd, r.fecha_inicio, dur);
    const costo = numOrNull(r.costo);
    if (costo !== null) acumularPorDia(costoPorYmd, r.fecha_inicio, costo);
  }

  const mensajesPorYmd = new Map<string, number>();
  for (const m of (mensajesFilasRes.data ?? []) as unknown as FechaFila[]) {
    acumularPorDia(mensajesPorYmd, m.fecha_envio, 1);
  }

  const alertasPorYmd = new Map<string, number>();
  for (const a of (alertasFilasRes.data ?? []) as unknown as FechaFila[]) {
    acumularPorDia(alertasPorYmd, a.created_at, 1);
  }

  const porDia: ReporteDiaDetalle[] = enumerarYmd(rangoBase.desde, rangoBase.hasta).map(
    (ymd) => ({
      fecha: ymd,
      etiqueta: etiquetaDia(ymd),
      llamadas: llamadasPorYmd.get(ymd) ?? 0,
      minutos: redondear((minutosPorYmd.get(ymd) ?? 0) / 60, 1),
      costo: redondear(costoPorYmd.get(ymd) ?? 0, 4),
      mensajes: mensajesPorYmd.get(ymd) ?? 0,
      alertas: alertasPorYmd.get(ymd) ?? 0,
    }),
  );

  // --- Detalle de llamadas (tope 5000, orden fecha_inicio DESC) --------------
  const filasDetalle = (detalleRes.data ?? []) as unknown as LlamadaDetalle[];
  const detalleTotal = detalleRes.count ?? filasDetalle.length;
  const usuarios = await resolverUsuarios(filasDetalle);
  const llamadas: ReporteLlamadaItem[] = conUsuarioResuelto(
    filasDetalle,
    usuarios,
  ).map((r) => ({
    fecha: r.fecha_inicio ?? "",
    usuario: r.usuario_nombre ?? null,
    // Número relevante según dirección: entrante → who called; saliente → destino.
    numero: r.direccion === "saliente" ? r.to_number : r.from_number,
    direccion: r.direccion,
    tipo: r.tipo_llamada,
    estado: r.estado,
    duracionSeg: numOrNull(r.duracion),
    costo: numOrNull(r.costo),
  }));

  const rango: ReporteRango = {
    ...rangoBase,
    generadoEn: new Date().toISOString(),
    generadoPor: adminEmail,
  };

  const kpis: ReporteKpis = {
    llamadas: {
      total: llamadasTotalRes.count ?? 0,
      completadas: llamadasCompletadasRes.count ?? 0,
      fallidas: llamadasFallidasRes.count ?? 0,
      entrantes: llamadasEntrantesRes.count ?? 0,
      salientes: llamadasSalientesRes.count ?? 0,
      duracionPromedioSeg,
      minutosTotales,
      costoTotal,
    },
    mensajes: {
      total: mensajesTotalRes.count ?? 0,
      entrantes: mensajesEntrantesRes.count ?? 0,
      salientes: mensajesSalientesRes.count ?? 0,
    },
    usuarios: {
      nuevosEnPeriodo: usuariosNuevosRes.count ?? 0,
      totalActivos: usuariosActivosRes.count ?? 0,
    },
    alertas: {
      nuevasEnPeriodo: alertasNuevasRes.count ?? 0,
      abiertasAlCorte: alertasAbiertasRes.count ?? 0,
    },
    feedback: {
      total: filasFeedback.length,
      resueltas: feedbackResueltas,
      porTipo,
    },
    creditos: {
      consumidosEnPeriodo,
      usadosAlCorte: usadosCierre,
      total: totalCreditos,
    },
  };

  return {
    rango,
    kpis,
    porDia,
    llamadas,
    detalleTruncado: detalleTotal > LIMITE_DETALLE_LLAMADAS,
  };
}
