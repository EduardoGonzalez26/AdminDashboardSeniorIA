-- =============================================================================
-- 0001_llamadas.sql
-- -----------------------------------------------------------------------------
-- Nueva tabla `llamadas`: historial de llamadas entrantes/salientes.
-- Une Twilio + ElevenLabs. Definición según PLAN-DASHBOARD-ADMIN.md sección 6.
--
-- Dependencias: la tabla `public.usuarios` debe existir (esquema base en DB.md).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.llamadas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  twilio_call_sid text UNIQUE,                 -- SID de Twilio (clave natural del upsert)
  elevenlabs_conversation_id text,             -- id de conversación en ElevenLabs
  usuario_id uuid REFERENCES public.usuarios(id), -- nullable: se liga por teléfono (E.164)
  from_number text,
  to_number text,
  direccion text CHECK (direccion IN ('entrante', 'saliente')),
  tipo_llamada text CHECK (tipo_llamada IN ('normal', 'recordatorio', 'emergencia')),
  estado text CHECK (estado IN ('queued', 'ringing', 'in-progress', 'completed', 'busy', 'failed', 'no-answer', 'canceled')),
  duracion integer,                            -- segundos
  costo numeric,
  fecha_inicio timestamptz,
  fecha_fin timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- El índice único sobre `twilio_call_sid` lo crea la restricción UNIQUE
-- (llamadas_twilio_call_sid_key). No se añaden más índices aquí por diseño;
-- se recomienda evaluar más adelante:
--   - funcional sobre normalizar_telefono_e164(from_number / to_number)
--   - sobre fecha_inicio DESC (cursor incremental del sync)
--   - sobre usuario_id
-- según el perfil de consultas del módulo "Llamadas".
