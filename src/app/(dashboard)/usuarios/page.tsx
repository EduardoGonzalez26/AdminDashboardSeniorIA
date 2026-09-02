import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Users } from "lucide-react";
import { listUsuarios } from "@/actions/usuarios";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FiltersBar } from "@/components/shared/filters";
import { DataTablePagination } from "@/components/shared/data-table-pagination";
import {
  boolParam,
  enumParam,
  pageParam,
  strParam,
  type SearchParams,
} from "@/components/shared/params";
import { ARQUETIPO_LABEL, labelOf } from "@/components/shared/labels";
import { formatDate, initials } from "@/components/shared/format";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Usuarios · Senior-IA" };

const ARQUETIPOS = ["lia", "leo"] as const;

export default async function UsuariosPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const page = pageParam(searchParams);
  const q = strParam(searchParams, "q");
  const activo = boolParam(searchParams, "activo");
  const arquetipo = enumParam(searchParams, "arquetipo", ARQUETIPOS);

  const res = await listUsuarios({ page, pageSize: 25, q, activo, arquetipo });

  const filters = [
    { type: "search" as const, key: "q", placeholder: "Buscar nombre, apodo o teléfono…" },
    {
      type: "select" as const,
      key: "activo",
      placeholder: "Estado",
      options: [
        { value: "true", label: "Activos" },
        { value: "false", label: "Inactivos" },
      ],
    },
    {
      type: "select" as const,
      key: "arquetipo",
      placeholder: "Arquetipo",
      options: [
        { value: "lia", label: "Lía" },
        { value: "leo", label: "Leo" },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usuarios"
        description="Adultos mayores registrados en el servicio."
      />

      <Suspense fallback={null}>
        <FiltersBar filters={filters} />
      </Suspense>

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : res.data.items.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No se encontraron usuarios"
          description="Ajusta los filtros o espera a que lleguen nuevos registros."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-56">Usuario</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Arquetipo</TableHead>
                <TableHead>Edad</TableHead>
                <TableHead>Ciudad</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="hidden lg:table-cell">Alta</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <Link
                      href={`/usuarios/${u.id}`}
                      className="flex items-center gap-3 font-medium hover:underline"
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-primary/10 text-xs text-primary">
                          {initials(u.nombre)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0">
                        <span className="block truncate">{u.nombre}</span>
                        {u.apodo ? (
                          <span className="block truncate text-xs text-muted-foreground">
                            &ldquo;{u.apodo}&rdquo;
                          </span>
                        ) : null}
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {u.telefono_whatsapp}
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone="violet">
                      {labelOf(u.arquetipo, ARQUETIPO_LABEL)}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="tabular-nums">{u.edad ?? "—"}</TableCell>
                  <TableCell>{u.ciudad ?? "—"}</TableCell>
                  <TableCell>
                    <StatusBadge tone={u.activo ? "success" : "neutral"} dot={u.activo}>
                      {u.activo ? "Activo" : "Inactivo"}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">
                    {formatDate(u.created_at)}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/usuarios/${u.id}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      aria-label={`Ver detalle de ${u.nombre}`}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Link>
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
