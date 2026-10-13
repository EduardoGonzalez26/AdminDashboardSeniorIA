import { Suspense } from "react";
import {
  BellRing,
  CalendarDays,
  Coins,
  Info,
  MessageSquare,
  PhoneCall,
  Users,
  Wallet,
} from "lucide-react";
import { getReporte } from "@/actions/reportes";
import { PageHeader } from "@/components/shared/page-header";
import { KpiCard } from "@/components/shared/kpi-card";
import { ErrorState } from "@/components/shared/error-state";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { CostoValue } from "@/components/shared/costo-value";
import { ReporteFiltros } from "@/components/reportes/reporte-filtros";
import { ReporteDescargas } from "@/components/reportes/reporte-descargas";
import {
  formatCurrency,
  formatDateTime,
  formatDuration,
  formatDurationText,
  formatNumber,
  formatPhone,
} from "@/components/shared/format";
import {
  DIRECCION_LABEL,
  ESTADO_LLAMADA_LABEL,
  ESTADO_LLAMADA_TONE,
  TIPO_LLAMADA_LABEL,
  TIPO_LLAMADA_TONE,
  labelOf,
  toneOf,
} from "@/components/shared/labels";
import {
  enumParam,
  strParam,
  type SearchParams,
} from "@/components/shared/params";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PeriodoReporte, ReporteData } from "@/types/contracts";

export const metadata = { title: "Reportes · Senior-IA" };

const PERIODOS = ["dia", "semana", "mes", "personalizado"] as const;

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Días visibles en la tabla de detalle; el archivo descargable incluye todos. */
const MAX_DIAS_TABLA = 62;

/** Llamadas visibles en la vista previa; el CSV incluye hasta 5,000. */
const MAX_LLAMADAS_PREVIEW = 10;

function ymdParam(value: string | undefined): string | undefined {
  return value && YMD_RE.test(value) ? value : undefined;
}

export default async function ReportesPage({
  searchParams,
}: {
  searchParams?: { periodo?: string; desde?: string; hasta?: string };
}) {
  const params = (searchParams ?? {}) as SearchParams;
  const periodo: PeriodoReporte =
    enumParam(params, "periodo", PERIODOS) ?? "dia";
  const desde = ymdParam(strParam(params, "desde"));
  const hasta = ymdParam(strParam(params, "hasta"));

  const res = await getReporte({ periodo, desde, hasta });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reportes"
        description="Genera y descarga reportes de operación por periodo."
      >
        <Suspense fallback={null}>
          <ReporteDescargas />
        </Suspense>
      </PageHeader>

      {/* Siempre visible, también si la acción falla: permite corregir el rango. */}
      <Suspense fallback={null}>
        <ReporteFiltros />
      </Suspense>

      {!res.ok ? (
        <div className="space-y-2">
          <ErrorState message={res.error.message} />
          <p className="text-center text-sm text-muted-foreground">
            Verifica el rango de fechas (formato YYYY-MM-DD, máximo 366 días,
            desde ≤ hasta).
          </p>
        </div>
      ) : (
        <ReporteContenido data={res.data} />
      )}
    </div>
  );
}

