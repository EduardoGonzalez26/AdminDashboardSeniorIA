"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, RefreshCw, Trash2 } from "lucide-react";
import {
  eliminarUsuario,
  getUsuarioEliminarImpacto,
} from "@/actions/usuarios";
import { formatNumber } from "@/components/shared/format";
import { useServerAction } from "@/components/shared/use-server-action";
import { useIsAdmin } from "@/components/layout/admin-context";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import type {
  ApiError,
  UsuarioEliminarConteos,
  UsuarioEliminarImpacto,
  UsuarioRow,
} from "@/types/contracts";

type UsuarioParaEliminar = Pick<
  UsuarioRow,
  "id" | "nombre" | "telefono_whatsapp" | "activo"
>;

type ConteoItem = {
  key: keyof UsuarioEliminarConteos;
  label: string;
};

const CONTEOS_ELIMINADOS: ConteoItem[] = [
  { key: "memoria", label: "Memoria del usuario" },
  { key: "recordatorios", label: "Recordatorios" },
  { key: "cuidadores", label: "Cuidadores" },
  { key: "bitacora", label: "Registros de bitácora" },
  { key: "alertas", label: "Alertas de bienestar" },
  { key: "feedback", label: "Feedback" },
  { key: "historiaVida", label: "Historia de vida" },
];

const CONTEOS_ANONIMIZADOS: ConteoItem[] = [
  { key: "llamadas", label: "Llamadas" },
  { key: "mensajesWhatsapp", label: "Mensajes de WhatsApp" },
];

