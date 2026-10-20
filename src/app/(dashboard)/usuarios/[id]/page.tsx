import Link from "next/link";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { getUsuario } from "@/actions/usuarios";
import { getCurrentAdminAction } from "@/actions/auth";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { EliminarUsuarioDialog } from "@/components/usuarios/eliminar-usuario-dialog";
import { UsuarioEditDialog } from "@/components/usuarios/usuario-edit-dialog";
import {
  DesactivarUsuarioDialog,
  ReactivarUsuarioButton,
} from "@/components/usuarios/usuario-actions";
import {
  ARQUETIPO_LABEL,
  CRITICIDAD_LABEL,
  CRITICIDAD_TONE,
  ESTADO_MEMBRESIA_LABEL,
  ESTADO_MEMBRESIA_TONE,
  GENERO_VOZ_LABEL,
  INTENCION_LABEL,
  INTENCION_TONE,
  MEMORIA_CATEGORIA_LABEL,
  MEMORIA_ORIGEN_LABEL,
  NIVEL_ESCALACION_LABEL,
  PLAN_LABEL,
  RECORDATORIO_TIPO_LABEL,
  labelOf,
  toneOf,
} from "@/components/shared/labels";
import { formatDate, formatDateTime, initials } from "@/components/shared/format";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-1.5">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="text-sm">{value || "—"}</dd>
    </div>
  );
}

