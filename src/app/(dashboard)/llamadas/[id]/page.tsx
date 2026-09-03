import Link from "next/link";
import { ArrowLeft, MessageSquareText } from "lucide-react";
import { getLlamada, getTranscript } from "@/actions/llamadas";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import {
  DIRECCION_LABEL,
  ESTADO_LLAMADA_LABEL,
  ESTADO_LLAMADA_TONE,
  TIPO_LLAMADA_LABEL,
  TIPO_LLAMADA_TONE,
  labelOf,
  toneOf,
} from "@/components/shared/labels";
import {
  formatDateTime,
  formatDuration,
} from "@/components/shared/format";
import { CostoValue } from "@/components/shared/costo-value";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { TranscriptMensaje } from "@/types/contracts";

function BackLink() {
  return (
    <Link
      href="/llamadas"
      className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" /> Volver a llamadas
    </Link>
  );
}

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

function TranscriptBubble({ msg }: { msg: TranscriptMensaje }) {
  const isUser = msg.role === "user";
  const isAgent = msg.role === "agent";
  const isSystem = msg.role === "system";

  if (isSystem) {
    return (
      <div className="flex justify-center py-1">
        <span className="max-w-md rounded-full bg-muted px-3 py-1 text-center text-xs text-muted-foreground">
          {msg.message}
        </span>
      </div>
    );
  }

  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[78%] rounded-2xl px-3.5 py-2 text-sm",
          isUser
            ? "rounded-br-sm bg-primary text-primary-foreground"
            : "rounded-bl-sm bg-muted text-foreground",
        )}
      >
        <p className="whitespace-pre-wrap break-words">{msg.message}</p>
        <p
          className={cn(
            "mt-1 text-[10px] tabular-nums",
            isUser ? "text-primary-foreground/70" : "text-muted-foreground",
          )}
        >
          {formatDuration(msg.timeInCallSecs)}
        </p>
      </div>
    </div>
  );
}

export default async function LlamadaDetallePage({
  params,
}: {
  params: { id: string };
}) {
  const res = await getLlamada({ id: params.id });

  if (!res.ok) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorState message={res.error.message} />
      </div>
    );
  }

  const llamada = res.data;

  return (
    <div className="space-y-6">
      <BackLink />

      <PageHeader
        title="Detalle de llamada"
        description={formatDateTime(llamada.fecha_inicio)}
      />

      <Card>
        <CardContent className="p-6">
          <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
            <InfoRow
              label="Fecha de inicio"
              value={formatDateTime(llamada.fecha_inicio)}
            />
            <InfoRow label="Fecha de fin" value={formatDateTime(llamada.fecha_fin)} />
            <InfoRow
              label="Dirección"
              value={
                <StatusBadge
                  tone={llamada.direccion === "entrante" ? "info" : "violet"}
                  dot={false}
                >
                  {labelOf(llamada.direccion, DIRECCION_LABEL)}
                </StatusBadge>
              }
            />
            <InfoRow
              label="Tipo"
              value={
                <StatusBadge tone={toneOf(llamada.tipo_llamada, TIPO_LLAMADA_TONE)} dot={false}>
                  {labelOf(llamada.tipo_llamada, TIPO_LLAMADA_LABEL)}
                </StatusBadge>
              }
            />
            <InfoRow
              label="Estado"
              value={
                <StatusBadge tone={toneOf(llamada.estado, ESTADO_LLAMADA_TONE)}>
                  {labelOf(llamada.estado, ESTADO_LLAMADA_LABEL)}
                </StatusBadge>
              }
            />
            <InfoRow label="De (from)" value={llamada.from_number} />
            <InfoRow label="A (to)" value={llamada.to_number} />
            <InfoRow label="Duración" value={formatDuration(llamada.duracion)} />
            <InfoRow
              label="Costo"
              value={<CostoValue value={llamada.costo} />}
            />
            <InfoRow label="Twilio Call SID" value={llamada.twilio_call_sid} />
            <InfoRow
              label="Conversation ID (ElevenLabs)"
              value={llamada.elevenlabs_conversation_id}
            />
          </dl>
        </CardContent>
      </Card>

      {llamada.elevenlabs_conversation_id ? (
        <TranscriptView conversationId={llamada.elevenlabs_conversation_id} />
      ) : (
        <EmptyState
          icon={MessageSquareText}
          title="Sin transcripción disponible"
          description="Esta llamada no tiene un conversation_id de ElevenLabs asociado (el worker no pudo ligar Twilio ↔ ElevenLabs)."
        />
      )}
    </div>
  );
}

async function TranscriptView({ conversationId }: { conversationId: string }) {
  const res = await getTranscript({ conversationId });

  if (!res.ok) {
    return <ErrorState message={res.error.message} />;
  }

  const { status, mensajes } = res.data;

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Estado:</span>
          <StatusBadge tone="info" dot={false}>
            {status || "—"}
          </StatusBadge>
        </div>
        {mensajes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            La conversación no tiene mensajes registrados.
          </p>
        ) : (
          <div className="space-y-3">
            {mensajes.map((m, i) => (
              <TranscriptBubble key={`${i}-${m.timeInCallSecs}`} msg={m} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
