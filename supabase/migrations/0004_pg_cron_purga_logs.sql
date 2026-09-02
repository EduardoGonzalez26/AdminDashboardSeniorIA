-- =============================================================================
-- 0004_pg_cron_purga_logs.sql
-- -----------------------------------------------------------------------------
-- Habilita pg_cron y programa la purga automática de `logs` (retención 72h).
-- Referencia: PLAN-DASHBOARD-ADMIN.md sección 5c.
-- =============================================================================

-- pg_cron está disponible en Supabase (Dashboard > Database > Extensions).
-- En local (supabase start) ya viene incluida en la imagen de Postgres.
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Purga cada hora (minuto 0): borra logs con más de 72 horas de antigüedad.
--
-- `cron.schedule(nombre, cron, comando)` hace "upsert" sobre `jobname`:
-- si la migración se vuelve a ejecutar, no duplica el job (actualiza schedule/comando).
-- Para eliminar manualmente el job: SELECT cron.unschedule('purga-logs');
SELECT cron.schedule(
  'purga-logs',
  '0 * * * *',
  $$ DELETE FROM public.logs WHERE created_at < now() - interval '72 hours' $$
);

-- Fallback si pg_cron NO estuviera disponible (p. ej. plan sin extensiones):
-- un `setInterval` en el worker/scheduler de Railway que ejecute cada hora:
--   DELETE FROM public.logs WHERE created_at < now() - interval '72 hours';
-- Ver README para más detalle.
