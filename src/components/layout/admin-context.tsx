"use client";

import * as React from "react";
import type { AdminInfo } from "@/types/contracts";

type AdminContextValue = { admin: AdminInfo | null };

/**
 * Contexto de cliente que expone el admin autenticado (y por tanto su `role`)
 * a los componentes de acción. Lo provee `AppShell`, que recibe `admin` desde
 * el layout del dashboard.
 *
 * El gating de escritura se basa en `admin.role === "admin"`: los `manager`
 * solo tienen lectura. El backend ya valida permisos (403); esto es solo la
 * capa de UX para ocultar controles que no pueden usar.
 */
const AdminContext = React.createContext<AdminContextValue | null>(null);

export function AdminProvider({
  admin,
  children,
}: {
  admin: AdminInfo | null;
  children: React.ReactNode;
}) {
  const value = React.useMemo(() => ({ admin }), [admin]);
  return (
    <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
  );
}

/**
 * Admin autenticado o `null` si no hay proveedor/sesión. Fuera del dashboard
 * devuelve `null` (fail-closed para cualquier gating).
 */
export function useAdmin(): AdminInfo | null {
  const ctx = React.useContext(AdminContext);
  return ctx?.admin ?? null;
}

/**
 * `true` únicamente si el rol actual tiene permisos de escritura (`admin`).
 * Los `manager` (solo lectura) y la ausencia de sesión devuelven `false`.
 */
export function useIsAdmin(): boolean {
  return useAdmin()?.role === "admin";
}
