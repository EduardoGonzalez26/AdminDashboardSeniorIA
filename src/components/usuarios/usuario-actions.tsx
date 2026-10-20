"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { desactivarUsuario, updateUsuario } from "@/actions/usuarios";
import { useServerAction } from "@/components/shared/use-server-action";
import { useIsAdmin } from "@/components/layout/admin-context";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function DesactivarUsuarioDialog({
  id,
  nombre,
  trigger,
}: {
  id: string;
  nombre: string;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [razon, setRazon] = React.useState("");

  const { run, isPending, error } = useServerAction(desactivarUsuario, {
    successMessage: "Usuario desactivado",
  });

  // Solo `admin` puede desactivar; el `manager` no ve el control.
  const isAdmin = useIsAdmin();
  if (!isAdmin) return null;

  const handleConfirm = async () => {
    const data = await run({ id, razon: razon.trim() || undefined });
    if (data) setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Desactivar usuario</DialogTitle>
          <DialogDescription>
            {nombre} dejará de recibir llamadas. Esta acción queda registrada en
            auditoría.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <Label htmlFor="razon">Motivo (opcional)</Label>
          <Textarea
            id="razon"
            rows={3}
            placeholder="Ej. el usuario solicitó pausar el servicio"
            value={razon}
            onChange={(e) => setRazon(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={handleConfirm}
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Desactivar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReactivarUsuarioButton({
  id,
  nombre,
}: {
  id: string;
  nombre: string;
}) {
  const { run, isPending } = useServerAction(updateUsuario, {
    successMessage: `${nombre} reactivado`,
  });

  // Solo `admin` puede reactivar; el `manager` no ve el control.
  const isAdmin = useIsAdmin();
  if (!isAdmin) return null;

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() => run({ id, activo: true })}
    >
      {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      Reactivar
    </Button>
  );
}
