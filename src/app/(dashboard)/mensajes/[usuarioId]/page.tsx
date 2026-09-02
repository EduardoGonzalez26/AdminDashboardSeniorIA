import Link from "next/link";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { getHiloWhatsApp } from "@/actions/whatsapp";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { formatDateTime } from "@/components/shared/format";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { WhatsAppMensaje } from "@/types/contracts";

function MessageBubble({ msg }: { msg: WhatsAppMensaje }) {
  const incoming = msg.direccion === "entrante";

  return (
    <div className={cn("flex", incoming ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "max-w-[78%] rounded-2xl px-3.5 py-2 text-sm",
          incoming
            ? "rounded-bl-sm bg-muted text-foreground"
            : "rounded-br-sm bg-primary text-primary-foreground",
        )}
      >
        {msg.numMedia > 0 ? (
          <p className={cn("text-xs", incoming ? "text-muted-foreground" : "text-primary-foreground/80")}>
            Archivo multimedia ({msg.numMedia})
          </p>
        ) : null}
        <p className="whitespace-pre-wrap break-words">{msg.cuerpo}</p>
        <p
          className={cn(
            "mt-1 text-[10px] tabular-nums",
            incoming ? "text-muted-foreground" : "text-primary-foreground/70",
          )}
        >
          {formatDateTime(msg.fechaEnvio)}
        </p>
      </div>
    </div>
  );
}

export default async function HiloWhatsAppPage({
  params,
}: {
  params: { usuarioId: string };
}) {
  const res = await getHiloWhatsApp({ usuarioId: params.usuarioId });

  return (
    <div className="space-y-6">
      <Link
        href="/mensajes"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Volver a mensajes
      </Link>

      {!res.ok ? (
        <ErrorState message={res.error.message} />
      ) : (
        <>
          <PageHeader
            title={res.data.nombre}
            description={`Hilo de WhatsApp · ${res.data.telefono}`}
          />

          <Card>
            <CardContent className="p-6">
              {res.data.mensajes.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="Sin mensajes"
                  description="No se encontraron mensajes de WhatsApp para este usuario."
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-center">
                    <StatusBadge tone="info" dot={false}>
                      {res.data.mensajes.length} mensajes
                    </StatusBadge>
                  </div>
                  {/* El action devuelve desc; mostramos en orden cronológico (asc). */}
                  {[...res.data.mensajes]
                    .reverse()
                    .map((m) => (
                      <MessageBubble key={m.sid} msg={m} />
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