function ReporteContenido({ data }: { data: ReporteData }) {
  const { rango, kpis, porDia, llamadas } = data;

  const sinActividad = porDia.every(
    (dia) => dia.llamadas === 0 && dia.mensajes === 0 && dia.alertas === 0,
  );
  const diasVisibles =
    porDia.length > MAX_DIAS_TABLA ? porDia.slice(-MAX_DIAS_TABLA) : porDia;

  return (
    <div className="space-y-6">
      {/* Contexto del reporte */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium">{rango.etiqueta}</p>
        <p className="text-xs text-muted-foreground">
          Generado {formatDateTime(rango.generadoEn)} por {rango.generadoPor}
        </p>
      </div>

      {/* KPIs del periodo */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Llamadas total"
          value={formatNumber(kpis.llamadas.total)}
          icon={PhoneCall}
          hint={`${formatNumber(kpis.llamadas.completadas)} completadas · ${formatDurationText(
            kpis.llamadas.duracionPromedioSeg,
          )} prom.`}
        />
        <KpiCard
          label="Costo USD"
          value={formatCurrency(kpis.llamadas.costoTotal)}
          icon={Wallet}
          hint={`${formatNumber(kpis.llamadas.minutosTotales)} minutos totales`}
        />
        <KpiCard
          label="Mensajes WhatsApp"
          value={formatNumber(kpis.mensajes.total)}
          icon={MessageSquare}
          hint={`${formatNumber(kpis.mensajes.entrantes)} entrantes · ${formatNumber(
            kpis.mensajes.salientes,
          )} salientes`}
        />
        <KpiCard
          label="Usuarios nuevos"
          value={formatNumber(kpis.usuarios.nuevosEnPeriodo)}
          icon={Users}
          hint={`${formatNumber(kpis.usuarios.totalActivos)} activos al corte`}
        />
        <KpiCard
          label="Alertas nuevas"
          value={formatNumber(kpis.alertas.nuevasEnPeriodo)}
          icon={BellRing}
          tone={kpis.alertas.abiertasAlCorte > 0 ? "destructive" : "success"}
          hint={`${formatNumber(kpis.alertas.abiertasAlCorte)} abiertas al corte`}
        />
        <KpiCard
          label="Créditos consumidos"
          value={formatNumber(kpis.creditos.consumidosEnPeriodo)}
          icon={Coins}
          hint={`${formatNumber(kpis.creditos.usadosAlCorte)} / ${formatNumber(
            kpis.creditos.total,
          )} usados`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Detalle por día */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Detalle por día</CardTitle>
            <CardDescription>
              Actividad diaria del periodo seleccionado.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sinActividad ? (
              <EmptyState
                icon={CalendarDays}
                title="Sin actividad en el periodo"
                description="No se registraron llamadas, mensajes ni alertas en el rango seleccionado."
                className="py-8"
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead className="text-right">Llamadas</TableHead>
                    <TableHead className="text-right">Minutos</TableHead>
                    <TableHead className="text-right">Costo USD</TableHead>
                    <TableHead className="text-right">Mensajes</TableHead>
                    <TableHead className="text-right">Alertas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {diasVisibles.map((dia) => (
                    <TableRow key={dia.fecha}>
                      <TableCell title={dia.fecha}>{dia.etiqueta}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(dia.llamadas)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(dia.minutos)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(dia.costo)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(dia.mensajes)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(dia.alertas)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {porDia.length > MAX_DIAS_TABLA ? (
              <p className="mt-3 text-xs text-muted-foreground">
                El reporte descargable incluye los {formatNumber(porDia.length)}{" "}
                días del periodo.
              </p>
            ) : null}
          </CardContent>
        </Card>

        {/* Llamadas por estado */}
        <Card>
          <CardHeader>
            <CardTitle>Llamadas por estado</CardTitle>
            <CardDescription>
              Desglose de las {formatNumber(kpis.llamadas.total)} llamadas del
              periodo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              <li className="flex items-center justify-between gap-3 py-2 first:pt-0">
                <StatusBadge tone="success">Completadas</StatusBadge>
                <span className="font-medium tabular-nums">
                  {formatNumber(kpis.llamadas.completadas)}
                </span>
              </li>
              <li className="flex items-center justify-between gap-3 py-2">
                <StatusBadge tone="destructive">Fallidas</StatusBadge>
                <span className="font-medium tabular-nums">
                  {formatNumber(kpis.llamadas.fallidas)}
                </span>
              </li>
              <li className="flex items-center justify-between gap-3 py-2">
                <StatusBadge tone="info" dot={false}>
                  Entrantes
                </StatusBadge>
                <span className="font-medium tabular-nums">
                  {formatNumber(kpis.llamadas.entrantes)}
                </span>
              </li>
              <li className="flex items-center justify-between gap-3 py-2 last:pb-0">
                <StatusBadge tone="violet" dot={false}>
                  Salientes
                </StatusBadge>
                <span className="font-medium tabular-nums">
                  {formatNumber(kpis.llamadas.salientes)}
                </span>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Últimas llamadas del periodo */}
      <Card>
        <CardHeader>
          <CardTitle>Últimas llamadas del periodo</CardTitle>
          <CardDescription>
            Vista previa de las {MAX_LLAMADAS_PREVIEW} llamadas más recientes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.detalleTruncado ? (
            <Alert className="mb-4">
              <Info className="h-4 w-4" />
              <AlertTitle>Detalle truncado</AlertTitle>
              <AlertDescription>
                El detalle se truncó a 5,000 llamadas; reduce el rango para ver
                todo.
              </AlertDescription>
            </Alert>
          ) : null}

          {llamadas.length === 0 ? (
            <EmptyState
              icon={PhoneCall}
              title="Sin llamadas en el periodo"
              description="No se registraron llamadas en el rango seleccionado."
              className="py-8"
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-44">Fecha</TableHead>
                  <TableHead>Usuario / Número</TableHead>
                  <TableHead>Dirección</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Duración</TableHead>
                  <TableHead className="text-right">Costo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {llamadas.slice(0, MAX_LLAMADAS_PREVIEW).map((llamada, i) => (
                  <TableRow
                    key={`${llamada.fecha}-${llamada.numero ?? "sin-numero"}-${i}`}
                  >
                    <TableCell className="text-muted-foreground">
                      {formatDateTime(llamada.fecha)}
                    </TableCell>
                    <TableCell>
                      <span className="block">
                        {llamada.usuario ?? formatPhone(llamada.numero)}
                      </span>
                      {llamada.usuario && llamada.numero ? (
                        <span className="block text-xs tabular-nums text-muted-foreground">
                          {llamada.numero}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        tone={llamada.direccion === "entrante" ? "info" : "violet"}
                        dot={false}
                      >
                        {labelOf(llamada.direccion, DIRECCION_LABEL)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        tone={toneOf(llamada.tipo, TIPO_LLAMADA_TONE)}
                        dot={false}
                      >
                        {labelOf(llamada.tipo, TIPO_LLAMADA_LABEL)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        tone={toneOf(llamada.estado, ESTADO_LLAMADA_TONE)}
                      >
                        {labelOf(llamada.estado, ESTADO_LLAMADA_LABEL)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatDuration(llamada.duracionSeg)}
                    </TableCell>
                    <TableCell className="text-right">
                      <CostoValue value={llamada.costo} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <p className="mt-3 text-xs text-muted-foreground">
            El CSV incluye hasta 5,000 llamadas del periodo.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