function ListaConteos({
  conteos,
  items,
}: {
  conteos: UsuarioEliminarConteos;
  items: ConteoItem[];
}) {
  return (
    <dl className="mt-2 space-y-1.5 text-sm">
      {items.map(({ key, label }) => {
        const valor = conteos[key];
        return (
          <div key={key} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd
              className={
                valor === 0
                  ? "tabular-nums text-muted-foreground"
                  : "font-medium tabular-nums"
              }
            >
              {formatNumber(valor)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function ImpactoEliminacion({
  conteos,
}: {
  conteos: UsuarioEliminarConteos;
}) {
  return (
    <div className="space-y-3">
      <section className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
        <h4 className="text-sm font-semibold text-destructive">Se eliminarán</h4>
        <ListaConteos conteos={conteos} items={CONTEOS_ELIMINADOS} />
      </section>

      <section className="rounded-lg border bg-muted/30 p-3">
        <h4 className="text-sm font-semibold">Se conservarán anonimizados</h4>
        <ListaConteos conteos={conteos} items={CONTEOS_ANONIMIZADOS} />
        <p className="mt-2 text-xs text-muted-foreground">
          El historial operativo se conserva sin vínculo al usuario en la base
          local. Pueden existir registros no ligados y copias en proveedores
          externos (Twilio/ElevenLabs) o respaldos sujetas a la política de
          retención.
        </p>
      </section>

      <p className="text-xs text-muted-foreground">
        Los conteos son una estimación al abrir este diálogo y pueden variar por
        la actividad del asistente. El total definitivo se calcula al confirmar
        la eliminación.
      </p>
    </div>
  );
}

function EliminarUsuarioDialogBody({
  usuario,
  open,
  onPendingChange,
  onCompleted,
}: {
  usuario: UsuarioParaEliminar;
  open: boolean;
  onPendingChange: (pending: boolean) => void;
  onCompleted: () => void;
}) {
  const router = useRouter();
  const uid = React.useId();
  const confirmacionId = `${uid}-confirmacion`;
  const confirmacionHelpId = `${uid}-confirmacion-help`;
  const motivoId = `${uid}-motivo`;
  const motivoHelpId = `${uid}-motivo-help`;

  const [confirmacion, setConfirmacion] = React.useState("");
  const [motivo, setMotivo] = React.useState("");
  const [impacto, setImpacto] = React.useState<UsuarioEliminarImpacto | null>(
    null,
  );
  const [cargandoImpacto, setCargandoImpacto] = React.useState(true);
  const [impactoError, setImpactoError] = React.useState<ApiError | null>(null);

  // Invalida respuestas de peticiones anteriores al reintentar, cerrar o
  // desmontar: evita actualizar estado con datos obsoletos o tras el cierre.
  const peticionRef = React.useRef(0);
  const montadoRef = React.useRef(true);

  const { run, isPending, error } = useServerAction(eliminarUsuario, {
    refresh: false,
    successMessage: "Usuario eliminado definitivamente",
  });

  React.useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      peticionRef.current += 1;
    };
  }, []);

  // Invalida la carga en cuanto el diálogo empieza a cerrarse, sin esperar a
  // que termine la animación de salida y se desmonte el contenido.
  React.useEffect(() => {
    if (open) return;
    peticionRef.current += 1;
  }, [open]);

  React.useEffect(() => {
    onPendingChange(isPending);
    return () => onPendingChange(false);
  }, [isPending, onPendingChange]);

  const cargarImpacto = React.useCallback(async () => {
    const peticion = ++peticionRef.current;
    setCargandoImpacto(true);
    setImpactoError(null);
    setImpacto(null);

    try {
      const res = await getUsuarioEliminarImpacto({ id: usuario.id });
      if (!montadoRef.current || peticion !== peticionRef.current) return;

      if (res.ok) {
        setImpacto(res.data);
      } else {
        setImpactoError(res.error);
      }
    } catch {
      if (!montadoRef.current || peticion !== peticionRef.current) return;
      setImpactoError({
        code: "INTERNAL",
        message:
          "No se pudo calcular el impacto de la eliminación. Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      if (montadoRef.current && peticion === peticionRef.current) {
        setCargandoImpacto(false);
      }
    }
  }, [usuario.id]);

  React.useEffect(() => {
    if (!open) return;
    void cargarImpacto();
  }, [open, cargarImpacto]);

  const noEncontrado = impactoError?.code === "NOT_FOUND";
  const confirmacionCoincide =
    confirmacion.trim().toLowerCase() === usuario.nombre.trim().toLowerCase();
  const motivoValido = motivo.trim().length >= 5;
  const puedeEliminar =
    !cargandoImpacto &&
    impacto !== null &&
    !impactoError &&
    !isPending &&
    confirmacionCoincide &&
    motivoValido;

  const handleEliminar = async () => {
    if (!puedeEliminar) return;

    const data = await run({
      id: usuario.id,
      confirmacion: confirmacion.trim(),
      motivo: motivo.trim(),
    });

    if (!data) return;

    onCompleted();
    router.replace("/usuarios");
    router.refresh();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          Eliminar definitivamente
        </DialogTitle>
        <DialogDescription>
          Vas a eliminar el registro de{" "}
          <span className="font-medium text-foreground">{usuario.nombre}</span>.
          Esta acción no se puede deshacer desde el panel.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Acción irreversible</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              Se borrarán permanentemente el perfil y los datos personales de{" "}
              {usuario.nombre}. Esta acción no se puede deshacer desde el panel.
            </p>
            <p>
              Cuando el teléfono sea válido para el sistema, se registrará una
              supresión (hash) para impedir la reasociación de registros
              previos. Pueden conservarse copias en proveedores externos y
              respaldos según la política de retención.
            </p>
            {usuario.activo ? (
              <p className="font-medium">
                El usuario está activo. Podría seguir recibiendo llamadas o
                mensajes hasta que confirmes la eliminación.
              </p>
            ) : null}
          </AlertDescription>
        </Alert>

        <div className="rounded-lg border bg-muted/40 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Usuario a eliminar
          </p>
          <p className="mt-1 break-words text-sm font-medium">
            {usuario.nombre}
          </p>
          <p className="text-sm tabular-nums text-muted-foreground">
            {usuario.telefono_whatsapp}
          </p>
        </div>

        {cargandoImpacto ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Calculando el impacto de la eliminación…
          </div>
        ) : impactoError ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle>
              {noEncontrado
                ? "El usuario ya no existe"
                : "No se pudo cargar el impacto"}
            </AlertTitle>
            <AlertDescription className="space-y-3">
              <p>
                {noEncontrado
                  ? "El registro pudo haber sido eliminado por otro administrador. Cierra este diálogo y actualiza la lista de usuarios."
                  : impactoError.message}
              </p>
              {!noEncontrado ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void cargarImpacto()}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Reintentar
                </Button>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : impacto ? (
          <ImpactoEliminacion conteos={impacto.conteos} />
        ) : null}

        {impacto ? (
          <>
            <Separator />
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor={confirmacionId}>
                  Escribe el nombre exacto para confirmar
                </Label>
                <Input
                  id={confirmacionId}
                  value={confirmacion}
                  onChange={(event) => setConfirmacion(event.target.value)}
                  placeholder={usuario.nombre}
                  autoComplete="off"
                  autoFocus
                  maxLength={160}
                  spellCheck={false}
                  disabled={isPending}
                  aria-describedby={confirmacionHelpId}
                  aria-invalid={
                    confirmacion.length > 0 && !confirmacionCoincide
                  }
                />
                <p
                  id={confirmacionHelpId}
                  className="text-xs text-muted-foreground"
                >
                  Debe coincidir con{" "}
                  <span className="font-medium text-foreground">
                    {usuario.nombre}
                  </span>
                  . No distingue mayúsculas ni espacios al inicio o al final.
                </p>
                {confirmacion.length > 0 && !confirmacionCoincide ? (
                  <p className="text-xs text-destructive" role="status">
                    El nombre no coincide.
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={motivoId}>Motivo de la eliminación</Label>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {motivo.length}/500
                  </span>
                </div>
                <Textarea
                  id={motivoId}
                  rows={3}
                  value={motivo}
                  onChange={(event) => setMotivo(event.target.value)}
                  placeholder="Ej. solicitud de baja y eliminación de datos del titular"
                  maxLength={500}
                  disabled={isPending}
                  aria-describedby={motivoHelpId}
                  aria-invalid={motivo.length > 0 && !motivoValido}
                />
                <p id={motivoHelpId} className="text-xs text-muted-foreground">
                  Mínimo 5 caracteres. No incluyas datos personales en el
                  motivo.
                </p>
              </div>
            </div>
          </>
        ) : null}

        {error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle>No se pudo eliminar el usuario</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onCompleted}
          disabled={isPending}
        >
          {noEncontrado ? "Cerrar" : "Cancelar"}
        </Button>
        <Button
          type="button"
          variant="destructive"
          onClick={() => void handleEliminar()}
          disabled={!puedeEliminar}
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          )}
          {isPending ? "Eliminando…" : "Eliminar definitivamente"}
        </Button>
      </DialogFooter>
    </>
  );
}

/**
 * Diálogo de borrado definitivo de un usuario de `public.usuarios`.
 *
 * Carga el impacto al abrirse (se remonta en cada apertura para no reutilizar
 * conteos obsoletos), exige escribir el nombre exacto y un motivo, y no se
 * cierra mientras la Server Action está en curso.
 */
export function EliminarUsuarioDialog({
  usuario,
  trigger,
}: {
  usuario: UsuarioParaEliminar;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);
  const [session, setSession] = React.useState(0);

  // Solo `admin` puede eliminar; el `manager` no ve el control.
  const isAdmin = useIsAdmin();
  if (!isAdmin) return null;

  const handleOpenChange = (next: boolean) => {
    if (!next && isPending) return;
    if (next) setSession((current) => current + 1);
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        onEscapeKeyDown={(event) => {
          if (isPending) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (isPending) event.preventDefault();
        }}
      >
        <EliminarUsuarioDialogBody
          key={session}
          usuario={usuario}
          open={open}
          onPendingChange={setIsPending}
          onCompleted={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
