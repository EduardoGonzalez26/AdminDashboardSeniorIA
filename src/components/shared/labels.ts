/**
 * Etiquetas en español y tonos semánticos para los enums del contrato.
 * Fuente única de "cómo se ve" cada valor de texto de la BD en la UI.
 */

export type Tone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "destructive"
  | "violet";

type LabelMap<T extends string> = Record<T, string>;

/* ----------------------------- Usuarios ------------------------------ */

export const ARQUETIPO_LABEL: LabelMap<"lia" | "leo"> = {
  lia: "Lía",
  leo: "Leo",
};

export const GENERO_VOZ_LABEL: LabelMap<"hombre" | "mujer"> = {
  hombre: "Hombre",
  mujer: "Mujer",
};

/* ---------------------------- Contratantes --------------------------- */

export const ESTADO_MEMBRESIA_LABEL: LabelMap<
  "prueba" | "activo" | "vencido" | "cancelado"
> = {
  prueba: "Prueba",
  activo: "Activo",
  vencido: "Vencido",
  cancelado: "Cancelado",
};

export const ESTADO_MEMBRESIA_TONE: Record<
  "prueba" | "activo" | "vencido" | "cancelado",
  Tone
> = {
  prueba: "info",
  activo: "success",
  vencido: "warning",
  cancelado: "destructive",
};

export const PLAN_LABEL: LabelMap<"basico" | "completo" | "familia_plus"> = {
  basico: "Básico",
  completo: "Completo",
  familia_plus: "Familia Plus",
};

/* ------------------------------ Llamadas ----------------------------- */

export const DIRECCION_LABEL: LabelMap<"entrante" | "saliente"> = {
  entrante: "Entrante",
  saliente: "Saliente",
};

export const TIPO_LLAMADA_LABEL: LabelMap<
  "normal" | "recordatorio" | "emergencia"
> = {
  normal: "Normal",
  recordatorio: "Recordatorio",
  emergencia: "Emergencia",
};

export const TIPO_LLAMADA_TONE: Record<
  "normal" | "recordatorio" | "emergencia",
  Tone
> = {
  normal: "neutral",
  recordatorio: "info",
  emergencia: "destructive",
};

export const ESTADO_LLAMADA_LABEL: LabelMap<
  | "queued"
  | "ringing"
  | "in-progress"
  | "completed"
  | "busy"
  | "failed"
  | "no-answer"
  | "canceled"
> = {
  queued: "En cola",
  ringing: "Llamando",
  "in-progress": "En curso",
  completed: "Completada",
  busy: "Ocupado",
  failed: "Fallida",
  "no-answer": "Sin respuesta",
  canceled: "Cancelada",
};

export const ESTADO_LLAMADA_TONE: Record<
  | "queued"
  | "ringing"
  | "in-progress"
  | "completed"
  | "busy"
  | "failed"
  | "no-answer"
  | "canceled",
  Tone
> = {
  queued: "neutral",
  ringing: "info",
  "in-progress": "info",
  completed: "success",
  busy: "warning",
  failed: "destructive",
  "no-answer": "warning",
  canceled: "neutral",
};

/* ------------------------------ Feedback ----------------------------- */

export const FEEDBACK_TIPO_LABEL: LabelMap<
  "queja" | "sugerencia" | "elogio" | "fallo_tecnico"
> = {
  queja: "Queja",
  sugerencia: "Sugerencia",
  elogio: "Elogio",
  fallo_tecnico: "Fallo técnico",
};

export const FEEDBACK_TIPO_TONE: Record<
  "queja" | "sugerencia" | "elogio" | "fallo_tecnico",
  Tone
> = {
  queja: "destructive",
  sugerencia: "info",
  elogio: "success",
  fallo_tecnico: "warning",
};

export const FEEDBACK_ORIGEN_LABEL: LabelMap<
  "in_call" | "post_call" | "whatsapp"
> = {
  in_call: "En llamada",
  post_call: "Post-llamada",
  whatsapp: "WhatsApp",
};

export const SENTIMIENTO_LABEL: LabelMap<
  "positivo" | "neutral" | "negativo" | "frustracion" | "confusion"
> = {
  positivo: "Positivo",
  neutral: "Neutral",
  negativo: "Negativo",
  frustracion: "Frustración",
  confusion: "Confusión",
};

export const SENTIMIENTO_TONE: Record<
  "positivo" | "neutral" | "negativo" | "frustracion" | "confusion",
  Tone
> = {
  positivo: "success",
  neutral: "neutral",
  negativo: "warning",
  frustracion: "destructive",
  confusion: "info",
};

/* ------------------------------- Logs -------------------------------- */

export const LOG_NIVEL_LABEL: LabelMap<"info" | "warn" | "error" | "debug"> = {
  info: "Info",
  warn: "Advertencia",
  error: "Error",
  debug: "Debug",
};

