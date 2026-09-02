import Link from "next/link";

/**
 * Celda de "Usuario" para listados. Muestra el nombre resuelto (fallback al
 * teléfono) como texto principal y conserva el enlace "Ver usuario" como
 * accesorio. Si no hay `usuario_id`, muestra un guion.
 */
export function UsuarioCelda({
  usuarioId,
  nombre,
  telefono,
}: {
  usuarioId: string | null;
  nombre?: string | null;
  telefono?: string | null;
}) {
  if (!usuarioId) {
    return <span className="text-muted-foreground">—</span>;
  }

  const label = nombre?.trim() || telefono?.trim() || null;

  return (
    <div className="flex flex-col gap-0.5">
      {label ? <span className="font-medium">{label}</span> : null}
      <Link
        href={`/usuarios/${usuarioId}`}
        className="text-xs text-primary hover:underline"
      >
        Ver usuario
      </Link>
    </div>
  );
}
