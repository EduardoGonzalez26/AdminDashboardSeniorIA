/**
 * Módulo 13 — Reportes · Serializador CSV.
 * -----------------------------------------------------------------------------
 * `buildReporteCsv(data)` genera el CSV del reporte (RFC 4180) con:
 *   1. Cabecera + metadatos del rango.
 *   2. Resumen general (todas las KPI del contrato; montos sin símbolo de
 *      moneda, con la nota "Costo en USD" en el encabezado de sección).
 *   3. Detalle por día (serie MX continua).
 *   4. Detalle de llamadas (tope 5,000; nota si `detalleTruncado`).
 *
 * Formato:
 *   - UTF-8 con BOM (`\uFEFF`) para que Excel respete los acentos.
 *   - Fin de línea CRLF.
 *   - Escapado estricto: comillas dobles si el campo contiene `"`, `,`, `\r` o
 *     `\n`; comilla interna duplicada.
 *
 * Dependencias: tipos del contrato y mapas de etiquetas de
 * `src/components/shared/labels.ts` (dirección/tipo/estado de llamada).
 */
import { labelOf, DIRECCION_LABEL, ESTADO_LLAMADA_LABEL, TIPO_LLAMADA_LABEL } from "@/components/shared/labels";
import type { ReporteData } from "@/types/contracts";

const EOL = "\r\n";
const BOM = "\uFEFF";

/** Escapa un campo según RFC 4180. */
function escaparCampo(valor: string): string {
  if (/[",\r\n]/.test(valor)) {
    return `"${valor.replace(/"/g, '""')}"`;
  }
  return valor;
}

/** Une celdas en una línea CSV (escapa cada celda). */
function linea(...celdas: string[]): string {
  return celdas.map(escaparCampo).join(",");
}

/** Número crudo para CSV; `null` se representa como celda vacía. */
function num(valor: number | null): string {
  return valor == null ? "" : String(valor);
}

/** Número crudo o cadena vacía (campos no fallback). */
function texto(valor: string | null): string {
  return valor ?? "";
}

/**
 * Filas "Métrica,Valor" del resumen general. Compartido con el PDF para que
 * ambos formatos muestren exactamente las mismas métricas y etiquetas.
 */
export function filasResumen(data: ReporteData): { metrica: string; valor: string }[] {
  const { kpis } = data;
  return [
    { metrica: "Llamadas totales", valor: String(kpis.llamadas.total) },
    { metrica: "Llamadas completadas", valor: String(kpis.llamadas.completadas) },
    { metrica: "Llamadas fallidas", valor: String(kpis.llamadas.fallidas) },
    { metrica: "Llamadas entrantes", valor: String(kpis.llamadas.entrantes) },
    { metrica: "Llamadas salientes", valor: String(kpis.llamadas.salientes) },
    {
      metrica: "Duración promedio (s)",
      valor: num(kpis.llamadas.duracionPromedioSeg),
    },
    { metrica: "Minutos totales", valor: String(kpis.llamadas.minutosTotales) },
    { metrica: "Costo total", valor: String(kpis.llamadas.costoTotal) },
    { metrica: "Mensajes totales", valor: String(kpis.mensajes.total) },
    { metrica: "Mensajes entrantes", valor: String(kpis.mensajes.entrantes) },
    { metrica: "Mensajes salientes", valor: String(kpis.mensajes.salientes) },
    {
      metrica: "Usuarios nuevos en el periodo",
      valor: String(kpis.usuarios.nuevosEnPeriodo),
    },
    { metrica: "Usuarios activos al corte", valor: String(kpis.usuarios.totalActivos) },
    {
      metrica: "Alertas nuevas en el periodo",
      valor: String(kpis.alertas.nuevasEnPeriodo),
    },
    { metrica: "Alertas abiertas al corte", valor: String(kpis.alertas.abiertasAlCorte) },
    { metrica: "Feedback total", valor: String(kpis.feedback.total) },
    { metrica: "Feedback resueltas", valor: String(kpis.feedback.resueltas) },
    { metrica: "Feedback · Queja", valor: String(kpis.feedback.porTipo.queja) },
    { metrica: "Feedback · Sugerencia", valor: String(kpis.feedback.porTipo.sugerencia) },
    { metrica: "Feedback · Elogio", valor: String(kpis.feedback.porTipo.elogio) },
    { metrica: "Feedback · Fallo técnico", valor: String(kpis.feedback.porTipo.fallo_tecnico) },
    {
      metrica: "Créditos consumidos en el periodo",
      valor: num(kpis.creditos.consumidosEnPeriodo),
    },
    { metrica: "Créditos usados al corte", valor: num(kpis.creditos.usadosAlCorte) },
    { metrica: "Créditos totales al corte", valor: num(kpis.creditos.total) },
  ];
}

/**
 * Construye el CSV completo del reporte (listo para descargar: incluye BOM).
 */
export function buildReporteCsv(data: ReporteData): string {
  const filas: string[] = [];

  // --- 1. Cabecera y metadatos ---------------------------------------------
  filas.push(linea("REPORTE SENIOR-IA"));
  filas.push(linea("Periodo", data.rango.periodo));
  filas.push(linea("Etiqueta", data.rango.etiqueta));
  filas.push(linea("Desde", data.rango.desde));
  filas.push(linea("Hasta", data.rango.hasta));
  filas.push(linea("Generado por", data.rango.generadoPor));
  filas.push(linea("Generado en", data.rango.generadoEn));
  filas.push("");

  // --- 2. Resumen general ---------------------------------------------------
  filas.push(linea("RESUMEN GENERAL"));
  filas.push(linea("Nota: Costo en USD"));
  filas.push(linea("Métrica", "Valor"));
  for (const { metrica, valor } of filasResumen(data)) {
    filas.push(linea(metrica, valor));
  }
  filas.push("");

  // --- 3. Detalle por día ---------------------------------------------------
  filas.push(linea("DETALLE POR DÍA"));
  filas.push(linea("Fecha", "Llamadas", "Minutos", "Costo USD", "Mensajes", "Alertas"));
  for (const dia of data.porDia) {
    filas.push(
      linea(
        dia.fecha,
        String(dia.llamadas),
        String(dia.minutos),
        String(dia.costo),
        String(dia.mensajes),
        String(dia.alertas),
      ),
    );
  }
  filas.push("");

  // --- 4. Detalle de llamadas -----------------------------------------------
  filas.push(linea("DETALLE DE LLAMADAS"));
  filas.push(
    linea(
      "Fecha",
      "Usuario",
      "Número",
      "Dirección",
      "Tipo",
      "Estado",
      "Duración (s)",
      "Costo USD",
    ),
  );
  for (const llamada of data.llamadas) {
    filas.push(
      linea(
        llamada.fecha,
        texto(llamada.usuario),
        texto(llamada.numero),
        labelOf(llamada.direccion, DIRECCION_LABEL),
        labelOf(llamada.tipo, TIPO_LLAMADA_LABEL),
        labelOf(llamada.estado, ESTADO_LLAMADA_LABEL),
        num(llamada.duracionSeg),
        num(llamada.costo),
      ),
    );
  }
  if (data.detalleTruncado) {
    filas.push(
      linea("Detalle limitado a las primeras 5,000 llamadas del periodo."),
    );
  }

  return BOM + filas.join(EOL) + EOL;
}
