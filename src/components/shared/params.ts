/**
 * Parsing de `searchParams` (App Router) para las páginas de listado.
 * Funciones puras, usables tanto en Server Components como en el cliente.
 */

export type SearchParams = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export function pageParam(params: SearchParams): number {
  const raw = first(params.page);
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
}

export function strParam(
  params: SearchParams,
  key: string,
): string | undefined {
  const raw = first(params[key]);
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function boolParam(
  params: SearchParams,
  key: string,
): boolean | undefined {
  const raw = strParam(params, key);
  if (raw === "true") return true;
  if (raw === "false") return false;
  return undefined;
}

/** Valor de enumerado con validación contra un conjunto permitido. */
export function enumParam<T extends string>(
  params: SearchParams,
  key: string,
  allowed: readonly T[],
): T | undefined {
  const raw = strParam(params, key);
  if (!raw) return undefined;
  return (allowed as readonly string[]).includes(raw) ? (raw as T) : undefined;
}
