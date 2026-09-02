import Link from "next/link";
import { Suspense } from "react";
import { MessageSquare, MessageSquareText } from "lucide-react";
import { listUsuarios } from "@/actions/usuarios";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FiltersBar } from "@/components/shared/filters";
import { DataTablePagination } from "@/components/shared/data-table-pagination";
import { pageParam, strParam, type SearchParams } from "@/components/shared/params";
import { initials } from "@/components/shared/format";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata = { title: "Mensajes · Senior-IA" };

export default async function MensajesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const page = pageParam(searchParams);
  const q = strParam(searchParams, "q");
  const res = await listUsuarios({ page, pageSize: 25, q });

  const filters = [
    { type: "search" as const, key: "q", placeholder: "Buscar usuario por nombre o teléfono…" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mensajes"
        description="Hilos de WhatsApp por usuario (en vivo desde Twilio)."
      />

      <Suspense fallback={null}>
        <FiltersBar filters={filters} />
      </Suspense>

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : res.data.items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No se encontraron usuarios"
          description="Selecciona un usuario para ver su hilo de WhatsApp."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuario</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {res.data.items.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <Link
                      href={`/mensajes/${u.id}`}
                      className="flex items-center gap-3 font-medium hover:underline"
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-primary/10 text-xs text-primary">
                          {initials(u.nombre)}
                        </AvatarFallback>
                      </Avatar>
                      {u.nombre}
                    </Link>
                  </TableCell>
                  <TableCell className="tabular-nums">{u.telefono_whatsapp}</TableCell>
                  <TableCell>
                    <Link
                      href={`/mensajes/${u.id}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      aria-label={`Ver hilo de ${u.nombre}`}
                    >
                      <MessageSquareText className="h-4 w-4" />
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
