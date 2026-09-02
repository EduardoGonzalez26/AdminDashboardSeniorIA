-- =============================================================================
-- 0007_auditoria_entidad_admin.sql
-- -----------------------------------------------------------------------------
-- Amplía el CHECK de la columna `entidad` de `public.auditoria_admin` para
-- admitir el valor 'admin'. El módulo de Seguridad audita acciones sobre los
-- propios administradores (crear/desactivar/ahabilitar admin) y hasta ahora se
-- veía forzado a registrar esas filas con `entidad = 'usuario'`, lo cual es
-- semánticamente incorrecto.
--
-- Dependencias: `public.auditoria_admin` (creada en 0002).
--
-- Idempotencia: el nombre del CHECK original es auto-generado por Postgres y
-- puede variar entre entornos. Se localiza por catálogo (por nombre de columna,
-- no por nombre de constraint) y se reemplaza con un constraint de nombre
-- explícito y determinista. Puede re-ejecutarse sin fallar.
-- =============================================================================

DO $$
DECLARE
    v_conname text;
BEGIN
    -- Localiza el CHECK que constriñe la columna `entidad`, sin asumir el
    -- nombre auto-generado (típicamente `auditoria_admin_entidad_check`).
    -- Se cruza pg_constraint con pg_attribute vía `conkey` para identificar
    -- "el CHECK que referencia a la columna `entidad`" con total robustez
    -- (evita colisiones con `entidad_id` u otros constraints futuros).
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

    -- Si existe, se elimina para poder reemplazarlo. Al re-ejecutar la
    -- migración, aquí se captura el constraint ya renombrado y se vuelve a
    -- soltar, manteniendo la operación idempotente.
    IF v_conname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.auditoria_admin DROP CONSTRAINT %I', v_conname);
    END IF;
END
$$;

-- Re-crea el CHECK con nombre explícito y la lista completa de entidades
-- válidas (valores originales + 'admin').
ALTER TABLE public.auditoria_admin
    ADD CONSTRAINT auditoria_admin_entidad_check
    CHECK (entidad IN ('usuario', 'cuidador', 'feedback', 'alerta', 'contratante', 'admin'));
