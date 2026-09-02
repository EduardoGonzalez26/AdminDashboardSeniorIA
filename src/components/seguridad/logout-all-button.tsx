"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { logoutAll } from "@/actions/seguridad";
import { toast } from "@/components/ui/use-toast";
import { ConfirmAction } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";

export function LogoutAllButton() {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);

  const handle = async () => {
    setPending(true);
    const res = await logoutAll();
    setPending(false);
    if (!res.ok) {
      toast({
        title: "Error",
        description: res.error.message,
        variant: "destructive",
      });
      return;
    }
    router.replace("/login");
    router.refresh();
  };

  return (
    <ConfirmAction
      trigger={
        <Button variant="destructive" disabled={pending}>
          Cerrar sesión global
        </Button>
      }
      title="Cerrar sesión global"
      description="Revoca todos los refresh tokens de tu cuenta. Deberás volver a iniciar sesión en todos tus dispositivos."
      confirmLabel="Cerrar sesión global"
      destructive
      onConfirm={handle}
    />
  );
}
