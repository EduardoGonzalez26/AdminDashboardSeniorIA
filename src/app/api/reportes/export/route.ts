/**
 * Módulo 13 — Reportes · Exportación descargable (CSV / PDF).
 * -----------------------------------------------------------------------------
 * `GET /api/reportes/export?periodo=…&desde=…&hasta=…&formato=csv|pdf`
 *
 * - Requiere sesión de admin (`requireAdmin`; el middleware además gatea la
 *   navegación, pero la seguridad real vive aquí).
 * - Valida la query con `reporteExportQuerySchema` (zod, `.strict()`).
 * - Genera el archivo con `buildReporteCsv` o `buildReportePdf`.
 * - Registra la exportación en `auditoria_admin` (best-effort: si falla la
 *   auditoría, la descarga continúa).
 *
 * ⚠️ Dependencia de BD (migración 0010, entregada por el agente BD): añade
 * 'exportar' al CHECK de `auditoria_admin.accion` y 'reporte' al de `entidad`.
 * Si 0010 aún no está aplicada en el proyecto Supabase, el INSERT de auditoría
 * fallará (se registra en consola) pero la descarga funciona igual.
 *
 * Runtime Node (se usan `Buffer` y `pdf-lib`); sin caché (datos vivos).
 */
import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { getClientIp, registrarAuditoria } from "@/lib/audit";
import { buildReporte } from "@/lib/reportes/build";
import { buildReporteCsv } from "@/lib/reportes/csv";
import { buildReportePdf } from "@/lib/reportes/pdf";
import { mxTodayYmd } from "@/lib/reportes/rango";
import { requireReadAccess } from "@/lib/supabase/auth";
import { parseInput, reporteExportQuerySchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    // Query params → objeto plano (solo strings; zod valida y rechaza extras).
    const url = new URL(request.url);
    const query: Record<string, string> = {};
    url.searchParams.forEach((valor, clave) => {
      query[clave] = valor;
    });
    const input = parseInput(reporteExportQuerySchema, query);

    const admin = await requireReadAccess();
    // `generadoPor` queda en los metadatos del archivo; el contract lo pide.
    const data = await buildReporte(input, admin.email ?? "usuario");

    // Auditoría best-effort: no bloquea la descarga si falla (ver 0010 arriba).
    try {
      await registrarAuditoria({
        adminId: admin.id,
        accion: "exportar",
        entidad: "reporte",
        despues: {
          periodo: input.periodo,
          desde: input.desde ?? null,
          hasta: input.hasta ?? null,
          formato: input.formato,
          llamadasEnDetalle: data.llamadas.length,
          detalleTruncado: data.detalleTruncado,
        },
        ip: await getClientIp(),
      });
    } catch (err) {
      console.error("[reportes.export] no se pudo auditar la exportación:", err);
    }

    // Nombre controlado (fecha MX + periodo + formato; sin input crudo).
    const nombreArchivo = `reporte-senior-ia_${mxTodayYmd()}_${input.periodo}.${input.formato}`;
    const headersBase: Record<string, string> = {
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    };

    if (input.formato === "pdf") {
      const bytes = await buildReportePdf(data);
      return new Response(Buffer.from(bytes), {
        status: 200,
        headers: {
          ...headersBase,
          "Content-Type": "application/pdf",
          "Content-Length": String(bytes.byteLength),
        },
      });
    }

    const csv = buildReporteCsv(data);
    return new Response(csv, {
      status: 200,
      headers: {
        ...headersBase,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Length": String(Buffer.byteLength(csv, "utf8")),
      },
    });
  } catch (err) {
    if (err instanceof AppError) {
      // Solo exponemos los errores "de entrada/sesión" (mensajes ya genéricos);
      // el resto se registra en servidor y responde 500 genérico.
      if (
        err.code === "UNAUTHENTICATED" ||
        err.code === "FORBIDDEN" ||
        err.code === "VALIDATION"
      ) {
        return NextResponse.json(
          { error: { code: err.code, message: err.message } },
          { status: err.status },
        );
      }
      console.error("[reportes.export] AppError no expuesto al cliente:", err);
      return NextResponse.json(
        { error: { code: "INTERNAL", message: "Error interno del servidor" } },
        { status: 500 },
      );
    }
    console.error("[reportes.export] error inesperado:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Error interno del servidor" } },
      { status: 500 },
    );
  }
}
