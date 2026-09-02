import { redirect } from "next/navigation";
import { getCurrentAdminAction } from "@/actions/auth";
import { AppShell } from "@/components/layout/app-shell";

/**
 * Todo el panel depende de la sesión del admin y de datos en vivo; nada de este
 * grupo puede prerenderizarse estáticamente en build.
 */
export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const result = await getCurrentAdminAction();

  // El middleware ya hace el gate, pero validamos de nuevo en el servidor
  // (defensa en profundidad): sin sesión/admin → login.
  if (!result.ok || !result.data) {
    redirect("/login");
  }

  return <AppShell admin={result.data}>{children}</AppShell>;
}
