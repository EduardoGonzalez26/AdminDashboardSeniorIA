/**
 * Utilidades de formato para la capa de presentación (solo cliente/UI, sin
 * dependencias del servidor). Locale `es-MX`.
 */

/**
 * Zona horaria de la app. Configurable con `NEXT_PUBLIC_APP_TIMEZONE`.
 * Default: America/Mexico_City (UTC-6). Otras: "America/Cancun" (UTC-5),
 * "America/Tijuana" (UTC-8), "America/Hermosillo" (UTC-7).
 */
const TIMEZONE = process.env.NEXT_PUBLIC_APP_TIMEZONE || "America/Mexico_City";

function withTz(opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat("es-MX", { ...opts, timeZone: TIMEZONE });
  } catch {
    // Fallback a la zona del entorno si el valor de TIMEZONE no es válido.
    return new Intl.DateTimeFormat("es-MX", opts);
  }
}

const dateFmt = withTz({
  dateStyle: "medium",
  timeStyle: "short",
});
const dateOnlyFmt = withTz({ dateStyle: "medium" });
const timeOnlyFmt = withTz({ timeStyle: "short" });

/** Fecha + hora legibles (p. ej. "12 mar 2026, 09:30"). */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return dateFmt.format(d);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return dateOnlyFmt.format(d);
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return timeOnlyFmt.format(d);
}

/** Tiempo relativo en español ("hace 5 min", "hace 3 h", "hace 2 días"). */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const diffMs = Date.now() - d.getTime();
  const sec = Math.round(diffMs / 1000);
  if (sec < 60) return "hace un momento";
  const min = Math.round(sec / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const days = Math.round(h / 24);
  if (days < 30) return `hace ${days} día${days === 1 ? "" : "s"}`;
  return dateOnlyFmt.format(d);
}

const durationParts = (sec: number): string => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
};

/** Duración en segundos → "m:ss" u "h:mm:ss". */
export function formatDuration(sec: number | null | undefined): string {
  if (sec == null || Number.isNaN(sec)) return "—";
  return durationParts(sec);
}

/** Segundos → texto legible ("5 min 30 s"). */
export function formatDurationText(sec: number | null | undefined): string {
  if (sec == null || Number.isNaN(sec)) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  if (m === 0) return `${s} s`;
  return `${m} min ${s} s`;
}

const currencyFmt = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});
const numberFmt = new Intl.NumberFormat("es-MX");

export function formatCurrency(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return currencyFmt.format(value);
}

/**
 * Placeholder textual para el costo cuando Twilio aún no lo factura (el worker
 * lo rellena en el siguiente sync). Se usa junto a `formatCosto`.
 */
export const COSTO_PENDIENTE = "pendiente";

/**
 * Formatea el costo de una llamada en USD. A diferencia de `formatCurrency`
 * (que devuelve "—" para cualquier valor ausente), aquí el caso `null`/`NaN`
 * devuelve un placeholder explícito ("pendiente") porque es un estado temporal
 * conocido: Twilio tarda en reportar el precio.
 */
export function formatCosto(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return COSTO_PENDIENTE;
  return currencyFmt.format(value);
}

export function formatNumber(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return numberFmt.format(value);
}

export function formatPhone(value: string | null | undefined): string {
  if (!value) return "—";
  return value;
}

/** Iniciales para avatares a partir de un nombre. */
export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}
