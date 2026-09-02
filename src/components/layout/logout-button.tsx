"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { logout } from "@/actions/auth";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/use-toast";

export function LogoutButton({
  asMenuItem = false,
  onDone,
}: {
  asMenuItem?: boolean;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);

  const handleLogout = async () => {
    setPending(true);
    try {
      const result = await logout({ scope: "local" });
      if (!result.ok) {
        toast({
          title: "Error al cerrar sesión",
          description: result.error.message,
          variant: "destructive",
        });
        return;
      }
      onDone?.();
      router.replace("/login");
      router.refresh();
    } finally {
      setPending(false);
    }
  };

  if (asMenuItem) {
    return (
      <DropdownMenuItem disabled={pending} onSelect={handleLogout}>
        <LogOut className="h-4 w-4" />
        Cerrar sesión
      </DropdownMenuItem>
    );
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={pending}
      className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
    >
      <LogOut className="h-4 w-4" />
      {pending ? "Cerrando…" : "Cerrar sesión"}
    </button>
  );
}
