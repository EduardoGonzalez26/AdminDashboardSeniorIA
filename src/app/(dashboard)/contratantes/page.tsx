import { Suspense } from "react";
import { Briefcase, Pencil, Plus } from "lucide-react";
import { listContratantes, deleteContratante } from "@/actions/contratantes";
import { getCurrentAdminAction } from "@/actions/auth";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FiltersBar } from "@/components/shared/filters";
import { DataTablePagination } from "@/components/shared/data-table-pagination";
import { ContratanteFormDialog } from "@/components/contratantes/contratante-form-dialog";
import { DeleteEntityButton } from "@/components/shared/delete-entity-button";
import {
  enumParam,
  pageParam,
  strParam,
  type SearchParams,
} from "@/components/shared/params";
import {
  ESTADO_MEMBRESIA_LABEL,
  ESTADO_MEMBRESIA_TONE,
  PLAN_LABEL,
  labelOf,
  toneOf,
} from "@/components/shared/labels";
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

export const metadata = { title: "Contratantes · Senior-IA" };

const PLANES = ["basico", "completo", "familia_plus"] as const;
const MEMBRESIAS = ["prueba", "activo", "vencido", "cancelado"] as const;

export default async function ContratantesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const page = pageParam(searchParams);
  const q = strParam(searchParams, "q");
  const estadoMembresia = enumParam(searchParams, "estadoMembresia", MEMBRESIAS);
  const plan = enumParam(searchParams, "plan", PLANES);

  const [res, current] = await Promise.all([
    listContratantes({ page, pageSize: 25, q, estadoMembresia, plan }),
    getCurrentAdminAction(),
  ]);
  const isAdmin = current.ok && current.data?.role === "admin";

  const filters = [
    { type: "search" as const, key: "q", placeholder: "Buscar por nombre, email o teléfono…" },
    {
      type: "select" as const,
      key: "plan",
      placeholder: "Plan",
      options: PLANES.map((p) => ({ value: p, label: PLAN_LABEL[p] })),
    },
    {
      type: "select" as const,
      key: "estadoMembresia",
      placeholder: "Membresía",
      options: MEMBRESIAS.map((m) => ({ value: m, label: ESTADO_MEMBRESIA_LABEL[m] })),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contratantes"
        description="Titulares de cuenta que pagan el servicio."
      >
        {isAdmin ? (
          <ContratanteFormDialog
            contratante={null}
            trigger={
              <Button>
                <Plus className="h-4 w-4" />
                Nuevo contratante
              </Button>
            }
          />
        ) : null}
      </PageHeader>

      <Suspense fallback={null}>
        <FiltersBar filters={filters} />
      </Suspense>

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : res.data.items.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No hay contratantes"
          description="Crea un contratante para empezar a gestionar las cuentas."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Membresía</TableHead>
                <TableHead>Relación</TableHead>
                {isAdmin ? (
                  <TableHead className="w-28 text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.nombre_completo}</TableCell>
                  <TableCell>{c.email ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">{c.telefono ?? "—"}</TableCell>
                  <TableCell>
                    <StatusBadge tone="violet" dot={false}>
                      {labelOf(c.plan_contratado, PLAN_LABEL)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={toneOf(c.estado_membresia, ESTADO_MEMBRESIA_TONE)}>
                      {labelOf(c.estado_membresia, ESTADO_MEMBRESIA_LABEL)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell>{c.relacion_con_adulto ?? "—"}</TableCell>
                  {isAdmin ? (
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <ContratanteFormDialog
                          contratante={c}
                          trigger={
                            <Button variant="ghost" size="sm" aria-label={`Editar ${c.nombre_completo}`}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                          }
                        />
                        <DeleteEntityButton
                          action={deleteContratante}
                          id={c.id}
                          entityName="Contratante"
                        />
                      </div>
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
