import { getServerEnv } from "@/lib/env";
import { ExternalServiceError } from "@/lib/errors";
import type { Transcript, TranscriptMensaje } from "@/types/contracts";

/**
 * Cliente de la API REST de ElevenLabs (solo servidor / worker).
 * Se usa para:
 *   - Transcripciones de conversaciones (Conversational AI).
 *   - Estado de créditos/caracteres (subscription).
 */
const BASE = "https://api.elevenlabs.io";

function apiKey(): string {
  const env = getServerEnv();
  if (!env.ELEVENLABS_API_KEY) {
    throw new ExternalServiceError(
      "ElevenLabs no está configurado (ELEVENLABS_API_KEY)",
    );
  }
  return env.ELEVENLABS_API_KEY;
}

async function elFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      "xi-api-key": apiKey(),
      Accept: "application/json",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ExternalServiceError(
      `ElevenLabs ${res.status}: ${body.slice(0, 300)}`,
    );
  }
  return (await res.json()) as T;
}

interface ElevenLabsConversation {
  conversation_id: string;
  status?: string;
  transcript?: Array<{
    role?: string;
    message?: string;
    time_in_call_secs?: number;
  }>;
  metadata?: Record<string, unknown>;
}

/**
 * Transcripción de una conversación del agente Conversational AI.
 * GET /v1/convai/conversations/{conversation_id}
 */
export async function getConversationTranscript(
  conversationId: string,
): Promise<Transcript> {
  const conv = await elFetch<ElevenLabsConversation>(
    `/v1/convai/conversations/${encodeURIComponent(conversationId)}`,
  );

  const mensajes: TranscriptMensaje[] = (conv.transcript ?? [])
    .filter((t) => typeof t.message === "string" && t.message.length > 0)
    .map((t) => ({
      role:
        t.role === "agent" || t.role === "user" || t.role === "system"
          ? t.role
          : "system",
      message: t.message as string,
      timeInCallSecs: typeof t.time_in_call_secs === "number" ? t.time_in_call_secs : 0,
    }));

  return {
    conversationId: conv.conversation_id,
    status: conv.status ?? "unknown",
    mensajes,
    metadata: conv.metadata ?? null,
  };
}

export interface ElevenLabsSubscription {
  character_count: number | null;
  character_limit: number | null;
}

/**
 * Uso de caracteres/créditos del plan.
 * GET /v1/user/subscription -> { character_count, character_limit, ... }
 */
export async function getSubscriptionUsage(): Promise<ElevenLabsSubscription> {
  const sub = await elFetch<{
    character_count?: number;
    character_limit?: number;
  }>("/v1/user/subscription");
  return {
    character_count: sub.character_count ?? null,
    character_limit: sub.character_limit ?? null,
  };
}
