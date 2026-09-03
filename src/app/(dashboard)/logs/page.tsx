import { Suspense } from "react";
import { ScrollText } from "lucide-react";
import { listLogs } from "@/actions/logs";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FiltersBar } from "@/components/shared/filters";
import { DataTablePagination } from "@/components/shared/data-table-pagination";
import {
  enumParam,
  pageParam,
  strParam,
  type SearchParams,
} from "@/components/shared/params";
import { LOG_NIVEL_LABEL, LOG_NIVEL_TONE, labelOf, toneOf } from "@/components/shared/labels";
import { formatDateTime } from "@/components/shared/format";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata = { title: "Logs / Errores · Senior-IA" };

const NIVELES = ["info", "warn", "error", "debug"] as const;

export default async function LogsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const page = pageParam(searchParams);
  const q = strParam(searchParams, "q");
  const nivel = enumParam(searchParams, "nivel", NIVELES);
  const servicio = strParam(searchParams, "servicio");

  const res = await listLogs({ page, pageSize: 25, q, nivel, servicio });

  const filters = [
    { type: "search" as const, key: "q", placeholder: "Buscar en el mensaje…" },
    {
      type: "select" as const,
      key: "nivel",
      placeholder: "Nivel",
      options: NIVELES.map((n) => ({ value: n, label: LOG_NIVEL_LABEL[n] })),
    },
    { type: "search" as const, key: "servicio", placeholder: "Servicio…" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Logs / Errores"
        description="Telemetría de las últimas 72 horas (retención máxima)."
      />

      <Suspense fallback={null}>
        <FiltersBar filters={filters} />
      </Suspense>

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : res.data.items.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="No hay logs"
          description="No se encontraron entradas en las últimas 72 horas."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Fecha</TableHead>
                <TableHead>Nivel</TableHead>
                <TableHead>Servicio</TableHead>
                <TableHead className="max-w-xl">Mensaje</TableHead>
                <TableHead className="w-40">Contexto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="align-top text-muted-foreground">
                    {formatDateTime(l.created_at)}
                  </TableCell>
                  <TableCell className="align-top">
                    <StatusBadge tone={toneOf(l.nivel, LOG_NIVEL_TONE)}>
                      {labelOf(l.nivel, LOG_NIVEL_LABEL)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="align-top">
                    <span className="font-mono text-xs">{l.servicio || "—"}</span>
                  </TableCell>
                  <TableCell className="align-top">
                    <span className="line-clamp-2 break-words font-mono text-xs">
                      {l.mensaje}
                    </span>
                  </TableCell>
                  <TableCell className="align-top">
                    {l.contexto ? (
                      <details className="text-xs">
                        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                          Ver contexto
                        </summary>
                        <pre className="mt-2 max-h-40 overflow-auto rounded-md bg-muted p-2 text-[11px] whitespace-pre-wrap break-words">
                          {JSON.stringify(l.contexto, null, 2)}
                        </pre>
                      </details>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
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
