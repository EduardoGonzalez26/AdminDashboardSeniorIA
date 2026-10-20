import Link from "next/link";
import { Suspense } from "react";
import { HeartHandshake, Pencil, Plus } from "lucide-react";
import { listCuidadores } from "@/actions/cuidadores";
import { listUsuarios } from "@/actions/usuarios";
import { getCurrentAdminAction } from "@/actions/auth";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FiltersBar } from "@/components/shared/filters";
import { DataTablePagination } from "@/components/shared/data-table-pagination";
import { CuidadorFormDialog } from "@/components/cuidadores/cuidador-form-dialog";
import { DeleteEntityButton } from "@/components/shared/delete-entity-button";
import { deleteCuidador } from "@/actions/cuidadores";
import { enumParam, pageParam, strParam, type SearchParams } from "@/components/shared/params";
import { NIVEL_ESCALACION_LABEL, labelOf } from "@/components/shared/labels";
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

export const metadata = { title: "Cuidadores · Senior-IA" };

const NIVELES = ["primario", "secundario"] as const;

export default async function CuidadoresPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const page = pageParam(searchParams);
  const q = strParam(searchParams, "q");
  const nivelEscalacion = enumParam(searchParams, "nivelEscalacion", NIVELES);

  const [res, usuariosRes, current] = await Promise.all([
    listCuidadores({ page, pageSize: 25, q, nivelEscalacion }),
    listUsuarios({ page: 1, pageSize: 200 }),
    getCurrentAdminAction(),
  ]);

  const usuarios = usuariosRes.ok ? usuariosRes.data.items : [];
  const nombrePorId = new Map(usuarios.map((u) => [u.id, u.nombre]));
  const isAdmin = current.ok && current.data?.role === "admin";

  const filters = [
    { type: "search" as const, key: "q", placeholder: "Buscar por nombre o teléfono…" },
    {
      type: "select" as const,
      key: "nivelEscalacion",
      placeholder: "Escalación",
      options: NIVELES.map((n) => ({ value: n, label: NIVEL_ESCALACION_LABEL[n] })),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cuidadores"
        description="Contactos de emergencia y personas de apoyo."
      >
        {isAdmin ? (
          <CuidadorFormDialog
            cuidador={null}
            usuarios={usuarios}
            trigger={
              <Button>
                <Plus className="h-4 w-4" />
                Nuevo cuidador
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
          icon={HeartHandshake}
          title="No hay cuidadores"
          description="Crea un cuidador para empezar a gestionar los contactos de apoyo."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Relación</TableHead>
                <TableHead>Escalación</TableHead>
                <TableHead>Adulto mayor</TableHead>
                <TableHead>Alertas riesgo</TableHead>
                <TableHead>Resumen diario</TableHead>
                {isAdmin ? (
                  <TableHead className="w-28 text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.nombre}</TableCell>
                  <TableCell className="tabular-nums">{c.telefono_whatsapp}</TableCell>
                  <TableCell>{c.relacion ?? "—"}</TableCell>
                  <TableCell>
                    <StatusBadge tone={c.nivel_escalacion === "primario" ? "info" : "neutral"} dot={false}>
                      {labelOf(c.nivel_escalacion, NIVEL_ESCALACION_LABEL)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell>
                    {c.usuario_id ? (
                      nombrePorId.get(c.usuario_id) ? (
                        <Link href={`/usuarios/${c.usuario_id}`} className="hover:underline">
                          {nombrePorId.get(c.usuario_id)}
                        </Link>
                      ) : (
                        <Link href={`/usuarios/${c.usuario_id}`} className="text-primary hover:underline">
                          Ver usuario
                        </Link>
                      )
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>{c.recibe_alertas_riesgo ? "Sí" : "No"}</TableCell>
                  <TableCell>{c.recibe_resumen_diario ? "Sí" : "No"}</TableCell>
                  {isAdmin ? (
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <CuidadorFormDialog
                          cuidador={c}
                          usuarios={usuarios}
                          trigger={
                            <Button variant="ghost" size="sm" aria-label={`Editar ${c.nombre}`}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                          }
                        />
                        <DeleteEntityButton
                          action={deleteCuidador}
                          id={c.id}
                          entityName="Cuidador"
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
