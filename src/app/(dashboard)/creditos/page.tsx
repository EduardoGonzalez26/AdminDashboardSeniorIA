import { Coins } from "lucide-react";
import { getCreditos, listHistorialCreditos } from "@/actions/creditos";
import { PageHeader } from "@/components/shared/page-header";
import { KpiCard } from "@/components/shared/kpi-card";
import { ErrorState } from "@/components/shared/error-state";
import { EmptyState } from "@/components/shared/empty-state";
import { CreditosRing } from "@/components/charts/creditos-ring";
import { HistorialCreditosChart } from "@/components/charts/historial-creditos-chart";
import { formatDateTime, formatNumber } from "@/components/shared/format";
import { StatusBadge } from "@/components/shared/status-badge";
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

export const metadata = { title: "Créditos · Senior-IA" };

export default async function CreditosPage() {
  const [actual, historial] = await Promise.all([
    getCreditos(),
    listHistorialCreditos({ page: 1, pageSize: 100 }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Créditos"
        description="Consumo de caracteres de voz (ElevenLabs)."
      />

      {!actual.ok ? (
        <ErrorState message={actual.error.message} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Créditos usados"
              value={formatNumber(actual.data.usados)}
              icon={Coins}
              hint="Caracteres consumidos"
            />
            <KpiCard
              label="Créditos totales"
              value={formatNumber(actual.data.total)}
              icon={Coins}
              hint="Límite de la suscripción"
            />
            <KpiCard
              label="Créditos restantes"
              value={formatNumber(actual.data.restantes)}
              icon={Coins}
              tone={actual.data.restantes != null && actual.data.restantes <= 0 ? "destructive" : "success"}
            />
            <div className="flex flex-col justify-between rounded-xl border bg-card p-5 shadow-sm">
              <p className="text-sm font-medium text-muted-foreground">Fuente</p>
              <div className="mt-2">
                <StatusBadge tone={actual.data.fuente === "elevenlabs" ? "success" : "warning"}>
                  {actual.data.fuente === "elevenlabs" ? "ElevenLabs" : "Desconocida"}
                </StatusBadge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {actual.data.fuente === "elevenlabs"
                  ? "Datos en vivo de la suscripción."
                  : "No fue posible consultar ElevenLabs."}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Uso actual</CardTitle>
                <CardDescription>Porcentaje de créditos consumidos.</CardDescription>
              </CardHeader>
              <CardContent>
                <CreditosRing
                  usados={actual.data.usados}
                  total={actual.data.total}
                />
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Historial de créditos</CardTitle>
                <CardDescription>
                  Últimas {historial.ok ? historial.data.items.length : 0} muestras.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!historial.ok ? (
                  <ErrorState message={historial.error.message} />
                ) : historial.data.items.length === 0 ? (
                  <EmptyState
                    icon={Coins}
                    title="Sin historial"
                    description="Aún no hay muestras de créditos registradas."
                  />
                ) : (
                  <HistorialCreditosChart data={historial.data.items} />
                )}
              </CardContent>
            </Card>
          </div>

          {historial.ok && historial.data.items.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Registro reciente</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead className="text-right">Usados</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historial.data.items.slice(0, 20).map((h) => (
                      <TableRow key={h.id}>
                        <TableCell className="text-muted-foreground">
                          {formatDateTime(h.created_at)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(h.usados)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(h.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
