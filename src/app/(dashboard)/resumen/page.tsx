import {
  BellRing,
  MessageSquare,
  PhoneCall,
  Users,
} from "lucide-react";
import { getResumen } from "@/actions/resumen";
import { PageHeader } from "@/components/shared/page-header";
import { KpiCard } from "@/components/shared/kpi-card";
import { ErrorState } from "@/components/shared/error-state";
import { GastoBarChart } from "@/components/charts/gasto-chart";
import { CreditosRing } from "@/components/charts/creditos-ring";
import { LlamadasTendenciaChart } from "@/components/charts/llamadas-tendencia-chart";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCurrency, formatDurationText, formatNumber } from "@/components/shared/format";

export const metadata = { title: "Resumen · Senior-IA" };

export default async function ResumenPage() {
  const res = await getResumen();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resumen"
        description="Estado general del servicio al día de hoy."
      />

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Usuarios"
              value={formatNumber(res.data.usuarios.total)}
              icon={Users}
              hint={`${formatNumber(res.data.usuarios.activos)} activos · ${formatNumber(res.data.usuarios.nuevosHoy)} nuevos hoy`}
            />
            <KpiCard
              label="Llamadas hoy"
              value={formatNumber(res.data.llamadas.hoy)}
              icon={PhoneCall}
              hint={`Duración promedio: ${formatDurationText(res.data.llamadas.duracionPromedioSeg)}`}
            />
            <KpiCard
              label="Mensajes hoy"
              value={formatNumber(res.data.mensajes.hoy)}
              icon={MessageSquare}
              hint="WhatsApp entrantes y salientes"
            />
            <KpiCard
              label="Alertas abiertas"
              value={formatNumber(res.data.alertas.abiertas)}
              icon={BellRing}
              tone={res.data.alertas.abiertas > 0 ? "destructive" : "success"}
              hint={
                res.data.alertas.abiertas > 0
                  ? "Requieren atención"
                  : "Sin pendientes"
              }
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Gasto en llamadas</CardTitle>
                <CardDescription>
                  Costo acumulado por ventana de tiempo (USD).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <GastoBarChart data={res.data.gasto} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Créditos de voz</CardTitle>
                <CardDescription>Uso de ElevenLabs.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <CreditosRing
                  usados={res.data.creditos.usados}
                  total={res.data.creditos.total}
                />
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Usados</dt>
                    <dd className="font-medium tabular-nums">
                      {formatNumber(res.data.creditos.usados)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Restantes</dt>
                    <dd className="font-medium tabular-nums">
                      {formatNumber(res.data.creditos.restantes)}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </div>

          {res.data.llamadasPorDia ? (
            <Card>
              <CardHeader>
                <CardTitle>Llamadas por día</CardTitle>
                <CardDescription>
                  Tendencia de los últimos 7 días (UTC).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <LlamadasTendenciaChart data={res.data.llamadasPorDia} />
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