export const LOG_NIVEL_TONE: Record<
  "info" | "warn" | "error" | "debug",
  Tone
> = {
  info: "info",
  warn: "warning",
  error: "destructive",
  debug: "neutral",
};

/* ----------------------------- Cuidadores ---------------------------- */

export const NIVEL_ESCALACION_LABEL: LabelMap<"primario" | "secundario"> = {
  primario: "Primario",
  secundario: "Secundario",
};

/* ------------------------------ Bitácora ----------------------------- */

export const INTENCION_LABEL: LabelMap<
  | "confirmacion"
  | "posposicion"
  | "riesgo"
  | "platica"
  | "juego"
  | "historia"
  | "otro"
> = {
  confirmacion: "Confirmación",
  posposicion: "Posposición",
  riesgo: "Riesgo",
  platica: "Plática",
  juego: "Juego",
  historia: "Historia",
  otro: "Otro",
};

export const INTENCION_TONE: Record<
  | "confirmacion"
  | "posposicion"
  | "riesgo"
  | "platica"
  | "juego"
  | "historia"
  | "otro",
  Tone
> = {
  confirmacion: "success",
  posposicion: "warning",
  riesgo: "destructive",
  platica: "neutral",
  juego: "violet",
  historia: "violet",
  otro: "neutral",
};

/* ------------------------------ Memoria ------------------------------ */

export const MEMORIA_CATEGORIA_LABEL: LabelMap<
  | "gusto"
  | "historia"
  | "familia"
  | "lugar"
  | "frase"
  | "logro"
  | "mascota"
  | "salud"
  | "evento_reciente"
> = {
  gusto: "Gusto",
  historia: "Historia",
  familia: "Familia",
  lugar: "Lugar",
  frase: "Frase",
  logro: "Logro",
  mascota: "Mascota",
  salud: "Salud",
  evento_reciente: "Evento reciente",
};

export const MEMORIA_ORIGEN_LABEL: LabelMap<
  "usuario" | "familia" | "onboarding"
> = {
  usuario: "Usuario",
  familia: "Familia",
  onboarding: "Onboarding",
};

/* ---------------------------- Recordatorios -------------------------- */

export const RECORDATORIO_TIPO_LABEL: LabelMap<
  "medicamento" | "recordatorio_general" | "objeto" | "cita_medica"
> = {
  medicamento: "Medicamento",
  recordatorio_general: "General",
  objeto: "Objeto",
  cita_medica: "Cita médica",
};

export const CRITICIDAD_LABEL: LabelMap<
  "alta" | "media" | "baja" | "no_aplica"
> = {
  alta: "Alta",
  media: "Media",
  baja: "Baja",
  no_aplica: "N/A",
};

export const CRITICIDAD_TONE: Record<
  "alta" | "media" | "baja" | "no_aplica",
  Tone
> = {
  alta: "destructive",
  media: "warning",
  baja: "info",
  no_aplica: "neutral",
};

/* ------------------------------ Auditoría ---------------------------- */

export const AUDITORIA_ACCION_LABEL: LabelMap<
  "crear" | "editar" | "desactivar" | "resolver" | "eliminar" | "exportar"
> = {
  crear: "Crear",
  editar: "Editar",
  desactivar: "Desactivar",
  resolver: "Resolver",
  eliminar: "Eliminar",
  exportar: "Exportar",
};

export const AUDITORIA_ACCION_TONE: Record<
  "crear" | "editar" | "desactivar" | "resolver" | "eliminar" | "exportar",
  Tone
> = {
  crear: "success",
  editar: "info",
  desactivar: "warning",
  resolver: "violet",
  eliminar: "destructive",
  exportar: "info",
};

export const AUDITORIA_ENTIDAD_LABEL: LabelMap<
  | "usuario"
  | "cuidador"
  | "feedback"
  | "alerta"
  | "contratante"
  | "admin"
  | "reporte"
> = {
  usuario: "Usuario",
  cuidador: "Cuidador",
  feedback: "Feedback",
  alerta: "Alerta",
  contratante: "Contratante",
  admin: "Admin",
  reporte: "Reporte",
};

/* ------------------------------ Utilidades --------------------------- */

/** Devuelve la etiqueta o un fallback si el valor es null/desconocido. */
export function labelOf<T extends string>(
  value: T | null | undefined,
  map: Record<T, string>,
  fallback = "—",
): string {
  if (value == null) return fallback;
  return map[value] ?? fallback;
}

/** Devuelve el tono o "neutral" por defecto. */
export function toneOf<T extends string>(
  value: T | null | undefined,
  map: Record<T, Tone>,
): Tone {
  if (value == null) return "neutral";
  return map[value] ?? "neutral";
}
