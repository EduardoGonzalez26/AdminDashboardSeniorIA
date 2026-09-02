import twilio from "twilio";
import { getServerEnv } from "@/lib/env";
import { ExternalServiceError, RateLimitError } from "@/lib/errors";
import { withNetworkTimeout } from "@/lib/withTimeout";

/**
 * Cliente Twilio REST (solo servidor / worker).
 * Se usa para:
 *   - Sync de llamadas (`Calls.json`) en el worker.
 *   - Sync de mensajes WhatsApp (`Messages.json`).
 *   - Lectura en vivo del hilo WhatsApp desde el módulo de mensajes.
 */
type TwilioClient = ReturnType<typeof twilio>;

/**
 * Tipos de las opciones de `page()` del SDK, derivados del propio cliente para
 * no depender de rutas internas del paquete.
 */
type CallsPageOptions = Parameters<TwilioClient["calls"]["page"]>[0];
type MessagesPageOptions = Parameters<TwilioClient["messages"]["page"]>[0];

const DEFAULT_PAGE_SIZE = 100;
const DEFAULT_MAX_PAGES = 1000; // tope de seguridad por llamada
const TWILIO_TIMEOUT_MS = 30_000;

let cachedClient: TwilioClient | null = null;

export function getTwilioClient(): TwilioClient {
  if (cachedClient) return cachedClient;
  const env = getServerEnv();
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN) {
    throw new ExternalServiceError(
      "Twilio no está configurado (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN)",
    );
  }
  cachedClient = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);
  return cachedClient;
}

function isRateLimited(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  const code = (err as { code?: number } | null)?.code;
  return status === 429 || code === 20429;
}

/**
 * Reintento con backoff exponencial ante HTTP 429 de Twilio.
 * `maxRetries` por defecto 5 => 1s, 2s, 4s, 8s, 16s (máx 30s por espera).
 */
