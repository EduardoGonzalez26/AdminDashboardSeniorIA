import Link from "next/link";
import { Suspense } from "react";
import { MessageSquareText, PhoneCall } from "lucide-react";
import { listLlamadas } from "@/actions/llamadas";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { UsuarioCelda } from "@/components/shared/usuario-cell";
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
import {
  DIRECCION_LABEL,
  ESTADO_LLAMADA_LABEL,
  ESTADO_LLAMADA_TONE,
  TIPO_LLAMADA_LABEL,
  TIPO_LLAMADA_TONE,
  labelOf,
  toneOf,
} from "@/components/shared/labels";
import { formatDateTime, formatDuration } from "@/components/shared/format";
import { CostoValue } from "@/components/shared/costo-value";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata = { title: "Llamadas · Senior-IA" };

const DIRECCIONES = ["entrante", "saliente"] as const;
const ESTADOS = [
  "queued",
  "ringing",
  "in-progress",
  "completed",
  "busy",
  "failed",
  "no-answer",
  "canceled",
] as const;
const TIPOS = ["normal", "recordatorio", "emergencia"] as const;

export default async function LlamadasPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const page = pageParam(searchParams);
  const q = strParam(searchParams, "q");
  const direccion = enumParam(searchParams, "direccion", DIRECCIONES);
  const estado = enumParam(searchParams, "estado", ESTADOS);
  const tipo = enumParam(searchParams, "tipo", TIPOS);

  const res = await listLlamadas({ page, pageSize: 25, q, direccion, estado, tipo });

  const filters = [
    { type: "search" as const, key: "q", placeholder: "Buscar por número…" },
    {
      type: "select" as const,
      key: "direccion",
      placeholder: "Dirección",
      options: DIRECCIONES.map((d) => ({ value: d, label: DIRECCION_LABEL[d] })),
    },
    {
      type: "select" as const,
      key: "estado",
      placeholder: "Estado",
      options: ESTADOS.map((e) => ({ value: e, label: ESTADO_LLAMADA_LABEL[e] })),
    },
    {
      type: "select" as const,
      key: "tipo",
      placeholder: "Tipo",
      options: TIPOS.map((t) => ({ value: t, label: TIPO_LLAMADA_LABEL[t] })),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Llamadas"
        description="Historial de llamadas entrantes y salientes."
      />

      <Suspense fallback={null}>
        <FiltersBar filters={filters} />
      </Suspense>

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : res.data.items.length === 0 ? (
        <EmptyState
          icon={PhoneCall}
          title="No se encontraron llamadas"
          description="Ajusta los filtros o espera al próximo sync del worker."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-44">Fecha</TableHead>
                <TableHead>Dirección</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Usuario</TableHead>
                <TableHead>Números</TableHead>
                <TableHead className="text-right">Duración</TableHead>
                <TableHead className="text-right">Costo</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((l) => {
                return (
                  <TableRow key={l.id}>
                    <TableCell className="align-top text-muted-foreground">
                      {formatDateTime(l.fecha_inicio)}
                    </TableCell>
                    <TableCell className="align-top">
                      <StatusBadge tone={l.direccion === "entrante" ? "info" : "violet"} dot={false}>
                        {labelOf(l.direccion, DIRECCION_LABEL)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="align-top">
                      <StatusBadge tone={toneOf(l.tipo_llamada, TIPO_LLAMADA_TONE)} dot={false}>
                        {labelOf(l.tipo_llamada, TIPO_LLAMADA_LABEL)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="align-top">
                      <StatusBadge tone={toneOf(l.estado, ESTADO_LLAMADA_TONE)}>
                        {labelOf(l.estado, ESTADO_LLAMADA_LABEL)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="align-top">
                      <UsuarioCelda
                        usuarioId={l.usuario_id}
                        nombre={l.usuario_nombre}
                        telefono={l.usuario_telefono}
                      />
                    </TableCell>
                    <TableCell className="align-top tabular-nums">
                      <span className="block text-muted-foreground">{l.from_number ?? "—"}</span>
                      <span className="block">→ {l.to_number ?? "—"}</span>
                    </TableCell>
                    <TableCell className="align-top text-right tabular-nums">
                      {formatDuration(l.duracion)}
                    </TableCell>
                    <TableCell className="align-top text-right">
                      <CostoValue value={l.costo} />
                    </TableCell>
                    <TableCell className="align-top">
                      <Link
                        href={`/llamadas/${l.id}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        aria-label="Ver detalle de llamada"
                        title="Ver detalle de llamada"
                      >
                        <MessageSquareText className="h-4 w-4" />
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })}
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
