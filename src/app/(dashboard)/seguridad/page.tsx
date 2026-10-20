import { ShieldCheck, UserPlus } from "lucide-react";
import { redirect } from "next/navigation";
import { listAdmins, listMfaFactors } from "@/actions/seguridad";
import { getCurrentAdminAction } from "@/actions/auth";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { ErrorState } from "@/components/shared/error-state";
import { CrearAdminDialog } from "@/components/seguridad/crear-admin-dialog";
import { AdminStatusButton } from "@/components/seguridad/admin-status-button";
import { MfaManager } from "@/components/seguridad/mfa-manager";
import { LogoutAllButton } from "@/components/seguridad/logout-all-button";
import { formatDate } from "@/components/shared/format";
import { Button } from "@/components/ui/button";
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

export const metadata = { title: "Seguridad · Senior-IA" };

export default async function SeguridadPage() {
  const current = await getCurrentAdminAction();
  const currentAdmin = current.ok ? current.data : null;

  // Gating de UX: Seguridad es solo para `admin`. El backend ya devuelve 403,
  // pero redirigimos antes de renderizar (y antes de cargar datos admin-only).
  if (currentAdmin?.role !== "admin") {
    redirect("/resumen");
  }

  const [admins, factors] = await Promise.all([
    listAdmins(),
    listMfaFactors(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Seguridad"
        description="Administradores nominados, autenticación y sesión."
      />

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div className="space-y-1.5">
            <CardTitle>Administradores</CardTitle>
            <CardDescription>
              Cuentas con acceso al panel (signup público deshabilitado).
            </CardDescription>
          </div>
          <CrearAdminDialog
            trigger={
              <Button>
                <UserPlus className="h-4 w-4" />
                Nuevo admin
              </Button>
            }
          />
        </CardHeader>
        <CardContent>
          {!admins.ok ? (
            <ErrorState message={admins.error.message} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Nombre</TableHead>
                  <TableHead>MFA</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="hidden lg:table-cell">Alta</TableHead>
                  <TableHead className="w-40 text-right">Acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {admins.data.map((a) => {
                  const isSelf = currentAdmin?.id === a.id;
                  return (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        {a.email}
                        {isSelf ? (
                          <span className="ml-2 text-xs text-muted-foreground">(tú)</span>
                        ) : null}
                      </TableCell>
                      <TableCell>{a.nombre ?? "—"}</TableCell>
                      <TableCell>
                        <StatusBadge tone={a.mfaEnabled ? "success" : "warning"} dot={a.mfaEnabled}>
                          {a.mfaEnabled ? "Activo" : "Inactivo"}
                        </StatusBadge>
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone={a.banned ? "destructive" : "success"} dot={!a.banned}>
                          {a.banned ? "Deshabilitado" : "Activo"}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">
                        {formatDate(a.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <AdminStatusButton admin={a} isSelf={isSelf} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tu cuenta · MFA</CardTitle>
            <CardDescription>
              Verificación en dos pasos con app autenticadora (TOTP).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!factors.ok ? (
              <ErrorState message={factors.error.message} />
            ) : (
              <MfaManager initialFactors={factors.data} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-muted-foreground" />
              Sesión
            </CardTitle>
            <CardDescription>
              Cierra tu sesión en todos los dispositivos a la vez.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              El cierre de sesión global revoca todos los refresh tokens de tu
              cuenta. Es útil si sospechas de acceso no autorizado.
            </p>
            <LogoutAllButton />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
