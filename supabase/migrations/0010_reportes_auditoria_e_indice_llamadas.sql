-- =============================================================================
-- 0010_reportes_auditoria_e_indice_llamadas.sql
-- -----------------------------------------------------------------------------
-- Soporte de base de datos para el módulo "Reportes" (día/semana/mes/rango
-- personalizado con exportación CSV/PDF):
--
--   1. Amplía el CHECK de `accion` de `public.auditoria_admin` para admitir
--      'exportar' (el módulo audita cada exportación con accion='exportar').
--   2. Amplía el CHECK de `entidad` de `public.auditoria_admin` para admitir
--      'reporte' (entidad='reporte').
--   3. Crea el índice `llamadas_fecha_inicio_idx (fecha_inicio DESC)` para las
--      consultas de reportes por rango de `fecha_inicio` (recomendado desde
--      0001, nota de índices al pie del archivo).
--
-- Dependencias:
--   - `public.auditoria_admin` (0002; su CHECK de `entidad` ya fue reemplazado
--     por 0007 con un nombre explícito).
--   - `public.llamadas` (0001).
--
-- Idempotencia: los nombres de los CHECK auto-generados pueden variar entre
-- entornos (0002 los creó inline). Se localizan por catálogo (por columna, no
-- por nombre), se elimina lo que exista y se re-crean con nombres explícitos y
-- deterministas; el índice usa IF NOT EXISTS. Re-ejecutable sin fallar.
--
-- Orden: aplicar después de 0007. Si 0007 se re-ejecutara DESPUÉS de 0010, la
-- lista de `entidad` regresaría (sin 'reporte'); en ese caso, re-ejecutar 0010.
--
-- No modifica RLS ni políticas: el INSERT de auditoría lo realiza el dashboard
-- con `service_role` (bypass de RLS); las políticas de 0005 quedan intactas.
--
-- Aplicación manual: Supabase CLI (`supabase db push`) o SQL Editor
-- (Dashboard → SQL Editor), después de 0009. Verificación al final del archivo.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. CHECK de `accion`: admite 'exportar'
-- ---------------------------------------------------------------------------
-- Mismo patrón idempotente de 0007: localizar por catálogo el CHECK que
-- constriñe la columna (sin asumir el nombre auto-generado de 0002, que en
-- Postgres suele ser `auditoria_admin_accion_check`) y reemplazarlo con un
-- nombre explícito.

DO $$
DECLARE
    v_conname text;
BEGIN
    -- Se cruza pg_constraint con pg_attribute vía `conkey` para identificar
    -- "el CHECK que referencia a la columna `accion`" con total robustez
    -- (evita colisiones con otras columnas o constraints futuros).
    SELECT c.conname
      INTO v_conname
      FROM pg_constraint c
      JOIN pg_attribute a
        ON a.attrelid = c.conrelid
       AND a.attnum = ANY (c.conkey)
     WHERE c.conrelid = 'public.auditoria_admin'::regclass
       AND c.contype = 'c'          -- 'c' = CHECK constraint
       AND a.attname = 'accion'
     LIMIT 1;

    -- Si existe, se elimina para poder reemplazarlo. Al re-ejecutar la
    -- migración, aquí se captura el constraint ya recreado (con nombre
    -- explícito) y se vuelve a soltar, manteniendo la operación idempotente.
    IF v_conname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.auditoria_admin DROP CONSTRAINT %I', v_conname);
    END IF;
END
$$;

-- Re-crea el CHECK con nombre explícito y la lista completa de acciones
-- válidas (valores originales de 0002 + 'exportar').
ALTER TABLE public.auditoria_admin
    ADD CONSTRAINT auditoria_admin_accion_check
    CHECK (accion IN ('crear', 'editar', 'desactivar', 'resolver', 'eliminar', 'exportar'));

-- ---------------------------------------------------------------------------
-- 2. CHECK de `entidad`: admite 'reporte'
-- ---------------------------------------------------------------------------
-- Se localiza por columna (no por nombre): en este punto puede existir tanto
-- el constraint explícito de 0007 (`auditoria_admin_entidad_check`) como el
-- auto-generado de 0002 en entornos donde 0007 no se aplicó. Cualquiera de
-- los dos se suelta y se re-crea con la lista completa.

DO $$
DECLARE
    v_conname text;
BEGIN
    SELECT c.conname
      INTO v_conname
      FROM pg_constraint c
      JOIN pg_attribute a
        ON a.attrelid = c.conrelid
       AND a.attnum = ANY (c.conkey)
     WHERE c.conrelid = 'public.auditoria_admin'::regclass
       AND c.contype = 'c'          -- 'c' = CHECK constraint
       AND a.attname = 'entidad'
     LIMIT 1;

    IF v_conname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.auditoria_admin DROP CONSTRAINT %I', v_conname);
    END IF;
END
$$;

-- Re-crea el CHECK con nombre explícito y la lista completa de entidades
-- válidas (valores originales de 0002 + 'admin' de 0007 + 'reporte').
ALTER TABLE public.auditoria_admin
    ADD CONSTRAINT auditoria_admin_entidad_check
    CHECK (entidad IN ('usuario', 'cuidador', 'feedback', 'alerta', 'contratante', 'admin', 'reporte'));

-- ---------------------------------------------------------------------------
-- 3. Índice para reportes por rango de fecha en `llamadas`
-- ---------------------------------------------------------------------------
-- Recomendado desde la nota de índices de 0001. El módulo "Reportes" filtra
-- `public.llamadas` por rango de `fecha_inicio`; el orden DESC sirve tanto al
-- rango como al listado más reciente primero.
--
-- Nota operativa: `CREATE INDEX` (sin CONCURRENTLY) toma un lock de escritura
-- breve sobre `llamadas`. Se mantiene simple para ser compatible con
-- `supabase db push` (CONCURRENTLY no corre dentro de una transacción). Si la
-- tabla ya es grande y hay tráfico, aplicarlo en ventana de baja carga.
CREATE INDEX IF NOT EXISTS llamadas_fecha_inicio_idx
  ON public.llamadas (fecha_inicio DESC);

-- ---------------------------------------------------------------------------
-- Verificación sugerida tras aplicar (SQL Editor):
--
--   SELECT conname, pg_get_constraintdef(oid)
--     FROM pg_constraint
--    WHERE conrelid = 'public.auditoria_admin'::regclass
--      AND contype = 'c';
--   -- Esperado: `auditoria_admin_accion_check` y
--   --           `auditoria_admin_entidad_check` con las listas nuevas.
--
--   SELECT indexname
--     FROM pg_indexes
--    WHERE schemaname = 'public'
--      AND tablename = 'llamadas'
--      AND indexname = 'llamadas_fecha_inicio_idx';
--   -- Esperado: 1 fila.
-- ---------------------------------------------------------------------------
