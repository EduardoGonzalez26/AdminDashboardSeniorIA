"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createContratante, updateContratante } from "@/actions/contratantes";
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
import type { ContratanteRow } from "@/types/contracts";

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

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function ContratanteFormDialog({
  contratante,
  trigger,
}: {
  contratante?: ContratanteRow | null;
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const isEdit = Boolean(contratante);

  const [nombre, setNombre] = React.useState(contratante?.nombre_completo ?? "");
  const [telefono, setTelefono] = React.useState(contratante?.telefono ?? "");
  const [email, setEmail] = React.useState(contratante?.email ?? "");
  const [relacion, setRelacion] = React.useState(contratante?.relacion_con_adulto ?? "");
  const [plan, setPlan] = React.useState(contratante?.plan_contratado ?? "");
  const [membresia, setMembresia] = React.useState(contratante?.estado_membresia ?? "");
  const [inicioPrueba, setInicioPrueba] = React.useState(
    toDateInput(contratante?.fecha_inicio_prueba),
  );
  const [inicioPago, setInicioPago] = React.useState(
    toDateInput(contratante?.fecha_inicio_pago),
  );
  const [renovacion, setRenovacion] = React.useState(
    toDateInput(contratante?.fecha_renovacion),
  );
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Solo `admin` puede crear/editar contratantes; el `manager` no ve el control.
  const isAdmin = useIsAdmin();
  if (!isAdmin) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);

    const payload = {
      nombre_completo: nombre,
      telefono: telefono.trim() || null,
      email: email.trim() || null,
      relacion_con_adulto: relacion.trim() || null,
      plan_contratado: (plan || null) as "basico" | "completo" | "familia_plus" | null,
      estado_membresia: (membresia || null) as
        | "prueba"
        | "activo"
        | "vencido"
        | "cancelado"
        | null,
      fecha_inicio_prueba: inicioPrueba || null,
      fecha_inicio_pago: inicioPago || null,
      fecha_renovacion: renovacion || null,
    };

    const result = contratante
      ? await updateContratante({ id: contratante.id, ...payload })
      : await createContratante(payload);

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

    toast({ title: isEdit ? "Contratante actualizado" : "Contratante creado" });
    setOpen(false);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Editar contratante" : "Nuevo contratante"}
          </DialogTitle>
          <DialogDescription>
            Titular de la cuenta que paga el servicio.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre completo" htmlFor="t-nombre" className="sm:col-span-2">
              <Input
                id="t-nombre"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
            </Field>
            <Field label="Teléfono" htmlFor="t-telefono">
              <Input
                id="t-telefono"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
              />
            </Field>
            <Field label="Email" htmlFor="t-email">
              <Input
                id="t-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Relación con el adulto" htmlFor="t-relacion" className="sm:col-span-2">
              <Input
                id="t-relacion"
                placeholder="Ej. hijo, nieto"
                value={relacion}
                onChange={(e) => setRelacion(e.target.value)}
              />
            </Field>
            <Field label="Plan contratado" htmlFor="t-plan">
              <Select value={plan || "none"} onValueChange={(v) => setPlan(v === "none" ? "" : v)}>
                <SelectTrigger id="t-plan">
                  <SelectValue placeholder="Sin definir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin definir</SelectItem>
                  <SelectItem value="basico">Básico</SelectItem>
                  <SelectItem value="completo">Completo</SelectItem>
                  <SelectItem value="familia_plus">Familia Plus</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Estado de membresía" htmlFor="t-membresia">
              <Select value={membresia || "none"} onValueChange={(v) => setMembresia(v === "none" ? "" : v)}>
                <SelectTrigger id="t-membresia">
                  <SelectValue placeholder="Sin definir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin definir</SelectItem>
                  <SelectItem value="prueba">Prueba</SelectItem>
                  <SelectItem value="activo">Activo</SelectItem>
                  <SelectItem value="vencido">Vencido</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Inicio de prueba" htmlFor="t-prueba">
              <Input
                id="t-prueba"
                type="date"
                value={inicioPrueba}
                onChange={(e) => setInicioPrueba(e.target.value)}
              />
            </Field>
            <Field label="Inicio de pago" htmlFor="t-pago">
              <Input
                id="t-pago"
                type="date"
                value={inicioPago}
                onChange={(e) => setInicioPago(e.target.value)}
              />
            </Field>
            <Field label="Renovación" htmlFor="t-renovacion">
              <Input
                id="t-renovacion"
                type="date"
                value={renovacion}
                onChange={(e) => setRenovacion(e.target.value)}
              />
            </Field>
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
              {isEdit ? "Guardar cambios" : "Crear contratante"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
