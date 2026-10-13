"use client";

/**
 * Módulo 13 — Reportes · Filtros de periodo.
 * Client Component que sincroniza el periodo (`dia` | `semana` | `mes` |
 * `personalizado`) y el rango de fechas con la URL, replicando el patrón de
 * `FiltersBar` (`router.replace` + `URLSearchParams`).
 *
 * Reglas:
 *   - Los presets resuelven el rango en el servidor: al elegirlos se eliminan
 *     `desde`/`hasta` de la URL.
 *   - `personalizado` conserva lo que ya hubiera y exige ambas fechas válidas
 *     (`YYYY-MM-DD`, `desde <= hasta`, máximo 366 días) antes de navegar; si no,
 *     muestra una pista y no navega.
 */
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PERIODOS = [
  { value: "dia", label: "Hoy" },
  { value: "semana", label: "Últimos 7 días" },
  { value: "mes", label: "Últimos 30 días" },
  { value: "personalizado", label: "Personalizado" },
] as const;

type PeriodoValue = (typeof PERIODOS)[number]["value"];

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Tope del rango personalizado (espejo de MAX_DIAS_REPORTE del backend). */
const MAX_DIAS = 366;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

function esYmd(value: string): boolean {
  return YMD_RE.test(value);
}

function esPeriodo(value: string | null): value is PeriodoValue {
  return value !== null && PERIODOS.some((p) => p.value === value);
}

export function ReporteFiltros() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const periodoRaw = searchParams.get("periodo");
  const periodo: PeriodoValue = esPeriodo(periodoRaw) ? periodoRaw : "dia";

  const [desde, setDesde] = React.useState(searchParams.get("desde") ?? "");
  const [hasta, setHasta] = React.useState(searchParams.get("hasta") ?? "");

  // Mantiene los inputs sincronizados con la URL (p. ej. botón atrás).
  React.useEffect(() => {
    setDesde(searchParams.get("desde") ?? "");
    setHasta(searchParams.get("hasta") ?? "");
  }, [searchParams]);

  const replace = React.useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(searchParams.toString());
      mutate(params);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    },
    [router, pathname, searchParams],
  );

  const onPeriodoChange = (value: string) => {
    if (!esPeriodo(value)) return;
    replace((params) => {
      params.set("periodo", value);
      if (value !== "personalizado") {
        // Los presets resuelven sus fechas en el servidor.
        params.delete("desde");
        params.delete("hasta");
      }
    });
  };

  // --- Validación local del rango personalizado ---------------------------
  const ambasFechas = esYmd(desde) && esYmd(hasta);
  const ordenValido = ambasFechas && desde <= hasta;
  const dias =
    ordenValido
      ? Math.round(
          (Date.parse(`${hasta}T00:00:00Z`) -
            Date.parse(`${desde}T00:00:00Z`)) /
            MS_POR_DIA,
        ) + 1
      : null;
  const excedeTope = dias !== null && dias > MAX_DIAS;

  const hint =
    !desde || !hasta
      ? "Selecciona la fecha de inicio y la de fin para aplicar el rango."
      : !ambasFechas
        ? "Usa fechas válidas en formato YYYY-MM-DD."
        : !ordenValido
          ? "La fecha «Desde» no puede ser posterior a «Hasta»."
          : excedeTope
            ? `El rango no puede exceder ${MAX_DIAS} días (seleccionados: ${dias}).`
            : null;

  const aplicar = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (hint) return; // Inválido: no navegamos.
    replace((params) => {
      params.set("periodo", "personalizado");
      params.set("desde", desde);
      params.set("hasta", hasta);
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="reporte-periodo"
            className="text-xs font-medium text-muted-foreground"
          >
            Periodo
          </label>
          <Select value={periodo} onValueChange={onPeriodoChange}>
            <SelectTrigger
              id="reporte-periodo"
              className="w-full sm:w-56"
              aria-label="Periodo del reporte"
            >
              <SelectValue placeholder="Periodo" />
            </SelectTrigger>
            <SelectContent>
              {PERIODOS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {periodo === "personalizado" ? (
          <form
            className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
            onSubmit={aplicar}
            aria-describedby={hint ? "reporte-rango-hint" : undefined}
          >
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reporte-desde"
                className="text-xs font-medium text-muted-foreground"
              >
                Desde
              </label>
              <Input
                id="reporte-desde"
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                aria-label="Fecha desde"
                className="w-full sm:w-44"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reporte-hasta"
                className="text-xs font-medium text-muted-foreground"
              >
                Hasta
              </label>
              <Input
                id="reporte-hasta"
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                aria-label="Fecha hasta"
                className="w-full sm:w-44"
              />
            </div>

            <Button
              type="submit"
              variant="secondary"
              disabled={hint !== null}
              title={hint ?? "Aplicar rango personalizado"}
            >
              <CalendarRange className="h-4 w-4" />
              Aplicar
            </Button>
          </form>
        ) : null}
      </div>

      {periodo === "personalizado" && hint ? (
        <p
          id="reporte-rango-hint"
          role="status"
          className="text-xs text-muted-foreground"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}
