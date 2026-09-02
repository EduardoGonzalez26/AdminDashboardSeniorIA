-- =============================================================================
-- 0002_auditoria_admin.sql
-- -----------------------------------------------------------------------------
-- Nueva tabla `auditoria_admin`: rendición de cuentas de las acciones del admin.
-- Distinta de `logs` (telemetría volátil del backend de voz).
-- Definición según PLAN-DASHBOARD-ADMIN.md sección 6.
--
-- Dependencias: el esquema `auth` de Supabase (auth.users) debe existir.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.auditoria_admin (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES auth.users(id),
  accion text NOT NULL CHECK (accion IN ('crear', 'editar', 'desactivar', 'resolver', 'eliminar')),
  entidad text NOT NULL CHECK (entidad IN ('usuario', 'cuidador', 'feedback', 'alerta', 'contratante')),
  entidad_id text,
  antes jsonb,        -- snapshot previo
  despues jsonb,      -- snapshot posterior
  ip inet,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auditoria_admin_created_at_idx ON public.auditoria_admin (created_at DESC);
CREATE INDEX IF NOT EXISTS auditoria_admin_entidad_idx  ON public.auditoria_admin (entidad);
