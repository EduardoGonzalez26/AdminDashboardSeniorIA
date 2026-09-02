/**
 * Normalización de teléfonos MEXICANOS a E.164 (+52XXXXXXXXXX).
 *
 * ⚠️ Espejo en JavaScript de la función SQL
 *    `public.normalizar_telefono_e164(text)` (migración 0006).
 *    Ambas DEBEN mantenerse sincronizadas. La SQL es la fuente de verdad en la
 *    BD; este espejo se usa en el worker para evitar N round-trips RPC.
 *
 * Reglas (idénticas a la SQL):
 *   1. Se elimina todo carácter no numérico (incluido '+').
 *   2. `521` + 10 dígitos (indicador móvil legado) -> se elimina el `1`.
 *   3. `52`  + 10 dígitos -> '+52' + últimos 10.
 *   4. 10 dígitos (nacional) -> '+52' + dígitos.
 *   5. Cualquier otra cosa -> NULL (falla "fuerte", nunca adivina).
 */
export function normalizarTelefonoE164(
  telefono: string | null | undefined,
): string | null {
  if (!telefono) return null;
  const d = telefono.replace(/[^0-9]/g, "");
  if (/^521[0-9]{10}$/.test(d)) return "+52" + d.slice(-10);
  if (/^52[0-9]{10}$/.test(d)) return "+52" + d.slice(-10);
  if (/^[0-9]{10}$/.test(d)) return "+52" + d;
  return null;
}