export default async function UsuarioDetallePage({
  params,
}: {
  params: { id: string };
}) {
  const [res, current] = await Promise.all([
    getUsuario({ id: params.id }),
    getCurrentAdminAction(),
  ]);
  const isAdmin = current.ok && current.data?.role === "admin";

  if (!res.ok) {
    return (
      <div className="space-y-4">
        <Link
          href="/usuarios"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Volver a usuarios
        </Link>
        <ErrorState message={res.error.message} />
      </div>
    );
  }

  const { usuario, memoria, recordatorios, cuidadores, bitacora, alertas, contratante } =
    res.data;

  return (
    <div className="space-y-6">
      <Link
        href="/usuarios"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Volver a usuarios
      </Link>

      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <Avatar className="h-14 w-14">
                <AvatarFallback className="bg-primary/10 text-lg text-primary">
                  {initials(usuario.nombre)}
                </AvatarFallback>
              </Avatar>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-tight">
                    {usuario.nombre}
                  </h1>
                  <StatusBadge tone={usuario.activo ? "success" : "neutral"} dot={usuario.activo}>
                    {usuario.activo ? "Activo" : "Inactivo"}
                  </StatusBadge>
                  <StatusBadge tone="violet">
                    {labelOf(usuario.arquetipo, ARQUETIPO_LABEL)}
                  </StatusBadge>
                </div>
                {usuario.apodo ? (
                  <p className="text-sm text-muted-foreground">
                    &ldquo;{usuario.apodo}&rdquo;
                  </p>
                ) : null}
                <p className="text-sm tabular-nums text-muted-foreground">
                  {usuario.telefono_whatsapp}
                  {usuario.ciudad ? ` · ${usuario.ciudad}` : ""}
                  {usuario.edad != null ? ` · ${usuario.edad} años` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin ? (
                <>
                  <UsuarioEditDialog
                    usuario={usuario}
                    trigger={
                      <Button variant="outline" size="sm">
                        <Pencil className="h-4 w-4" />
                        Editar
                      </Button>
                    }
                  />
                  {usuario.activo ? (
                    <DesactivarUsuarioDialog
                      id={usuario.id}
                      nombre={usuario.nombre}
                      trigger={
                        <Button variant="destructive" size="sm">
                          Desactivar
                        </Button>
                      }
                    />
                  ) : (
                    <ReactivarUsuarioButton id={usuario.id} nombre={usuario.nombre} />
                  )}
                </>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="perfil">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="perfil">Perfil</TabsTrigger>
          <TabsTrigger value="memoria">Memoria ({memoria.length})</TabsTrigger>
          <TabsTrigger value="recordatorios">
            Recordatorios ({recordatorios.length})
          </TabsTrigger>
          <TabsTrigger value="cuidadores">Cuidadores ({cuidadores.length})</TabsTrigger>
          <TabsTrigger value="bitacora">Bitácora ({bitacora.length})</TabsTrigger>
          <TabsTrigger value="alertas">Alertas ({alertas.length})</TabsTrigger>
          <TabsTrigger value="contratante">Contratante</TabsTrigger>
        </TabsList>

        <TabsContent value="perfil">
          <Card>
            <CardContent className="p-6">
              <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
                <InfoRow label="Nombre" value={usuario.nombre} />
                <InfoRow label="Apodo" value={usuario.apodo} />
                <InfoRow label="Teléfono" value={usuario.telefono_whatsapp} />
                <InfoRow label="Edad" value={usuario.edad} />
                <InfoRow label="Ciudad" value={usuario.ciudad} />
                <InfoRow label="Condición médica" value={usuario.condicion_medica} />
                <InfoRow
                  label="Arquetipo"
                  value={labelOf(usuario.arquetipo, ARQUETIPO_LABEL)}
                />
                <InfoRow
                  label="Género de voz"
                  value={labelOf(usuario.genero_voz, GENERO_VOZ_LABEL)}
                />
                <InfoRow label="Nombre del asistente" value={usuario.nombre_asistente} />
                <InfoRow
                  label="Modos activos"
                  value={usuario.modos_activos?.join(", ")}
                />
                <InfoRow
                  label="Contexto de llamada"
                  value={usuario.contexto_llamada_actual}
                />
                <InfoRow
                  label="Voz de ElevenLabs"
                  value={usuario.elevenlabs_voice_id}
                />
                <InfoRow label="Alta" value={formatDateTime(usuario.created_at)} />
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="memoria">
          <Card>
            {memoria.length === 0 ? (
              <CardContent className="p-6 text-sm text-muted-foreground">
                Sin registros de memoria.
              </CardContent>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Categoría</TableHead>
                    <TableHead>Contenido</TableHead>
                    <TableHead>Origen</TableHead>
                    <TableHead className="w-44">Fecha</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {memoria.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <StatusBadge tone="info" dot={false}>
                          {labelOf(m.categoria, MEMORIA_CATEGORIA_LABEL)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="max-w-md">
                        <span className="line-clamp-3">{m.contenido}</span>
                      </TableCell>
                      <TableCell>
                        {labelOf(m.origen, MEMORIA_ORIGEN_LABEL)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDateTime(m.created_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="recordatorios">
          <Card>
            {recordatorios.length === 0 ? (
              <CardContent className="p-6 text-sm text-muted-foreground">
                Sin recordatorios configurados.
              </CardContent>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Horario</TableHead>
                    <TableHead>Días</TableHead>
                    <TableHead>Criticidad</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recordatorios.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.nombre}</TableCell>
                      <TableCell>{labelOf(r.tipo, RECORDATORIO_TIPO_LABEL)}</TableCell>
                      <TableCell className="tabular-nums">{r.horario ?? "—"}</TableCell>
                      <TableCell>{r.dias_semana?.join(", ") || "—"}</TableCell>
                      <TableCell>
                        <StatusBadge tone={toneOf(r.criticidad, CRITICIDAD_TONE)}>
                          {labelOf(r.criticidad, CRITICIDAD_LABEL)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone={r.activo ? "success" : "neutral"} dot={r.activo}>
                          {r.activo ? "Activo" : "Inactivo"}
                        </StatusBadge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="cuidadores">
          <Card>
            {cuidadores.length === 0 ? (
              <CardContent className="p-6 text-sm text-muted-foreground">
                Sin cuidadores asociados.
              </CardContent>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Teléfono</TableHead>
                    <TableHead>Relación</TableHead>
                    <TableHead>Escalación</TableHead>
                    <TableHead>Alertas riesgo</TableHead>
                    <TableHead>Resumen diario</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cuidadores.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.nombre}</TableCell>
                      <TableCell className="tabular-nums">
                        {c.telefono_whatsapp}
                      </TableCell>
                      <TableCell>{c.relacion ?? "—"}</TableCell>
                      <TableCell>
                        <StatusBadge
                          tone={c.nivel_escalacion === "primario" ? "info" : "neutral"}
                          dot={false}
                        >
                          {labelOf(c.nivel_escalacion, NIVEL_ESCALACION_LABEL)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell>{c.recibe_alertas_riesgo ? "Sí" : "No"}</TableCell>
                      <TableCell>{c.recibe_resumen_diario ? "Sí" : "No"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="bitacora">
          <Card>
            {bitacora.length === 0 ? (
              <CardContent className="p-6 text-sm text-muted-foreground">
                Sin interacciones registradas.
              </CardContent>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-44">Fecha</TableHead>
                    <TableHead>Intención</TableHead>
                    <TableHead>Mensaje del usuario</TableHead>
                    <TableHead>Respuesta</TableHead>
                    <TableHead>Alerta</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bitacora.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="align-top text-muted-foreground">
                        {formatDateTime(b.created_at)}
                      </TableCell>
                      <TableCell className="align-top">
                        <StatusBadge tone={toneOf(b.intencion_detectada, INTENCION_TONE)} dot={false}>
                          {labelOf(b.intencion_detectada, INTENCION_LABEL)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="max-w-xs align-top">
                        <span className="line-clamp-3">{b.mensaje_usuario ?? "—"}</span>
                      </TableCell>
                      <TableCell className="max-w-xs align-top">
                        <span className="line-clamp-3">{b.respuesta_asistente ?? "—"}</span>
                      </TableCell>
                      <TableCell className="align-top">
                        {b.alerta_generada ? (
                          <StatusBadge tone="destructive">Sí</StatusBadge>
                        ) : (
                          <span className="text-muted-foreground">No</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="alertas">
          <Card>
            {alertas.length === 0 ? (
              <CardContent className="p-6 text-sm text-muted-foreground">
                Sin alertas de bienestar.
              </CardContent>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-44">Fecha</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Mensaje</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {alertas.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="align-top text-muted-foreground">
                        {formatDateTime(a.created_at)}
                      </TableCell>
                      <TableCell className="align-top">
                        <StatusBadge tone="warning" dot={false}>
                          {a.tipo}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="max-w-lg align-top">
                        <span className="line-clamp-3">{a.mensaje}</span>
                      </TableCell>
                      <TableCell className="align-top">
                        <StatusBadge tone={a.resuelta ? "success" : "destructive"} dot={!a.resuelta}>
                          {a.resuelta ? "Resuelta" : "Abierta"}
                        </StatusBadge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="contratante">
          <Card>
            <CardContent className="p-6">
              {contratante ? (
                <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
                  <InfoRow label="Nombre" value={contratante.nombre_completo} />
                  <InfoRow label="Teléfono" value={contratante.telefono} />
                  <InfoRow label="Email" value={contratante.email} />
                  <InfoRow
                    label="Relación con el adulto"
                    value={contratante.relacion_con_adulto}
                  />
                  <InfoRow
                    label="Plan"
                    value={labelOf(contratante.plan_contratado, PLAN_LABEL)}
                  />
                  <div className="flex flex-col gap-0.5 py-1.5">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Membresía
                    </dt>
                    <dd className="text-sm">
                      <StatusBadge
                        tone={toneOf(
                          contratante.estado_membresia,
                          ESTADO_MEMBRESIA_TONE,
                        )}
                      >
                        {labelOf(
                          contratante.estado_membresia,
                          ESTADO_MEMBRESIA_LABEL,
                        )}
                      </StatusBadge>
                    </dd>
                  </div>
                  <InfoRow
                    label="Inicio de prueba"
                    value={formatDate(contratante.fecha_inicio_prueba)}
                  />
                  <InfoRow
                    label="Inicio de pago"
                    value={formatDate(contratante.fecha_inicio_pago)}
                  />
                  <InfoRow
                    label="Renovación"
                    value={formatDate(contratante.fecha_renovacion)}
                  />
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Este usuario no tiene un contratante asociado.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {isAdmin ? (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" aria-hidden="true" />
              Zona de peligro
            </CardTitle>
            <CardDescription className="max-w-3xl">
              <strong className="font-medium text-foreground">Desactivar</strong>{" "}
              es una baja lógica y reversible: el usuario deja de recibir
              llamadas y puedes reactivarlo después.{" "}
              <strong className="font-medium text-foreground">
                Eliminar definitivamente
              </strong>{" "}
              borra su perfil y sus datos personales; es irreversible.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  Eliminar definitivamente a {usuario.nombre}
                </p>
                <p className="text-sm text-muted-foreground">
                  Se eliminarán el perfil, la memoria, los recordatorios, los
                  cuidadores, la bitácora, las alertas, el feedback y la historia
                  de vida del usuario. El historial operativo de llamadas y
                  mensajes se conservará sin vínculo al usuario; se anonimizan los
                  registros asociados y, cuando el teléfono es válido para el
                  sistema, se registra una supresión para evitar reasociaciones.
                </p>
              </div>
              <EliminarUsuarioDialog
                usuario={{
                  id: usuario.id,
                  nombre: usuario.nombre,
                  telefono_whatsapp: usuario.telefono_whatsapp,
                  activo: usuario.activo,
                }}
                trigger={
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="w-full shrink-0 sm:w-auto"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Eliminar definitivamente
                  </Button>
                }
              />
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
