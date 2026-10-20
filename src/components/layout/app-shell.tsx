"use client";

import * as React from "react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { SidebarContent } from "@/components/layout/sidebar-content";
import { Header } from "@/components/layout/header";
import { RouteProgress } from "@/components/layout/route-progress";
import { AdminProvider } from "@/components/layout/admin-context";
import type { AdminInfo } from "@/types/contracts";

export function AppShell({
  admin,
  children,
}: {
  admin: AdminInfo | null;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <AdminProvider admin={admin}>
      <div className="min-h-screen">
        {/* Barra de progreso en cambios de ruta (decorativa) */}
        <RouteProgress />

        {/* Sidebar de escritorio (fija) */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r bg-background lg:block">
          <SidebarContent admin={admin} />
        </aside>

        {/* Sidebar móvil (Sheet) */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-72 p-0 sm:w-72">
            <SidebarContent
              admin={admin}
              onNavigate={() => setMobileOpen(false)}
            />
          </SheetContent>
        </Sheet>

        <div className="flex min-h-screen flex-col lg:pl-64">
          <Header admin={admin} onOpenMenu={() => setMobileOpen(true)} />
          <main className="flex-1">
            <div className="mx-auto w-full max-w-[1440px] p-4 sm:p-6 lg:p-8">
              {children}
            </div>
          </main>
        </div>
      </div>
    </AdminProvider>
  );
}
