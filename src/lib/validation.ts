import { z } from "zod";
import { ValidationError } from "@/lib/errors";

/**
 * Esquemas de validación `zod` para TODA acción de escritura.
 * Se aplican SIEMPRE antes de tocar la BD (anti-entrada-inválida + anti-IDOR).
 */

export const uuidSchema = z.string().uuid("Identificador UUID inválido");
export const telefonoSchema = z
  .string()
  .min(7, "Teléfono demasiado corto")
  .max(20, "Teléfono demasiado largo");
const textoOpcional = (max: number) =>
  z.string().max(max).nullable().optional();
const isoTimestamp = z.string().datetime({ offset: true }).or(
  z.string().regex(/^\d{4}-\d{2}-\d{2}(T.*)?$/, "Fecha inválida"),
);

/** Convierte errores de zod en `ValidationError` con mensaje legible. */
export function parseInput<S extends z.ZodTypeAny>(
  schema: S,
  input: unknown,
): z.infer<S> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`)
      .join("; ");
    throw new ValidationError(`Entrada inválida: ${details}`);
  }
  return parsed.data;
}

/* ----------------------------- Auth ---------------------------------- */

export const loginSchema = z
  .object({
    email: z.string().email("Email inválido"),
    password: z.string().min(8, "Contraseña demasiado corta"),
  })
  .strict();

export const verifyMfaOtpSchema = z
  .object({
    factorId: z.string().min(1),
    code: z.string().regex(/^\d{6}$/, "El código OTP debe tener 6 dígitos"),
  })
  .strict();

export const logoutSchema = z
  .object({
    scope: z.enum(["local", "global"]).optional(),
  })
  .strict();

/* --------------------------- Usuarios --------------------------------- */

export const updateUsuarioSchema = z
  .object({
    id: uuidSchema,
    nombre: z.string().min(1).max(120).optional(),
    apodo: textoOpcional(80),
    telefono_whatsapp: telefonoSchema.optional(),
    edad: z.number().int().min(0).max(130).nullable().optional(),
    ciudad: textoOpcional(120),
    condicion_medica: textoOpcional(500),
    arquetipo: z.enum(["lia", "leo"]).nullable().optional(),
    genero_voz: z.enum(["hombre", "mujer"]).nullable().optional(),
    nombre_asistente: textoOpcional(80),
    activo: z.boolean().optional(),
    contratante_id: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 1, {
    message: "Debe incluir al menos un campo a actualizar",
  });

export const desactivarUsuarioSchema = z
  .object({
    id: uuidSchema,
    razon: z.string().max(500).optional(),
  })
  .strict();

/**
 * Borrado definitivo: la confirmación es el nombre exacto del usuario y el
 * motivo queda en auditoría. La RPC revalida ambos (autoridad final).
 */
export const eliminarUsuarioSchema = z
  .object({
    id: uuidSchema,
    confirmacion: z
      .string()
      .trim()
      .min(1, "La confirmación no puede estar vacía")
      .max(160, "La confirmación es demasiado larga"),
    motivo: z
      .string()
      .trim()
      .min(5, "El motivo debe tener al menos 5 caracteres")
      .max(500, "El motivo no puede exceder 500 caracteres"),
  })
  .strict();

/* --------------------------- Feedback --------------------------------- */

export const resolverFeedbackSchema = z
  .object({
    id: uuidSchema,
    resolucion: z.string().max(1000).optional(),
  })
  .strict();

/* ---------------------------- Alertas --------------------------------- */

export const resolverAlertaSchema = z
  .object({
    id: uuidSchema,
    resolucion: z.string().max(1000).optional(),
  })
  .strict();

/* -------------------------- Cuidadores -------------------------------- */

const cuidadorBase = {
  nombre: z.string().min(1).max(120),
  telefono_whatsapp: telefonoSchema,
  relacion: textoOpcional(80),
  nivel_escalacion: z.enum(["primario", "secundario"]).nullable(),
  recibe_alertas_riesgo: z.boolean(),
  recibe_resumen_diario: z.boolean(),
  usuario_id: uuidSchema.nullable(),
  prioridad: z.number().int().min(0).max(100).nullable(),
};

export const createCuidadorSchema = z
  .object({
    nombre: cuidadorBase.nombre,
    telefono_whatsapp: cuidadorBase.telefono_whatsapp,
    relacion: cuidadorBase.relacion.optional(),
    nivel_escalacion: cuidadorBase.nivel_escalacion.optional(),
    recibe_alertas_riesgo: cuidadorBase.recibe_alertas_riesgo.optional(),
    recibe_resumen_diario: cuidadorBase.recibe_resumen_diario.optional(),
    usuario_id: cuidadorBase.usuario_id.optional(),
    prioridad: cuidadorBase.prioridad.optional(),
  })
  .strict();

export const updateCuidadorSchema = z
  .object({
    id: uuidSchema,
    nombre: cuidadorBase.nombre.optional(),
    telefono_whatsapp: cuidadorBase.telefono_whatsapp.optional(),
    relacion: cuidadorBase.relacion.optional(),
    nivel_escalacion: cuidadorBase.nivel_escalacion.optional(),
    recibe_alertas_riesgo: cuidadorBase.recibe_alertas_riesgo.optional(),
    recibe_resumen_diario: cuidadorBase.recibe_resumen_diario.optional(),
    usuario_id: cuidadorBase.usuario_id.optional(),
    prioridad: cuidadorBase.prioridad.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 1, {
    message: "Debe incluir al menos un campo a actualizar",
  });

/* -------------------------- Contratantes ------------------------------ */

const contratanteBase = {
  nombre_completo: z.string().min(1).max(160),
  telefono: textoOpcional(20),
  email: z.string().email("Email inválido").nullable().optional(),
  relacion_con_adulto: textoOpcional(80),
  plan_contratado: z.enum(["basico", "completo", "familia_plus"]).nullable(),
  estado_membresia: z
    .enum(["prueba", "activo", "vencido", "cancelado"])
    .nullable(),
  fecha_inicio_prueba: isoTimestamp.nullable(),
  fecha_inicio_pago: isoTimestamp.nullable(),
  fecha_renovacion: isoTimestamp.nullable(),
  stripe_id: textoOpcional(120),
};

export const createContratanteSchema = z
  .object({
    nombre_completo: contratanteBase.nombre_completo,
    telefono: contratanteBase.telefono.optional(),
    email: contratanteBase.email.optional(),
    relacion_con_adulto: contratanteBase.relacion_con_adulto.optional(),
    plan_contratado: contratanteBase.plan_contratado.optional(),
    estado_membresia: contratanteBase.estado_membresia.optional(),
    fecha_inicio_prueba: contratanteBase.fecha_inicio_prueba.optional(),
    fecha_inicio_pago: contratanteBase.fecha_inicio_pago.optional(),
    fecha_renovacion: contratanteBase.fecha_renovacion.optional(),
    stripe_id: contratanteBase.stripe_id.optional(),
  })
  .strict();

export const updateContratanteSchema = z
  .object({
    id: uuidSchema,
    nombre_completo: contratanteBase.nombre_completo.optional(),
    telefono: contratanteBase.telefono.optional(),
    email: contratanteBase.email.optional(),
    relacion_con_adulto: contratanteBase.relacion_con_adulto.optional(),
    plan_contratado: contratanteBase.plan_contratado.optional(),
    estado_membresia: contratanteBase.estado_membresia.optional(),
    fecha_inicio_prueba: contratanteBase.fecha_inicio_prueba.optional(),
    fecha_inicio_pago: contratanteBase.fecha_inicio_pago.optional(),
    fecha_renovacion: contratanteBase.fecha_renovacion.optional(),
    stripe_id: contratanteBase.stripe_id.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 1, {
    message: "Debe incluir al menos un campo a actualizar",
  });

/* ----------------------------- Seguridad ------------------------------ */

export const createAdminSchema = z
  .object({
    email: z.string().email("Email inválido"),
    password: z
      .string()
      .min(12, "La contraseña debe tener al menos 12 caracteres"),
    nombre: z.string().max(120).optional(),
  })
  .strict();

export const enableDisableAdminSchema = z
  .object({ id: uuidSchema })
  .strict();

export const verifyMfaEnrollmentSchema = z
  .object({
    factorId: z.string().min(1),
    code: z.string().regex(/^\d{6}$/, "El código OTP debe tener 6 dígitos"),
    name: z.string().max(80).optional(),
  })
  .strict();

export const unEnrollMfaSchema = z
  .object({ factorId: z.string().min(1) })
  .strict();

/* ---------------------------- Reportes -------------------------------- */

/** Fecha de calendario `YYYY-MM-DD` (la validez real la verifica rango.ts). */
export const ymdSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (formato YYYY-MM-DD)");

const reporteBase = {
  periodo: z
    .enum(["dia", "semana", "mes", "personalizado"], {
      errorMap: () => ({
        message: "Periodo inválido (dia, semana, mes o personalizado)",
      }),
    })
    .default("dia"),
  desde: ymdSchema.optional(),
  hasta: ymdSchema.optional(),
};

/**
 * El periodo `personalizado` exige ambas fechas. El resto de reglas (fecha real
 * de calendario, orden y tope de 366 días) se validan en
 * `src/lib/reportes/rango.ts` con `ValidationError` en español.
 */
const personalizadoCompleto = (v: {
  periodo: "dia" | "semana" | "mes" | "personalizado";
  desde?: string;
  hasta?: string;
}) => v.periodo !== "personalizado" || (v.desde != null && v.hasta != null);

export const getReporteSchema = z
  .object(reporteBase)
  .strict()
  .refine(personalizadoCompleto, {
    message: "Para el periodo 'personalizado' se requieren 'desde' y 'hasta'",
  });

export const reporteExportQuerySchema = z
  .object({
    ...reporteBase,
    formato: z.enum(["csv", "pdf"], {
      errorMap: () => ({ message: "Formato inválido (se espera csv o pdf)" }),
    }),
  })
  .strict()
  .refine(personalizadoCompleto, {
    message: "Para el periodo 'personalizado' se requieren 'desde' y 'hasta'",
  });
