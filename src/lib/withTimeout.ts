/**
 * Timeout para operaciones de red (Twilio / Supabase / fetch).
 *
 * Evita que una petición colgada bloquee el worker indefinidamente: si la
 * operación no resuelve antes de `timeoutMs`, se rechaza con
 * `NetworkTimeoutError` y el worker (que ya atrapa y loguea errores) continúa
 * con la siguiente tarea.
 */

export class NetworkTimeoutError extends Error {
  readonly label: string;
  readonly timeoutMs: number;

  constructor(label: string, timeoutMs: number) {
    super(`Timeout de red (${timeoutMs}ms) excedido en: ${label}`);
    this.name = "NetworkTimeoutError";
    this.label = label;
    this.timeoutMs = timeoutMs;
  }
}

/**
 * Envuelve una operación asíncrona (factory) con un timeout global.
 *
 * `fn` es una factory para no disparar la operación antes de armar el race.
 * Acepta `PromiseLike<T>` (cubre tanto `Promise` nativo como los builders
 * "thenable" de Supabase). Si `fn` lanza síncronamente, el error se propaga.
 *
 * ⚠️ La promesa subyacente NO se cancela al expirar el timeout (no hay
 * cancelación real de `fetch`); simplemente el caller deja de esperarla.
 */
export async function withNetworkTimeout<T>(
  fn: () => PromiseLike<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      Promise.resolve(fn()),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new NetworkTimeoutError(label, timeoutMs)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
