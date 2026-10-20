import { Suspense } from "react";
import { BellRing, CheckCircle2 } from "lucide-react";
import { listAlertas } from "@/actions/alertas";
import { getCurrentAdminAction } from "@/actions/auth";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { UsuarioCelda } from "@/components/shared/usuario-cell";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FiltersBar } from "@/components/shared/filters";
import { DataTablePagination } from "@/components/shared/data-table-pagination";
import { ResolverAlertaDialog } from "@/components/alertas/resolver-alerta-dialog";
import { boolParam, pageParam, type SearchParams } from "@/components/shared/params";
import { formatDateTime } from "@/components/shared/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata = { title: "Alertas · Senior-IA" };

export default async function AlertasPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const page = pageParam(searchParams);
  const resuelta = boolParam(searchParams, "resuelta");

  const [res, current] = await Promise.all([
    listAlertas({ page, pageSize: 25, resuelta }),
    getCurrentAdminAction(),
  ]);
  const isAdmin = current.ok && current.data?.role === "admin";

  const filters = [
    {
      type: "select" as const,
      key: "resuelta",
      placeholder: "Estado",
      options: [
        { value: "false", label: "Abiertas" },
        { value: "true", label: "Resueltas" },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alertas de bienestar"
        description="Eventos de riesgo que requieren atención."
      />

      <Suspense fallback={null}>
        <FiltersBar filters={filters} />
      </Suspense>

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : res.data.items.length === 0 ? (
        <EmptyState
          icon={BellRing}
          title="No hay alertas"
          description="No se encontraron alertas con estos filtros."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Fecha</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="max-w-md">Mensaje</TableHead>
                <TableHead>Usuario</TableHead>
                <TableHead>Estado</TableHead>
                {isAdmin ? <TableHead className="w-28">Acción</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="align-top text-muted-foreground">
                    {formatDateTime(a.created_at)}
                  </TableCell>
                  <TableCell className="align-top">
                    <StatusBadge tone="warning" dot={false}>
                      {a.tipo}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="align-top">
                    <span className="line-clamp-3">{a.mensaje}</span>
                  </TableCell>
                  <TableCell className="align-top">
                    <UsuarioCelda
                      usuarioId={a.usuario_id}
                      nombre={a.usuario_nombre}
                      telefono={a.usuario_telefono}
                    />
                  </TableCell>
                  <TableCell className="align-top">
                    <StatusBadge tone={a.resuelta ? "success" : "destructive"} dot={!a.resuelta}>
                      {a.resuelta ? "Resuelta" : "Abierta"}
                    </StatusBadge>
                  </TableCell>
                  {isAdmin ? (
                    <TableCell className="align-top">
                      {a.resuelta ? (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <CheckCircle2 className="h-4 w-4" />
                          Resuelta
                        </span>
                      ) : (
                        <ResolverAlertaDialog
                          id={a.id}
                          trigger={
                            <Button variant="outline" size="sm">
                              Resolver
                            </Button>
                          }
                        />
                      )}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Suspense fallback={null}>
            <DataTablePagination
              total={res.data.total}
              page={res.data.page}
              pageSize={res.data.pageSize}
              totalPages={res.data.totalPages}
            />
          </Suspense>
        </Card>
      )}
    </div>
  );
}
