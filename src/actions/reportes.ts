"use server";

/**
 * Módulo 13 — Reportes (preview).
 * Server Action consumido por el Server Component de la página de reportes:
 * valida la entrada, exige admin y delega la agregación a `buildReporte`.
 *
 * La exportación CSV/PDF NO pasa por este action (es un Route Handler de
 * descarga: `GET /api/reportes/export?...`, ver `src/app/api/reportes/export`).
 */
import { safeAction } from "@/lib/result";
import { requireReadAccess } from "@/lib/supabase/auth";
import { buildReporte } from "@/lib/reportes/build";
import { getReporteSchema, parseInput } from "@/lib/validation";
import type { ActionResult, GetReporteInput, ReporteData } from "@/types/contracts";

export async function getReporte(
  input: GetReporteInput,
): Promise<ActionResult<ReporteData>> {
  return safeAction(async () => {
    const user = await requireReadAccess();
    const parsed = parseInput(getReporteSchema, input ?? {});
    return buildReporte(parsed, user.email ?? "usuario");
  });
}
