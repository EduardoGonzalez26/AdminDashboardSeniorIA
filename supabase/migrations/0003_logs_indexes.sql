-- =============================================================================
-- 0003_logs_indexes.sql
-- -----------------------------------------------------------------------------
-- La tabla `public.logs` ya existe (ver DB.md). Faltaban los índices del plan
-- (PLAN-DASHBOARD-ADMIN.md sección 5b). Se crean de forma idempotente.
-- =============================================================================

CREATE INDEX IF NOT EXISTS logs_created_at_idx ON public.logs (created_at DESC);
CREATE INDEX IF NOT EXISTS logs_servicio_idx   ON public.logs (servicio);
CREATE INDEX IF NOT EXISTS logs_nivel_idx      ON public.logs (nivel);