export async function withTwilioBackoff<T>(
  fn: () => Promise<T>,
  maxRetries = 5,
): Promise<T> {
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (!isRateLimited(err) || attempt >= maxRetries) {
        throw err;
      }
      attempt += 1;
      const delay = Math.min(30_000, 1000 * 2 ** attempt);
      console.warn(
        `[twilio] 429 recibido; reintento ${attempt}/${maxRetries} en ${delay}ms`,
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

/** Registro de llamada normalizado desde Twilio. */
export interface TwilioCallRecord {
  sid: string;
  from: string;
  to: string;
  direction: "entrante" | "saliente";
  status: string;
  durationSecs: number | null;
  price: number | null;
  startTime: string | null;
  endTime: string | null;
}

export interface TwilioMessageRecord {
  sid: string;
  from: string;
  to: string;
  direction: "entrante" | "saliente";
  body: string;
  status: string;
  dateSent: string | null;
  numMedia: number;
}

function toIso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

export interface TwilioPage<T> {
  items: T[];
  /**
   * Siempre `null`: la paginación se resuelve internamente con `nextPage()` y
   * todas las páginas se agregan en `items`. Se conserva por compatibilidad de
   * firma con los consumidores.
   */
  nextPageToken: string | null;
  /** `true` si se alcanzó el tope de páginas (puede quedar más data sin leer). */
  truncated: boolean;
}

/**
 * Twilio acepta strings ISO 8601 en los filtros de fecha (`StartTime>`,
 * `DateSent>`). El tipado del SDK los declara como `Date`, pero
 * `serialize.iso8601DateTime()` reenvía un string sin modificarlo; hacemos el
 * cast para usar la clave que el SDK realmente espera.
 */
function asTwilioDate(iso: string): Date {
  return iso as unknown as Date;
}

function mapCall(c: {
  sid: string;
  from: string;
  to: string;
  direction: string;
  status: string;
  duration: string | null;
  price: string | null;
  startTime: Date | null;
  endTime: Date | null;
}): TwilioCallRecord {
  const direction: TwilioCallRecord["direction"] =
    c.direction === "inbound" ? "entrante" : "saliente";
  return {
    sid: c.sid,
    from: c.from,
    to: c.to,
    direction,
    status: c.status,
    durationSecs: c.duration ? Number(c.duration) : null,
    price: c.price != null ? Number(c.price) : null,
    startTime: toIso(c.startTime),
    endTime: toIso(c.endTime),
  };
}

function mapMessage(m: {
  sid: string;
  from: string;
  to: string;
  direction: string;
  body: string;
  status: string;
  dateSent: Date | null;
  numMedia: string | number;
}): TwilioMessageRecord {
  const direction: TwilioMessageRecord["direction"] =
    m.direction === "inbound" ? "entrante" : "saliente";
  return {
    sid: m.sid,
    from: m.from,
    to: m.to,
    direction,
    body: m.body ?? "",
    status: m.status,
    dateSent: toIso(m.dateSent),
    numMedia: Number(m.numMedia ?? 0),
  };
}

export interface ListTwilioCallsParams {
  /** Cursor incremental: solo llamadas con StartTime > startTime. */
  startTime?: string;
  pageSize?: number;
  /**
   * @deprecated Se conserva por compatibilidad de firma; la paginación es
   * ahora interna (vía `nextPage()` del SDK). Se ignora.
   */
  pageToken?: string;
  /** Tope de seguridad de páginas. */
  maxPages?: number;
}

/**
 * GET /2010-04-01/Accounts/{SID}/Calls.json con paginación NATIVA del SDK
 * (`nextPage()`) + backoff ante 429 + timeout por petición.
 *
 * Itera página por página hasta que no haya más (`nextPageUrl` nulo) o hasta
 * alcanzar `maxPages`, agregando todos los registros en `items`.
 */
export async function listTwilioCalls(
  params: ListTwilioCallsParams,
): Promise<TwilioPage<TwilioCallRecord>> {
  const client = getTwilioClient();
  const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE;
  const maxPages = params.maxPages ?? DEFAULT_MAX_PAGES;

  // Claves en camelCase tal como las espera el SDK: `startTimeAfter` -> `StartTime>`.
  const query: CallsPageOptions = {
    ...(params.startTime ? { startTimeAfter: asTwilioDate(params.startTime) } : {}),
    pageSize,
  };

  let page = await withTwilioBackoff(() =>
    withNetworkTimeout(
      () => client.calls.page(query),
      TWILIO_TIMEOUT_MS,
      "Twilio Calls.list (página 1)",
    ),
  );

  const items: TwilioCallRecord[] = [...page.instances.map(mapCall)];
  let pages = 1;

  while (page.nextPageUrl && pages < maxPages) {
    const nextPromise = page.nextPage();
    if (!nextPromise) break; // defensivo: nextPage() es undefined sin nextPageUrl
    // nextPage() se tipa como la base `Page<...>`, pero en runtime reconstruye
    // la subclase (`new this.constructor(...)`), así que el cast es seguro.
    page = (await withTwilioBackoff(() =>
      withNetworkTimeout(
        () => nextPromise,
        TWILIO_TIMEOUT_MS,
        `Twilio Calls.list (página ${pages + 1})`,
      ),
    )) as typeof page;
    items.push(...page.instances.map(mapCall));
    pages += 1;
  }

  return { items, nextPageToken: null, truncated: Boolean(page.nextPageUrl) };
}

export interface ListTwilioMessagesParams {
  /** Mensajes con DateSent > dateSent (cursor incremental). */
  dateSent?: string;
  /** Filtrar por un número E.164 (from o to). */
  from?: string;
  to?: string;
  pageSize?: number;
  /**
   * @deprecated Se conserva por compatibilidad de firma; la paginación es
   * ahora interna (vía `nextPage()` del SDK). Se ignora.
   */
  pageToken?: string;
  /** Tope de seguridad de páginas. */
  maxPages?: number;
}

/**
 * GET /2010-04-01/Accounts/{SID}/Messages.json con paginación NATIVA del SDK
 * (`nextPage()`) + backoff ante 429 + timeout por petición.
 */
export async function listTwilioMessages(
  params: ListTwilioMessagesParams,
): Promise<TwilioPage<TwilioMessageRecord>> {
  const client = getTwilioClient();
  const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE;
  const maxPages = params.maxPages ?? DEFAULT_MAX_PAGES;

  // Claves en camelCase: `dateSentAfter` -> `DateSent>`.
  const query: MessagesPageOptions = {
    ...(params.dateSent ? { dateSentAfter: asTwilioDate(params.dateSent) } : {}),
    ...(params.from ? { from: params.from } : {}),
    ...(params.to ? { to: params.to } : {}),
    pageSize,
  };

  let page = await withTwilioBackoff(() =>
    withNetworkTimeout(
      () => client.messages.page(query),
      TWILIO_TIMEOUT_MS,
      "Twilio Messages.list (página 1)",
    ),
  );

  const items: TwilioMessageRecord[] = [...page.instances.map(mapMessage)];
  let pages = 1;

  while (page.nextPageUrl && pages < maxPages) {
    const nextPromise = page.nextPage();
    if (!nextPromise) break; // defensivo
    // nextPage() se tipa como la base `Page<...>`, pero en runtime reconstruye
    // la subclase (`new this.constructor(...)`), así que el cast es seguro.
    page = (await withTwilioBackoff(() =>
      withNetworkTimeout(
        () => nextPromise,
        TWILIO_TIMEOUT_MS,
        `Twilio Messages.list (página ${pages + 1})`,
      ),
    )) as typeof page;
    items.push(...page.instances.map(mapMessage));
    pages += 1;
  }

  return { items, nextPageToken: null, truncated: Boolean(page.nextPageUrl) };
}

export { RateLimitError };
