"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useServerAction } from "@/components/shared/use-server-action";
import { ConfirmAction } from "@/components/shared/confirm-dialog";
import { useIsAdmin } from "@/components/layout/admin-context";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/types/contracts";

/**
 * Botón de eliminación genérico para entidades con CRUD (cuidadores,
 * contratantes). Envuelve la acción en un diálogo de confirmación destructivo.
 */
export function DeleteEntityButton({
  action,
  id,
  entityName,
}: {
  action: (input: { id: string }) => Promise<ActionResult<{ id: string }>>;
  id: string;
  entityName: string;
}) {
  const { run, isPending } = useServerAction(action, {
    successMessage: `${entityName} eliminado`,
  });

  // Solo `admin` puede eliminar; el `manager` no ve el control.
  const isAdmin = useIsAdmin();
  if (!isAdmin) return null;

  return (
    <ConfirmAction
      trigger={
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
          Eliminar
        </Button>
      }
      title={`Eliminar ${entityName.toLowerCase()}`}
      description={`Esta acción no se puede deshacer y queda registrada en auditoría.`}
      confirmLabel={isPending ? "Eliminando…" : "Eliminar"}
      destructive
      onConfirm={async () => {
        await run({ id });
      }}
    />
  );
}
