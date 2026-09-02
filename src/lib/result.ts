import type { ActionResult } from "@/types/contracts";
import { AppError } from "@/lib/errors";

/**
 * Envuelve el cuerpo de una Server Action capturando errores tipados y
 * convirtiéndolos en un `ActionResult` serializable (nunca se lanza al cliente).
 *
 * Uso en cada acción:
 *   return safeAction(async () => { ... return data; });
 */
export async function safeAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    if (err instanceof AppError) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
    // Nunca filtramos detalles internos al cliente; se registran en el servidor.
    console.error("[safeAction] error inesperado:", err);
    return {
      ok: false,
      error: { code: "INTERNAL", message: "Error interno del servidor" },
    };
  }
}
