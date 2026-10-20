import { Suspense } from "react";
import { CheckCircle2, MessagesSquare } from "lucide-react";
import { listFeedback } from "@/actions/feedback";
import { getCurrentAdminAction } from "@/actions/auth";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { UsuarioCelda } from "@/components/shared/usuario-cell";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FiltersBar } from "@/components/shared/filters";
import { DataTablePagination } from "@/components/shared/data-table-pagination";
import { ResolverFeedbackDialog } from "@/components/feedback/resolver-feedback-dialog";
import {
  boolParam,
  enumParam,
  pageParam,
  type SearchParams,
} from "@/components/shared/params";
import {
  FEEDBACK_ORIGEN_LABEL,
  FEEDBACK_TIPO_LABEL,
  FEEDBACK_TIPO_TONE,
  SENTIMIENTO_LABEL,
  SENTIMIENTO_TONE,
  labelOf,
  toneOf,
} from "@/components/shared/labels";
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

export const metadata = { title: "Feedback · Senior-IA" };

const TIPOS = ["queja", "sugerencia", "elogio", "fallo_tecnico"] as const;
const ORIGENES = ["in_call", "post_call", "whatsapp"] as const;
const SENTIMIENTOS = [
  "positivo",
  "neutral",
  "negativo",
  "frustracion",
  "confusion",
] as const;

export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const page = pageParam(searchParams);
  const tipo = enumParam(searchParams, "tipo", TIPOS);
  const origen = enumParam(searchParams, "origen", ORIGENES);
  const sentimiento = enumParam(searchParams, "sentimiento", SENTIMIENTOS);
  const resuelta = boolParam(searchParams, "resuelta");

  const [res, current] = await Promise.all([
    listFeedback({ page, pageSize: 25, tipo, origen, sentimiento, resuelta }),
    getCurrentAdminAction(),
  ]);
  const isAdmin = current.ok && current.data?.role === "admin";

  const filters = [
    {
      type: "select" as const,
      key: "tipo",
      placeholder: "Tipo",
      options: TIPOS.map((t) => ({ value: t, label: FEEDBACK_TIPO_LABEL[t] })),
    },
    {
      type: "select" as const,
      key: "origen",
      placeholder: "Origen",
      options: ORIGENES.map((o) => ({ value: o, label: FEEDBACK_ORIGEN_LABEL[o] })),
    },
    {
      type: "select" as const,
      key: "sentimiento",
      placeholder: "Sentimiento",
      options: SENTIMIENTOS.map((s) => ({ value: s, label: SENTIMIENTO_LABEL[s] })),
    },
    {
      type: "select" as const,
      key: "resuelta",
      placeholder: "Estado",
      options: [
        { value: "false", label: "Pendientes" },
        { value: "true", label: "Resueltos" },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Feedback"
        description="Quejas, sugerencias, elogios y fallos técnicos."
      />

      <Suspense fallback={null}>
        <FiltersBar filters={filters} />
      </Suspense>

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : res.data.items.length === 0 ? (
        <EmptyState
          icon={MessagesSquare}
          title="No hay feedback"
          description="Ajusta los filtros o espera nuevos comentarios de los usuarios."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Fecha</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="max-w-md">Contenido</TableHead>
                <TableHead>Usuario</TableHead>
                <TableHead>Origen</TableHead>
                <TableHead>Sentimiento</TableHead>
                <TableHead>Estado</TableHead>
                {isAdmin ? <TableHead className="w-28">Acción</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((f) => (
                <TableRow key={f.id}>
                  <TableCell className="align-top text-muted-foreground">
                    {formatDateTime(f.created_at)}
                  </TableCell>
                  <TableCell className="align-top">
                    <StatusBadge tone={toneOf(f.tipo, FEEDBACK_TIPO_TONE)} dot={false}>
                      {labelOf(f.tipo, FEEDBACK_TIPO_LABEL)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="align-top">
                    <span className="line-clamp-3">{f.contenido}</span>
                  </TableCell>
                  <TableCell className="align-top">
                    <UsuarioCelda
                      usuarioId={f.usuario_id}
                      nombre={f.usuario_nombre}
                      telefono={f.usuario_telefono}
                    />
                  </TableCell>
                  <TableCell className="align-top">
                    {labelOf(f.origen, FEEDBACK_ORIGEN_LABEL)}
                  </TableCell>
                  <TableCell className="align-top">
                    <StatusBadge tone={toneOf(f.sentimiento, SENTIMIENTO_TONE)}>
                      {labelOf(f.sentimiento, SENTIMIENTO_LABEL)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="align-top">
                    <StatusBadge tone={f.resuelta ? "success" : "warning"} dot={!f.resuelta}>
                      {f.resuelta ? "Resuelto" : "Pendiente"}
                    </StatusBadge>
                  </TableCell>
                  {isAdmin ? (
                    <TableCell className="align-top">
                      {f.resuelta ? (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <CheckCircle2 className="h-4 w-4" />
                          Resuelto
                        </span>
                      ) : (
                        <ResolverFeedbackDialog
                          id={f.id}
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
