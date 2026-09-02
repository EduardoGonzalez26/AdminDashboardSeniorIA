import { Suspense } from "react";
import { History } from "lucide-react";
import { listAuditoria } from "@/actions/auditoria";
import { listAdmins } from "@/actions/seguridad";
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
import {
  AUDITORIA_ACCION_LABEL,
  AUDITORIA_ACCION_TONE,
  AUDITORIA_ENTIDAD_LABEL,
  labelOf,
  toneOf,
} from "@/components/shared/labels";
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

export const metadata = { title: "Auditoría · Senior-IA" };

const ACCIONES = ["crear", "editar", "desactivar", "resolver", "eliminar"] as const;
const ENTIDADES = ["usuario", "cuidador", "feedback", "alerta", "contratante"] as const;

export default async function AuditoriaPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const page = pageParam(searchParams);
  const adminId = strParam(searchParams, "adminId");
  const entidad = enumParam(searchParams, "entidad", ENTIDADES);
  const accion = enumParam(searchParams, "accion", ACCIONES);
  const desde = strParam(searchParams, "desde");
  const hasta = strParam(searchParams, "hasta");

  const [res, adminsRes] = await Promise.all([
    listAuditoria({ page, pageSize: 25, adminId, entidad, accion, desde, hasta }),
    listAdmins(),
  ]);

  const emailPorId = new Map(
    (adminsRes.ok ? adminsRes.data : []).map((a) => [a.id, a.email]),
  );

  const filters = [
    {
      type: "select" as const,
      key: "adminId",
      placeholder: "Administrador",
      options: (adminsRes.ok ? adminsRes.data : []).map((a) => ({
        value: a.id,
        label: a.email,
      })),
    },
    {
      type: "select" as const,
      key: "entidad",
      placeholder: "Entidad",
      options: ENTIDADES.map((e) => ({ value: e, label: AUDITORIA_ENTIDAD_LABEL[e] })),
    },
    {
      type: "select" as const,
      key: "accion",
      placeholder: "Acción",
      options: ACCIONES.map((a) => ({ value: a, label: AUDITORIA_ACCION_LABEL[a] })),
    },
    { type: "date" as const, key: "desde", placeholder: "Desde" },
    { type: "date" as const, key: "hasta", placeholder: "Hasta" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Auditoría"
        description="Rendición de cuentas de las acciones de administración."
      />

      <Suspense fallback={null}>
        <FiltersBar filters={filters} />
      </Suspense>

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : res.data.items.length === 0 ? (
        <EmptyState
          icon={History}
          title="Sin registros de auditoría"
          description="No hay acciones registradas con estos filtros."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Fecha</TableHead>
                <TableHead>Administrador</TableHead>
                <TableHead>Acción</TableHead>
                <TableHead>Entidad</TableHead>
                <TableHead>ID de entidad</TableHead>
                <TableHead className="w-40">Detalle</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="align-top text-muted-foreground">
                    {formatDateTime(r.created_at)}
                  </TableCell>
                  <TableCell className="align-top">
                    {emailPorId.get(r.admin_id) ?? (
                      <span className="font-mono text-xs text-muted-foreground">
                        {r.admin_id.slice(0, 8)}…
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    <StatusBadge tone={toneOf(r.accion, AUDITORIA_ACCION_TONE)} dot={false}>
                      {labelOf(r.accion, AUDITORIA_ACCION_LABEL)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="align-top">
                    {labelOf(r.entidad, AUDITORIA_ENTIDAD_LABEL)}
                  </TableCell>
                  <TableCell className="align-top font-mono text-xs text-muted-foreground">
                    {r.entidad_id ? `${r.entidad_id.slice(0, 8)}…` : "—"}
                  </TableCell>
                  <TableCell className="align-top">
                    {r.antes || r.despues ? (
                      <details className="text-xs">
                        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                          Ver cambios
                        </summary>
                        <pre className="mt-2 max-h-40 overflow-auto rounded-md bg-muted p-2 text-[11px] whitespace-pre-wrap break-words">
                          {JSON.stringify(
                            { antes: r.antes, despues: r.despues },
                            null,
                            2,
                          )}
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
