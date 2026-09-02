import type { Paginated, PaginationInput } from "@/types/contracts";

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 200;

export interface NormalizedPagination {
  page: number;
  pageSize: number;
  /** Índice inicial (inclusive) para `.range()`. */
  from: number;
  /** Índice final (inclusive) para `.range()`. */
  to: number;
}

/** Normaliza y acota los parámetros de paginación (evita abusos). */
export function normalizePagination(p?: PaginationInput): NormalizedPagination {
  const page = Math.max(1, Math.floor(p?.page ?? 1));
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Math.floor(p?.pageSize ?? DEFAULT_PAGE_SIZE)),
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  return { page, pageSize, from, to };
}

export function paginated<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
): Paginated<T> {
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
