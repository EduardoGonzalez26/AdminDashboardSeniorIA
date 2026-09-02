"use client";

import { Loader2 } from "lucide-react";
import { disableAdmin, enableAdmin } from "@/actions/seguridad";
import { useServerAction } from "@/components/shared/use-server-action";
import { ConfirmAction } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { AdminInfo } from "@/types/contracts";

export function AdminStatusButton({
  admin,
  isSelf,
}: {
  admin: AdminInfo;
  isSelf: boolean;
}) {
  const disable = useServerAction(disableAdmin, {
    successMessage: "Administrador deshabilitado",
  });
  const enable = useServerAction(enableAdmin, {
    successMessage: "Administrador habilitado",
  });

  if (isSelf) {
    return (
      <span className="text-xs font-medium text-muted-foreground">Tu cuenta</span>
    );
  }

  if (admin.banned) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={enable.isPending}
        onClick={() => enable.run({ id: admin.id })}
      >
        {enable.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Habilitar
      </Button>
    );
  }

  return (
    <ConfirmAction
      trigger={
        <Button variant="destructive" size="sm">
          Deshabilitar
        </Button>
      }
      title="Deshabilitar administrador"
      description={`${admin.email} perderá el acceso inmediatamente.`}
      confirmLabel={disable.isPending ? "Deshabilitando…" : "Deshabilitar"}
      destructive
      onConfirm={async () => {
        await disable.run({ id: admin.id });
      }}
    />
  );
}
