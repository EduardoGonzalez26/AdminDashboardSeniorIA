/**
 * =============================================================================
 * CONTRATO DE API — capa de servidor del Dashboard Senior-IA
 * -----------------------------------------------------------------------------
 * Este archivo es la ÚNICA fuente de tipos compartidos entre la capa de
 * servidor (Server Actions / Route Handlers) y el frontend.
 *
 * El frontend importa de aquí:
 *   - Tipos de filas (entity rows) tal como las devuelve Supabase.
 *   - Tipos de entrada/salida de cada Server Action.
 *   - Tipos utilitarios: ActionResult, Paginated, PaginationInput, ErrorCode.
 *
 * Convenciones:
 *   - Todas las fechas viajan como string ISO-8601 (Supabase `timestamptz`).
 *   - Los ids son UUID string.
 *   - Los enums de texto se tipan como union types (coinciden con los CHECK).
 * =============================================================================
 */

/* ------------------------------------------------------------------ */
/* Utilidades genéricas                                                */
/* ------------------------------------------------------------------ */

export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "EXTERNAL"
  | "INTERNAL";

export interface ApiError {
  code: ErrorCode;
  message: string;
}

/** Envelope estándar de toda Server Action. */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiError };

export interface PaginationInput {
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type SortOrder = "asc" | "desc";

/* ------------------------------------------------------------------ */
/* Entidades (filas tal cual en Postgres)                              */
/* ------------------------------------------------------------------ */

export type Arquetipo = "lia" | "leo";
export type GeneroVoz = "hombre" | "mujer";
export type EstadoMembresia = "prueba" | "activo" | "vencido" | "cancelado";
export type PlanContratado = "basico" | "completo" | "familia_plus";

export interface UsuarioRow {
  id: string;
  nombre: string;
  apodo: string | null;
  telefono_whatsapp: string;
  edad: number | null;
  ciudad: string | null;
  condicion_medica: string | null;
  modos_activos: string[] | null;
  nombre_asistente: string | null;
  arquetipo: Arquetipo | null;
  genero_voz: GeneroVoz | null;
  elevenlabs_voice_id: string | null;
  activo: boolean;
  contratante_id: string | null;
  created_at: string;
  contexto_llamada_actual: string | null;
}

export interface CuidadorRow {
  id: string;
  nombre: string;
  telefono_whatsapp: string;
  relacion: string | null;
  nivel_escalacion: "primario" | "secundario" | null;
  recibe_alertas_riesgo: boolean;
  recibe_resumen_diario: boolean;
  usuario_id: string | null;
  created_at: string;
  prioridad: number | null;
}

export interface ContratanteRow {
  id: string;
  nombre_completo: string;
  telefono: string | null;
  email: string | null;
  relacion_con_adulto: string | null;
  plan_contratado: PlanContratado | null;
  estado_membresia: EstadoMembresia | null;
  fecha_inicio_prueba: string | null;
  fecha_inicio_pago: string | null;
  fecha_renovacion: string | null;
  stripe_id: string | null;
  created_at: string;
}

export interface RecordatorioRow {
  id: string;
  nombre: string;
  tipo: "medicamento" | "recordatorio_general" | "objeto" | "cita_medica" | null;
  descripcion: string | null;
  horario: string | null;
  dias_semana: string[] | null;
  criticidad: "alta" | "media" | "baja" | "no_aplica" | null;
  activo: boolean;
  usuario_id: string | null;
  created_at: string;
}

export interface MemoriaUsuarioRow {
  id: string;
  usuario_id: string | null;
  categoria:
    | "gusto"
    | "historia"
    | "familia"
    | "lugar"
    | "frase"
    | "logro"
    | "mascota"
    | "salud"
    | "evento_reciente"
    | null;
  contenido: string;
  origen: "usuario" | "familia" | "onboarding" | null;
  created_at: string;
  agente_origen: string | null;
}

export interface BitacoraRow {
  id: string;
  usuario_id: string | null;
  modo_activado: string | null;
  mensaje_usuario: string | null;
  respuesta_asistente: string | null;
  intencion_detectada:
    | "confirmacion"
    | "posposicion"
    | "riesgo"
    | "platica"
    | "juego"
    | "historia"
    | "otro"
    | null;
  alerta_generada: boolean;
  created_at: string;
  arquetipo: string | null;
}

export interface AlertaRow {
  id: string;
  usuario_id: string;
  tipo: string;
  mensaje: string;
  resuelta: boolean;
  created_at: string;
}

export interface FeedbackRow {
  id: string;
  usuario_id: string | null;
  tipo: "queja" | "sugerencia" | "elogio" | "fallo_tecnico";
  contenido: string;
  motivo: string | null;
  origen: "in_call" | "post_call" | "whatsapp";
  call_id: string | null;
  sentimiento:
    | "positivo"
    | "neutral"
    | "negativo"
    | "frustracion"
    | "confusion"
    | null;
  resuelta: boolean;
  created_at: string;
}

export interface HistorialCreditosRow {
  id: string;
  usados: number;
  total: number;
  created_at: string;
}

export interface LogRow {
  id: string;
  nivel: "info" | "warn" | "error" | "debug";
  servicio: string;
  mensaje: string;
  contexto: Record<string, unknown> | null;
  created_at: string;
}

export interface LlamadaRow {
  id: string;
  twilio_call_sid: string | null;
  elevenlabs_conversation_id: string | null;
  usuario_id: string | null;
  from_number: string | null;
  to_number: string | null;
  direccion: "entrante" | "saliente" | null;
  tipo_llamada: "normal" | "recordatorio" | "emergencia" | null;
  estado:
    | "queued"
    | "ringing"
    | "in-progress"
    | "completed"
    | "busy"
    | "failed"
    | "no-answer"
    | "canceled"
    | null;
  duracion: number | null;
  costo: number | null;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  created_at: string;
  /** true si 0011 anonimizó la fila (sin PII en from/to). */
  anonimizado: boolean;
}

export interface AuditoriaRow {
  id: string;
  admin_id: string;
  accion:
    | "crear"
    | "editar"
    | "desactivar"
    | "resolver"
    | "eliminar"
    | "exportar"; // 'exportar' habilitado por 0010 (CHECK de `accion`)
  entidad:
    | "usuario"
    | "cuidador"
    | "feedback"
    | "alerta"
    | "contratante"
    | "admin" // habilitado por 0007
    | "reporte"; // habilitado por 0010
  entidad_id: string | null;
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
  ip: string | null;
  created_at: string;
}

/**
 * Campos opcionales que los LISTADOS añaden al resolver `usuario_id` contra
 * `usuarios` (join decorativo de nombre/teléfono). Son de solo lectura y
 * opcionales: no sustituyen a `usuario_id` y no ensucian los Row base, que
 * siguen reflejando las columnas tal cual viven en Postgres.
 */
export interface UsuarioResuelto {
  usuario_nombre?: string | null;
  usuario_telefono?: string | null;
}

/* ------------------------------------------------------------------ */
/* Módulo 1 — Auth (Login / MFA)                                       */
/* ------------------------------------------------------------------ */

export interface AdminInfo {
  id: string;
  email: string;
  /**
   * Rol real del usuario: `admin` (permisos completos) o `manager`
   * (solo lectura). El frontend lo usa para ocultar acciones de escritura y
   * el módulo de Seguridad a los `manager`.
   */
  role: "admin" | "manager";
  /** Nombre amigable si el admin lo definió en user_metadata. */
  nombre: string | null;
  /** Si el admin tiene MFA activo (TOTP). */
  mfaEnabled: boolean;
  createdAt: string | null;
  /** Deshabilitado por otro admin (ban). */
  banned: boolean;
}

export type LoginResult =
  | { status: "ok"; email: string }
  | { status: "mfa_required"; factorId: string };

export interface LoginInput {
  email: string;
  password: string;
}

export interface VerifyMfaOtpInput {
  factorId: string;
  code: string;
}

export interface MfaFactor {
  id: string;
  type: "totp" | "phone" | "webauthn";
  friendlyName: string | null;
  status: "verified" | "unverified";
}

export interface MfaEnrollment {
  id: string;
  type: "totp";
  /** URI otpauth:// para renderizar QR o ingresar en la app autenticadora. */
  totpUri: string;
  /** Secreto en texto plano (solo se muestra una vez). */
  secret: string;
}

export interface VerifyMfaEnrollmentInput {
  factorId: string;
  code: string;
  name?: string;
}

/* ------------------------------------------------------------------ */
/* Módulo 2 — Resumen / KPI                                            */
/* ------------------------------------------------------------------ */

export interface ResumenKpi {
  usuarios: {
    total: number;
    activos: number;
    nuevosHoy: number;
  };
  llamadas: {
    hoy: number;
    duracionPromedioSeg: number | null;
  };
  mensajes: {
    hoy: number;
  };
  alertas: {
    abiertas: number;
  };
  creditos: {
    usados: number | null;
    total: number | null;
    restantes: number | null;
  };
  gasto: {
    hoy: number;
    semana: number;
    mes: number;
  };
  /**
   * Tendencia de llamadas de los últimos 7 días (clave `fecha` en formato
   * `YYYY-MM-DD`, UTC) para graficar. Opcional por retrocompatibilidad.
   */
  llamadasPorDia?: { fecha: string; total: number }[];
}

/* ------------------------------------------------------------------ */
/* Módulo 3 — Usuarios                                                 */
/* ------------------------------------------------------------------ */

export interface ListUsuariosInput extends PaginationInput {
  q?: string; // búsqueda por nombre/apodo/teléfono
  activo?: boolean;
  arquetipo?: Arquetipo;
  contratanteId?: string;
  order?: SortOrder;
}

export interface UsuarioDetalle {
  usuario: UsuarioRow;
  memoria: MemoriaUsuarioRow[];
  recordatorios: RecordatorioRow[];
  cuidadores: CuidadorRow[];
  bitacora: BitacoraRow[];
  alertas: AlertaRow[];
  contratante: ContratanteRow | null;
}

export interface UpdateUsuarioInput {
  id: string;
  nombre?: string;
  apodo?: string | null;
  telefono_whatsapp?: string;
  edad?: number | null;
  ciudad?: string | null;
  condicion_medica?: string | null;
  arquetipo?: Arquetipo | null;
  genero_voz?: GeneroVoz | null;
  nombre_asistente?: string | null;
  activo?: boolean;
  contratante_id?: string | null;
}

export interface DesactivarUsuarioInput {
  id: string;
  /** Motivo de la desactivación (queda en auditoría, no en logs). */
  razon?: string;
}

/**
 * Filas hijas afectadas por el borrado definitivo del usuario.
 * La RPC las devuelve en snake_case; el contrato las expone en camelCase.
 */
export interface UsuarioEliminarConteos {
  memoria: number;
  recordatorios: number;
  cuidadores: number;
  bitacora: number;
  alertas: number;
  feedback: number;
  historiaVida: number;
  llamadas: number;
  mensajesWhatsapp: number;
}

/** Previsualización (solo lectura) del impacto del borrado definitivo. */
export interface UsuarioEliminarImpacto {
  id: string;
  nombre: string;
  /** Teléfono del usuario (WhatsApp), tal cual vive en `usuarios`. */
  telefonoWhatsapp: string;
  activo: boolean;
  conteos: UsuarioEliminarConteos;
}

/** Entrada del borrado definitivo de un registro de `public.usuarios`. */
export interface EliminarUsuarioInput {
  id: string;
  /** Nombre exacto del usuario tecleado por el admin (lo valida la RPC). */
  confirmacion: string;
  /** Motivo del borrado (5–500 caracteres; queda en la auditoría de la RPC). */
  motivo: string;
}

/** Resultado del borrado: id y conteos de lo eliminado/anonimizado. */
export interface EliminarUsuarioResultado {
  id: string;
  conteos: UsuarioEliminarConteos;
}

/* ------------------------------------------------------------------ */
/* Módulo 4 — Llamadas                                                 */
/* ------------------------------------------------------------------ */

export interface ListLlamadasInput extends PaginationInput {
  q?: string; // búsqueda por número (from/to)
  numero?: string;
  direccion?: "entrante" | "saliente";
  estado?: LlamadaRow["estado"];
  tipo?: LlamadaRow["tipo_llamada"];
  usuarioId?: string;
  desde?: string; // ISO
  hasta?: string; // ISO
  order?: SortOrder;
}

export interface GetLlamadaInput {
  id: string;
}

/** Fila de llamada en listados, con el nombre/teléfono del usuario resuelto. */
export type LlamadaListItem = LlamadaRow & UsuarioResuelto;

export interface TranscriptMensaje {
  role: "agent" | "user" | "system";
  message: string;
  timeInCallSecs: number;
}

export interface Transcript {
  conversationId: string;
  status: string;
  mensajes: TranscriptMensaje[];
  metadata: Record<string, unknown> | null;
}

/* ------------------------------------------------------------------ */
/* Módulo 5 — Mensajes WhatsApp                                        */
/* ------------------------------------------------------------------ */

export interface WhatsAppMensaje {
  sid: string;
  from: string;
  to: string;
  direccion: "entrante" | "saliente";
  cuerpo: string;
  estado: string;
  fechaEnvio: string | null;
  numMedia: number;
}

export interface WhatsAppHilo {
  usuarioId: string;
  nombre: string;
  telefono: string;
  mensajes: WhatsAppMensaje[];
}

export interface GetHiloWhatsAppInput {
  usuarioId: string;
  /** Límite de mensajes a traer de Twilio (por defecto 100). */
  limite?: number;
}

/* ------------------------------------------------------------------ */
/* Módulo 6 — Feedback                                                  */
/* ------------------------------------------------------------------ */

export interface ListFeedbackInput extends PaginationInput {
  tipo?: FeedbackRow["tipo"];
  origen?: FeedbackRow["origen"];
  sentimiento?: FeedbackRow["sentimiento"];
  resuelta?: boolean;
  order?: SortOrder;
}

/** Fila de feedback en listados, con el nombre/teléfono del usuario resuelto. */
export type FeedbackListItem = FeedbackRow & UsuarioResuelto;

export interface ResolverFeedbackInput {
  id: string;
  /** Nota de resolución (se guarda en auditoría). */
  resolucion?: string;
}

/* ------------------------------------------------------------------ */
/* Módulo 7 — Alertas                                                  */
/* ------------------------------------------------------------------ */

export interface ListAlertasInput extends PaginationInput {
  resuelta?: boolean;
  tipo?: string;
  usuarioId?: string;
  order?: SortOrder;
}

/** Fila de alerta en listados, con el nombre/teléfono del usuario resuelto. */
export type AlertaListItem = AlertaRow & UsuarioResuelto;

export interface ResolverAlertaInput {
  id: string;
  resolucion?: string;
}

/* ------------------------------------------------------------------ */
/* Módulo 8 — Créditos                                                 */
/* ------------------------------------------------------------------ */

export interface CreditosActuales {
  usados: number | null;
  total: number | null;
  restantes: number | null;
  /** Fuente: ElevenLabs subscription (character_count / character_limit). */
  fuente: "elevenlabs" | "desconocida";
}

export interface ListHistorialCreditosInput extends PaginationInput {
  desde?: string; // ISO
  hasta?: string; // ISO
  order?: SortOrder;
}

/* ------------------------------------------------------------------ */
/* Módulo 9 — Logs (últimos 72 h)                                      */
/* ------------------------------------------------------------------ */

export interface ListLogsInput extends PaginationInput {
  nivel?: LogRow["nivel"];
  servicio?: string;
  q?: string; // búsqueda por texto en mensaje
  order?: SortOrder;
}

/* ------------------------------------------------------------------ */
/* Módulo 10 — Cuidadores / Contratantes                               */
/* ------------------------------------------------------------------ */

export interface ListCuidadoresInput extends PaginationInput {
  q?: string;
  usuarioId?: string;
  nivelEscalacion?: "primario" | "secundario";
}

export interface CreateCuidadorInput {
  nombre: string;
  telefono_whatsapp: string;
  relacion?: string | null;
  nivel_escalacion?: "primario" | "secundario" | null;
  recibe_alertas_riesgo?: boolean;
  recibe_resumen_diario?: boolean;
  usuario_id?: string | null;
  prioridad?: number | null;
}

export interface UpdateCuidadorInput {
  id: string;
  nombre?: string;
  telefono_whatsapp?: string;
  relacion?: string | null;
  nivel_escalacion?: "primario" | "secundario" | null;
  recibe_alertas_riesgo?: boolean;
  recibe_resumen_diario?: boolean;
  usuario_id?: string | null;
  prioridad?: number | null;
}

export interface ListContratantesInput extends PaginationInput {
  q?: string;
  estadoMembresia?: EstadoMembresia;
  plan?: PlanContratado;
}

export interface CreateContratanteInput {
  nombre_completo: string;
  telefono?: string | null;
  email?: string | null;
  relacion_con_adulto?: string | null;
  plan_contratado?: PlanContratado | null;
  estado_membresia?: EstadoMembresia | null;
  fecha_inicio_prueba?: string | null;
  fecha_inicio_pago?: string | null;
  fecha_renovacion?: string | null;
  stripe_id?: string | null;
}

export interface UpdateContratanteInput {
  id: string;
  nombre_completo?: string;
  telefono?: string | null;
  email?: string | null;
  relacion_con_adulto?: string | null;
  plan_contratado?: PlanContratado | null;
  estado_membresia?: EstadoMembresia | null;
  fecha_inicio_prueba?: string | null;
  fecha_inicio_pago?: string | null;
  fecha_renovacion?: string | null;
  stripe_id?: string | null;
}

/* ------------------------------------------------------------------ */
/* Módulo 11 — Auditoría                                               */
/* ------------------------------------------------------------------ */

export interface ListAuditoriaInput extends PaginationInput {
  adminId?: string;
  entidad?: AuditoriaRow["entidad"];
  accion?: AuditoriaRow["accion"];
  desde?: string; // ISO
  hasta?: string; // ISO
  order?: SortOrder;
}

/* ------------------------------------------------------------------ */
/* Módulo 12 — Seguridad / Perfil (admins)                             */
/* ------------------------------------------------------------------ */

export interface CreateAdminInput {
  email: string;
  password: string;
  nombre?: string;
}

export interface LogoutInput {
  /** "local" cierra esta sesión; "global" revoca todos los refresh tokens. */
  scope?: "local" | "global";
}

/* ------------------------------------------------------------------ */
/* Módulo 13 — Reportes                                                */
/* ------------------------------------------------------------------ */

export type PeriodoReporte = "dia" | "semana" | "mes" | "personalizado";
export type FormatoReporte = "csv" | "pdf";

export interface GetReporteInput {
  periodo: PeriodoReporte;
  /** Solo para periodo=personalizado: fechas de calendario MX YYYY-MM-DD. */
  desde?: string;
  hasta?: string;
}

export interface ReporteRango {
  periodo: PeriodoReporte;
  /** Etiqueta legible en español: "Hoy · 13 oct 2026" | "Últimos 7 días · 7–13 oct 2026" | "Personalizado · 1 sep – 13 oct 2026" */
  etiqueta: string;
  /** YYYY-MM-DD del calendario America/Mexico_City (inclusivo cada uno). */
  desde: string;
  hasta: string;
  /** Instante ISO inclusivo de inicio. */
  desdeIso: string;
  /** Instante ISO EXCLUSIVO de fin (rango semiabierto [desdeIso, hastaIso)). */
  hastaIso: string;
  /** ISO de generación y email del admin que lo solicitó. */
  generadoEn: string;
  generadoPor: string;
}

export interface ReporteKpis {
  llamadas: {
    total: number;
    completadas: number;
    fallidas: number;
    entrantes: number;
    salientes: number;
    duracionPromedioSeg: number | null;
    minutosTotales: number;
  };
  mensajes: { total: number; entrantes: number; salientes: number };
  usuarios: { nuevosEnPeriodo: number; totalActivos: number };
  alertas: { nuevasEnPeriodo: number; abiertasAlCorte: number };
  feedback: {
    total: number;
    resueltas: number;
    porTipo: {
      queja: number;
      sugerencia: number;
      elogio: number;
      fallo_tecnico: number;
    };
  };
  creditos: {
    consumidosEnPeriodo: number | null;
    usadosAlCorte: number | null;
    total: number | null;
  };
}

export interface ReporteDiaDetalle {
  fecha: string; // YYYY-MM-DD MX
  etiqueta: string; // "13 oct"
  llamadas: number;
  minutos: number;
  mensajes: number;
  alertas: number;
}

export interface ReporteLlamadaItem {
  fecha: string; // ISO fecha_inicio
  usuario: string | null; // nombre resuelto (join)
  numero: string | null; // from_number si entrante, to_number si saliente
  direccion: LlamadaRow["direccion"];
  tipo: LlamadaRow["tipo_llamada"];
  estado: LlamadaRow["estado"];
  duracionSeg: number | null;
}

export interface ReporteData {
  rango: ReporteRango;
  kpis: ReporteKpis;
  porDia: ReporteDiaDetalle[];
  llamadas: ReporteLlamadaItem[]; // tope 5000, orden fecha_inicio DESC
  detalleTruncado: boolean;
}
