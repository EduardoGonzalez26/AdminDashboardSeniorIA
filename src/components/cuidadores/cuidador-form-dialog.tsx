"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createCuidador, updateCuidador } from "@/actions/cuidadores";
import { toast } from "@/components/ui/use-toast";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { CuidadorRow } from "@/types/contracts";

function Field({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor}>{label}</Label>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

export function CuidadorFormDialog({
  cuidador,
  usuarios,
  trigger,
}: {
  cuidador?: CuidadorRow | null;
  usuarios: { id: string; nombre: string }[];
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const isEdit = Boolean(cuidador);

  const [open, setOpen] = React.useState(false);
  const [nombre, setNombre] = React.useState(cuidador?.nombre ?? "");
  const [telefono, setTelefono] = React.useState(cuidador?.telefono_whatsapp ?? "");
  const [relacion, setRelacion] = React.useState(cuidador?.relacion ?? "");
  const [nivel, setNivel] = React.useState(cuidador?.nivel_escalacion ?? "");
  const [alertas, setAlertas] = React.useState(cuidador?.recibe_alertas_riesgo ?? true);
  const [resumen, setResumen] = React.useState(cuidador?.recibe_resumen_diario ?? false);
  const [usuarioId, setUsuarioId] = React.useState(cuidador?.usuario_id ?? "");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Solo `admin` puede crear/editar cuidadores; el `manager` no ve el control.
  const isAdmin = useIsAdmin();
  if (!isAdmin) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);

    const payload = {
      nombre,
      telefono_whatsapp: telefono,
      relacion: relacion.trim() || null,
      nivel_escalacion: (nivel || null) as "primario" | "secundario" | null,
      recibe_alertas_riesgo: alertas,
      recibe_resumen_diario: resumen,
      usuario_id: usuarioId || null,
    };

    const result = cuidador
      ? await updateCuidador({ id: cuidador.id, ...payload })
      : await createCuidador(payload);

    setPending(false);

    if (!result.ok) {
      setError(result.error.message);
      toast({
        title: "Error",
        description: result.error.message,
        variant: "destructive",
      });
      return;
    }

    toast({ title: isEdit ? "Cuidador actualizado" : "Cuidador creado" });
    setOpen(false);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar cuidador" : "Nuevo cuidador"}</DialogTitle>
          <DialogDescription>
            Datos de contacto y notificaciones del cuidador.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre" htmlFor="c-nombre" className="sm:col-span-2">
              <Input
                id="c-nombre"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
            </Field>
            <Field label="Teléfono (WhatsApp)" htmlFor="c-telefono">
              <Input
                id="c-telefono"
                required
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
              />
            </Field>
            <Field label="Relación" htmlFor="c-relacion">
              <Input
                id="c-relacion"
                placeholder="Ej. hijo, hija, vecino"
                value={relacion}
                onChange={(e) => setRelacion(e.target.value)}
              />
            </Field>
            <Field label="Nivel de escalación" htmlFor="c-nivel">
              <Select value={nivel || "none"} onValueChange={(v) => setNivel(v === "none" ? "" : v)}>
                <SelectTrigger id="c-nivel">
                  <SelectValue placeholder="Sin definir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin definir</SelectItem>
                  <SelectItem value="primario">Primario</SelectItem>
                  <SelectItem value="secundario">Secundario</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Adulto mayor" htmlFor="c-usuario">
              <Select value={usuarioId || "none"} onValueChange={(v) => setUsuarioId(v === "none" ? "" : v)}>
                <SelectTrigger id="c-usuario">
                  <SelectValue placeholder="Sin asociar" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin asociar</SelectItem>
                  {usuarios.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="c-alertas">Recibe alertas de riesgo</Label>
              <Switch id="c-alertas" checked={alertas} onCheckedChange={setAlertas} />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="c-resumen">Recibe resumen diario</Label>
              <Switch id="c-resumen" checked={resumen} onCheckedChange={setResumen} />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isEdit ? "Guardar cambios" : "Crear cuidador"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
