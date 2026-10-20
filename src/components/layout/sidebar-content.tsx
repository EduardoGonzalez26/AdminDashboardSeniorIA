"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { LogoutButton } from "@/components/layout/logout-button";
import type { AdminInfo } from "@/types/contracts";

function Brand() {
  return (
    <Link
      href="/resumen"
      className="flex items-center gap-2.5 px-3 py-2"
      aria-label="Senior-IA Dashboard"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Sparkles className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold tracking-tight">
          Senior-IA
        </span>
        <span className="block text-xs text-muted-foreground">
          Administración
        </span>
      </span>
    </Link>
  );
}

export function SidebarContent({
  admin,
  onNavigate,
}: {
  admin: AdminInfo | null;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  // Ocultar módulos restringidos según el rol (p. ej. Seguridad solo admin).
  const isAdmin = admin?.role === "admin";
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-3 py-3">
        <Brand />
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4 scrollbar-thin">
        <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Módulos
        </p>
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t px-3 py-3">
        {admin ? (
          <div className="space-y-1">
            <p className="truncate px-3 text-sm font-medium">
              {admin.nombre ?? "Administrador"}
            </p>
            <p className="truncate px-3 text-xs text-muted-foreground">
              {admin.email}
            </p>
          </div>
        ) : null}
        <LogoutButton />
      </div>
    </div>
  );
}
