-- =============================================================================
-- 0009_whatsapp_mensajes.sql
-- -----------------------------------------------------------------------------
-- Nueva tabla `whatsapp_mensajes`: historial de mensajes de WhatsApp (Twilio).
-- Decisión confirmada por el PO: persistir el historial de mensajes del canal
-- WhatsApp, ligado a `usuarios` por teléfono normalizado a E.164 (mismo patrón
-- que `llamadas`).
--
-- Dependencias:
--   - `public.usuarios` (esquema base, existe).
--   - `public.normalizar_telefono_e164(text)` (0006): el worker la usa para
--     ligar `from_number`/`to_number` con `usuarios.telefono_whatsapp`.
--   - Rol `admin` (0005) para las políticas RLS de solo lectura.
--   - `pg_cron` (0004) para la purga por retención.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.whatsapp_mensajes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sid text UNIQUE NOT NULL,                       -- Twilio Message SID (clave natural del upsert del worker)
  from_number text,
  to_number text,
  direccion text CHECK (direccion IN ('entrante', 'saliente')),
  cuerpo text,
  estado text,
  fecha_envio timestamptz,
  num_media integer NOT NULL DEFAULT 0,
  usuario_id uuid REFERENCES public.usuarios(id), -- nullable: se liga por teléfono (E.164), igual que `llamadas`
  created_at timestamptz NOT NULL DEFAULT now()
);

-- El índice único sobre `sid` lo crea la restricción UNIQUE
-- (whatsapp_mensajes_sid_key). Los índices adicionales cubren los accesos del
-- módulo "WhatsApp": listado por usuario (hilo), cursor incremental por fecha
-- de envío y por fecha de ingestión (sync/purga).

CREATE INDEX IF NOT EXISTS whatsapp_mensajes_usuario_id_idx
  ON public.whatsapp_mensajes (usuario_id);

CREATE INDEX IF NOT EXISTS whatsapp_mensajes_fecha_envio_idx
  ON public.whatsapp_mensajes (fecha_envio DESC);

CREATE INDEX IF NOT EXISTS whatsapp_mensajes_created_at_idx
  ON public.whatsapp_mensajes (created_at DESC);

-- Índice compuesto para el hilo por usuario (conversación ordenada por fecha).
CREATE INDEX IF NOT EXISTS whatsapp_mensajes_usuario_fecha_idx
  ON public.whatsapp_mensajes (usuario_id, fecha_envio DESC);

-- ---------------------------------------------------------------------------
-- RLS (mismo patrón que `llamadas` en 0005): fail-closed, solo lectura al rol
-- `admin`. La tabla la escribe el worker vía `service_role` (bypass de RLS).
-- ---------------------------------------------------------------------------

-- Defensa en profundidad: el rol `admin` ya lo crea 0005, pero se re-asegura
-- aquí para que esta migración sea auto-contenida e idempotente.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'admin') THEN
    CREATE ROLE admin NOLOGIN;
  END IF;
END
$$;

GRANT admin TO authenticator;
GRANT USAGE ON SCHEMA public TO admin;

ALTER TABLE public.whatsapp_mensajes ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.whatsapp_mensajes TO admin;
DROP POLICY IF EXISTS "admin_read_whatsapp_mensajes" ON public.whatsapp_mensajes;
CREATE POLICY "admin_read_whatsapp_mensajes"
  ON public.whatsapp_mensajes
  FOR SELECT
  TO admin
  USING (true);

-- ---------------------------------------------------------------------------
-- Purga por retención LFPDPPP (180 días)
-- ---------------------------------------------------------------------------
-- Los mensajes de WhatsApp contienen datos personales (cuerpo + números). Se
-- programan para borrarse al superar 180 días de antigüedad (medidos por
-- `created_at`, la fecha de ingestión; siempre NOT NULL y monótona).
--
-- ⚠️ La ventana de 180 días es una DECISIÓN DE RETENCIÓN LFPDPPP configurable
-- y ajustable por el PO. Si se desea medir desde la fecha de envío en vez de
-- la ingestión, sustituir `created_at` por `fecha_envio` en el DELETE (nota:
-- `fecha_envio` es nullable; las filas sin fecha no se purgarían con esa columna).
--
-- `cron.schedule(nombre, cron, comando)` hace "upsert" sobre el jobname:
-- re-ejecutar no duplica. Para eliminar manualmente:
--   SELECT cron.unschedule('purga-whatsapp-mensajes');
SELECT cron.schedule(
  'purga-whatsapp-mensajes',
  '0 * * * *',
  $$ DELETE FROM public.whatsapp_mensajes WHERE created_at < now() - interval '180 days' $$
);
