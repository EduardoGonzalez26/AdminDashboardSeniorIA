/**
 * Hash de teléfonos para la lista de supresión (`public.telefonos_suprimidos`)
 * y enmascarado para logs — SOLO SERVIDOR / WORKER.
 *
 * ⚠️ NO importar desde componentes cliente: usa `node:crypto` y lee
 *    `ANONYMIZATION_PEPPER` (secreto de servidor).
 *
 * Contrato (migración 0011):
 *   telefono_hash = lower(hex(HMAC-SHA256(
 *     key = ANONYMIZATION_PEPPER,
 *     msg = normalizar_telefono_e164(telefono)
 *   )))
 *
 * - La normalización reutiliza el espejo JS de la función SQL 0006
 *   (`normalizarTelefonoE164`); ambos deben mantenerse sincronizados.
 * - El pepper debe ser el MISMO en el servicio web y en el worker. Si se rota,
 *   hay que rehashear toda la tabla de supresión o los hashes dejarán de
 *   coincidir y C1 quedará desactivado de facto.
 * - No se registra el teléfono en claro en ningún log: usa `maskTelefono`.
 */
import { createHmac } from "node:crypto";
import { getServerEnv } from "@/lib/env";
import { normalizarTelefonoE164 } from "@/lib/phone";

const MIN_PEPPER_LENGTH = 32;
const HASH_HEX_RE = /^[0-9a-f]{64}$/;

function getPepper(): string {
  const pepper = getServerEnv().ANONYMIZATION_PEPPER;
  if (!pepper || pepper.length < MIN_PEPPER_LENGTH) {
    throw new Error(
      `ANONYMIZATION_PEPPER no está configurada o es inválida: se requieren al menos ${MIN_PEPPER_LENGTH} caracteres`,
    );
  }
  return pepper;
}

/**
 * Indica si la supresión por hash está configurada (pepper presente y válido).
 *
 * El worker la usa para degradar a `suppressionEnabled=false` sin tumbar el
 * sync cuando falta el secreto. `hashTelefonoE164` sigue fallando cerrado si se
 * invoca sin configuración válida.
 */
export function isAnonymizationConfigured(): boolean {
  try {
    const pepper = getServerEnv().ANONYMIZATION_PEPPER;
    return Boolean(pepper && pepper.length >= MIN_PEPPER_LENGTH);
  } catch {
    // Entorno inválido: la supresión se desactiva; el error real de entorno se
    // reportará al crear el cliente de Supabase o al usar el helper.
    return false;
  }
}

/**
 * HMAC-SHA256 (hex minúscula, 64 caracteres) del teléfono normalizado E.164.
 *
 * - Si el teléfono no normaliza (no es mexicano o es inválido), devuelve `null`
 *   sin exigir pepper: la RPC 0011 no inserta supresión en ese caso.
 * - Si normaliza y falta/ es inválido `ANONYMIZATION_PEPPER`, lanza un Error
 *   claro (la acción de borrado lo traduce a un `AppError` INTERNAL).
 */
export function hashTelefonoE164(
  telefono: string | null | undefined,
): string | null {
  const normalizado = normalizarTelefonoE164(telefono);
  if (!normalizado) return null;

  const hash = createHmac("sha256", getPepper())
    .update(normalizado, "utf8")
    .digest("hex");

  // Defensa: node:crypto siempre produce 64 hex; se valida para no enviar a la
  // RPC un valor que su CHECK rechazaría.
  if (!HASH_HEX_RE.test(hash)) {
    throw new Error("No se pudo calcular un HMAC-SHA256 válido del teléfono");
  }
  return hash;
}

/**
 * Enmascara un teléfono para logs/telemetría: conserva como máximo los últimos
 * 4 dígitos (`***1234`). Nunca devuelve el número completo.
 */
export function maskTelefono(telefono: string | null | undefined): string {
  if (!telefono) return "—";
  const digits = telefono.replace(/[^0-9]/g, "");
  if (digits.length < 4) return "***";
  return `***${digits.slice(-4)}`;
}
