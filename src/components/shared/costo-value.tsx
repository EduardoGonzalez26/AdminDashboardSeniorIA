import { COSTO_PENDIENTE, formatCosto } from "@/components/shared/format";
import { cn } from "@/lib/utils";

/**
 * Celda/valor de costo de una llamada.
 *
 * Cuando `costo` es `null`/`undefined` (Twilio aún no factura; el worker lo
 * rellena en el siguiente sync) muestra un placeholder apagado ("pendiente")
 * con un tooltip explicativo. Solo presentación: no altera el dato.
 */
export function CostoValue({
  value,
  className,
}: {
  value: number | null | undefined;
  className?: string;
}) {
  const pending = value == null || Number.isNaN(value);

  if (pending) {
    return (
      <span
        className={cn("italic text-muted-foreground", className)}
        title="Twilio aún no reporta el costo"
      >
        {COSTO_PENDIENTE}
      </span>
    );
  }

  return (
    <span className={cn("tabular-nums", className)}>{formatCosto(value)}</span>
  );
}
