"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { resolverFeedback } from "@/actions/feedback";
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

export function ResolverFeedbackDialog({
  id,
  trigger,
}: {
  id: string;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [resolucion, setResolucion] = React.useState("");

  const { run, isPending, error } = useServerAction(resolverFeedback, {
    successMessage: "Feedback marcado como resuelto",
  });

  // Solo `admin` puede resolver; el `manager` no ve el control.
  const isAdmin = useIsAdmin();
  if (!isAdmin) return null;

  const handleConfirm = async () => {
    const data = await run({ id, resolucion: resolucion.trim() || undefined });
    if (data) setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Resolver feedback</DialogTitle>
          <DialogDescription>
            Marca este elemento como resuelto. La nota queda registrada en auditoría.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <Label htmlFor="resolucion">Nota de resolución (opcional)</Label>
          <Textarea
            id="resolucion"
            rows={3}
            placeholder="Ej. se contactó al usuario y se solucionó"
            value={resolucion}
            onChange={(e) => setResolucion(e.target.value)}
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
          <Button type="button" disabled={isPending} onClick={handleConfirm}>
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Resolver
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
