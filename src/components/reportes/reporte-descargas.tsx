"use client";

/**
 * Módulo 13 — Reportes · Botones de descarga (CSV / PDF).
 * Client Component que reconstruye las URLs de exportación desde la URL actual
 * para que la descarga siga al filtro de periodo sin fetch ni blobs: el Route
 * Handler responde con `Content-Disposition: attachment`, así que un anchor
 * nativo basta.
 */
import { useSearchParams } from "next/navigation";
import { FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";

const PERIODOS = ["dia", "semana", "mes", "personalizado"] as const;
type PeriodoValue = (typeof PERIODOS)[number];

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function esPeriodo(value: string | null): value is PeriodoValue {
  return value !== null && (PERIODOS as readonly string[]).includes(value);
}

export function ReporteDescargas() {
  const searchParams = useSearchParams();

  const periodoRaw = searchParams.get("periodo");
  const periodo: PeriodoValue = esPeriodo(periodoRaw) ? periodoRaw : "dia";
  const desde = searchParams.get("desde");
  const hasta = searchParams.get("hasta");

  const personalizadoIncompleto =
    periodo === "personalizado" &&
    (desde === null ||
      hasta === null ||
      !YMD_RE.test(desde) ||
      !YMD_RE.test(hasta) ||
      desde > hasta);

  const disabledTitle =
    "Selecciona un rango personalizado válido (desde y hasta, desde ≤ hasta) para descargar.";

  const url = (formato: "csv" | "pdf"): string | null => {
    if (personalizadoIncompleto) return null;
    const params = new URLSearchParams({ periodo, formato });
    if (periodo === "personalizado") {
      params.set("desde", desde ?? "");
      params.set("hasta", hasta ?? "");
    }
    return `/api/reportes/export?${params.toString()}`;
  };

  const csvUrl = url("csv");
  const pdfUrl = url("pdf");

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex flex-wrap items-center gap-2">
        {csvUrl ? (
          <Button asChild variant="outline" size="sm">
            <a href={csvUrl} aria-label="Descargar reporte en CSV">
              <FileSpreadsheet className="h-4 w-4" />
              Descargar CSV
            </a>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled title={disabledTitle}>
            <FileSpreadsheet className="h-4 w-4" />
            Descargar CSV
          </Button>
        )}

        {pdfUrl ? (
          <Button asChild variant="outline" size="sm">
            <a href={pdfUrl} aria-label="Descargar reporte en PDF">
              <FileText className="h-4 w-4" />
              Descargar PDF
            </a>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled title={disabledTitle}>
            <FileText className="h-4 w-4" />
            Descargar PDF
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        CSV: datos completos · PDF: resumen ejecutivo
      </p>
    </div>
  );
}
