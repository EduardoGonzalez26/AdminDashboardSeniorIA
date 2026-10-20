"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { updateUsuario } from "@/actions/usuarios";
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
import { Textarea } from "@/components/ui/textarea";
import type { Arquetipo, GeneroVoz, UsuarioRow } from "@/types/contracts";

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

export function UsuarioEditDialog({
  usuario,
  trigger,
}: {
  usuario: UsuarioRow;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [nombre, setNombre] = React.useState(usuario.nombre);
  const [apodo, setApodo] = React.useState(usuario.apodo ?? "");
  const [telefono, setTelefono] = React.useState(usuario.telefono_whatsapp);
  const [edad, setEdad] = React.useState(
    usuario.edad != null ? String(usuario.edad) : "",
  );
  const [ciudad, setCiudad] = React.useState(usuario.ciudad ?? "");
  const [condicion, setCondicion] = React.useState(usuario.condicion_medica ?? "");
  const [arquetipo, setArquetipo] = React.useState<string>(usuario.arquetipo ?? "");
  const [generoVoz, setGeneroVoz] = React.useState<string>(
    usuario.genero_voz ?? "",
  );
  const [nombreAsistente, setNombreAsistente] = React.useState(
    usuario.nombre_asistente ?? "",
  );
  const [activo, setActivo] = React.useState(usuario.activo);

  const { run, isPending, error } = useServerAction(updateUsuario, {
    successMessage: "Usuario actualizado correctamente",
  });

  // Solo `admin` puede editar; el `manager` no ve el control.
  const isAdmin = useIsAdmin();
  if (!isAdmin) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = await run({
      id: usuario.id,
      nombre,
      apodo: apodo.trim() || null,
      telefono_whatsapp: telefono,
      edad: edad.trim() ? Number(edad) : null,
      ciudad: ciudad.trim() || null,
      condicion_medica: condicion.trim() || null,
      arquetipo: (arquetipo || null) as Arquetipo | null,
      genero_voz: (generoVoz || null) as GeneroVoz | null,
      nombre_asistente: nombreAsistente.trim() || null,
      activo,
    });
    if (data) setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar usuario</DialogTitle>
          <DialogDescription>
            Actualiza los datos del usuario. Los cambios se registran en auditoría.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre" htmlFor="nombre" className="sm:col-span-2">
              <Input
                id="nombre"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
            </Field>
            <Field label="Apodo" htmlFor="apodo">
              <Input
                id="apodo"
                value={apodo}
                onChange={(e) => setApodo(e.target.value)}
              />
            </Field>
            <Field label="Teléfono (WhatsApp)" htmlFor="telefono">
              <Input
                id="telefono"
                required
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
              />
            </Field>
            <Field label="Edad" htmlFor="edad">
              <Input
                id="edad"
                type="number"
                min={0}
                max={130}
                inputMode="numeric"
                value={edad}
                onChange={(e) => setEdad(e.target.value)}
              />
            </Field>
            <Field label="Ciudad" htmlFor="ciudad">
              <Input
                id="ciudad"
                value={ciudad}
                onChange={(e) => setCiudad(e.target.value)}
              />
            </Field>
            <Field label="Arquetipo" htmlFor="arquetipo">
              <Select value={arquetipo || "none"} onValueChange={(v) => setArquetipo(v === "none" ? "" : v)}>
                <SelectTrigger id="arquetipo">
                  <SelectValue placeholder="Sin definir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin definir</SelectItem>
                  <SelectItem value="lia">Lía</SelectItem>
                  <SelectItem value="leo">Leo</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Género de voz" htmlFor="genero">
              <Select value={generoVoz || "none"} onValueChange={(v) => setGeneroVoz(v === "none" ? "" : v)}>
                <SelectTrigger id="genero">
                  <SelectValue placeholder="Sin definir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin definir</SelectItem>
                  <SelectItem value="mujer">Mujer</SelectItem>
                  <SelectItem value="hombre">Hombre</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Nombre del asistente" htmlFor="asistente">
              <Input
                id="asistente"
                value={nombreAsistente}
                onChange={(e) => setNombreAsistente(e.target.value)}
              />
            </Field>
            <Field
              label="Condición médica"
              htmlFor="condicion"
              className="sm:col-span-2"
            >
              <Textarea
                id="condicion"
                rows={3}
                value={condicion}
                onChange={(e) => setCondicion(e.target.value)}
              />
            </Field>
          </div>

          <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
            <div className="space-y-0.5">
              <Label htmlFor="activo">Usuario activo</Label>
              <p className="text-xs text-muted-foreground">
                Inactivo = no recibe llamadas programadas.
              </p>
            </div>
            <Switch
              id="activo"
              checked={activo}
              onCheckedChange={setActivo}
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
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Guardar cambios
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
