import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Helper canónico de shadcn/ui: combina clases de Tailwind resolviendo
 * conflictos de forma determinista (tailwind-merge sobre clsx).
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
