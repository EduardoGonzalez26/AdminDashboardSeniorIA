-- =============================================================================
-- 0008_column_encryption.sql
-- -----------------------------------------------------------------------------
-- Cifrado a nivel de columna (Transparent Column Encryption, TCE) con pgsodium
-- + Vault para las columnas sensibles:
--   - public.memoria_usuario.contenido   (text NOT NULL)
--   - public.alertas_bienestar.mensaje   (text NOT NULL)
--   - public.historia_vida.contenido     (text, nullable)
--
-- Referencia: PLAN-DASHBOARD-ADMIN.md §11 (Cifrado).
--
-- ---------------------------------------------------------------------------
-- ⚠️ REQUISITOS / VERIFICACIÓN en el proyecto Supabase real:
--    No hay credenciales en el repo; esta migración NO se validó contra un
--    proyecto vivo. Antes de aplicarla en producción hay que confirmar:
--    1. `pgsodium` habilitada (Supabase la incluye por defecto en proyectos
--       nuevos; Dashboard > Database > Extensions). La extensión `vault`
--       (donde pgsodium guarda la clave) también debe existir.
--    2. Cifrar columnas con datos PREVIOS en claro: pgsodium cifra las
--       ESCRITURAS nuevas; las filas existentes en claro NO se cifran solas
--       (y su lectura fallará una vez aplicado el label). Ver procedimiento de
--       migración de datos al pie y README §9.
--    3. Restricciones de TCE: no se puede crear un índice btree/texto sobre la
--       columna cifrada, ni usar LIKE / full-text / order-by / GROUP BY sobre
--       ella sin descifrar. Revisar que la app no filtre/ordene por esas
--       columnas (hoy la lectura es por id/usuario_id, así que no aplica).
--
-- FALLBACK documentado (si pgsodium NO está disponible): pgcrypto con
--   pgp_sym_encrypt/pgp_sym_decrypt + trigger, o cifrado en la aplicación.
--   No se implementa aquí para no duplicar mecanismos; ver README §9.
-- =============================================================================

-- 1) Extensión pgsodium.
--    Se ejecuta en "top-level" (no dentro de DO) porque CREATE EXTENSION no
--    puede ejecutarse dentro de un bloque DO. Si la extensión no existe en el
--    plan, esta línea falla de forma FUERTE y el DBA debe elegir el fallback
--    documentado (README §9). En proyectos Supabase actuales está disponible.
CREATE EXTENSION IF NOT EXISTS pgsodium;

-- 2) Crear la clave de cifrado de forma IDEMPOTENTE (por nombre).
--    La clave queda en Vault; solo los roles con acceso a Vault pueden
--    descifrar. La app (service_role) sigue leyendo el dato descifrado de
--    forma transparente vía el trigger/label de pgsodium.
DO $$
DECLARE
  v_key_id uuid;
BEGIN
  SELECT id INTO v_key_id
    FROM pgsodium.valid_key
   WHERE name = 'senioria_tce_v1'
   LIMIT 1;

  IF v_key_id IS NULL THEN
    PERFORM pgsodium.create_key(
      name     := 'senioria_tce_v1',
      key_type := 'aead-det'
    );
    RAISE NOTICE 'pgsodium: clave senioria_tce_v1 creada';
  ELSE
    RAISE NOTICE 'pgsodium: clave senioria_tce_v1 ya existe (id %)', v_key_id;
  END IF;
END
$$;

-- 3) Aplicar el label de cifrado a las tres columnas (idempotente).
--    Se usa SQL dinámico porque el id de la clave no se puede parametrizar en
--    SECURITY LABEL. Se comprueba pg_seclabel para no re-aplicar (evita
--    duplicar triggers si la migración se re-ejecuta).
DO $$
DECLARE
  v_key_id uuid;
  r record;
  v_label_exists boolean;
BEGIN
  SELECT id INTO v_key_id
    FROM pgsodium.valid_key
   WHERE name = 'senioria_tce_v1'
   LIMIT 1;

  IF v_key_id IS NULL THEN
    RAISE EXCEPTION 'pgsodium: no se encontró la clave senioria_tce_v1';
  END IF;

  FOR r IN
    SELECT * FROM (VALUES
      ('public.memoria_usuario', 'contenido'),
      ('public.alertas_bienestar', 'mensaje'),
      ('public.historia_vida',   'contenido')
    ) AS t(tbl, col)
  LOOP
    SELECT EXISTS (
      SELECT 1
        FROM pg_seclabel sl
        JOIN pg_attribute a
          ON a.attrelid = sl.objoid
         AND a.attnum   = sl.objsubid
       WHERE sl.provider = 'pgsodium'
         AND sl.objoid   = r.tbl::regclass
         AND a.attname   = r.col
    ) INTO v_label_exists;

    IF NOT v_label_exists THEN
      EXECUTE format(
        'SECURITY LABEL FOR pgsodium ON COLUMN %s.%s IS ''ENCRYPT WITH KEY ID %s''',
        r.tbl, r.col, v_key_id
      );
      RAISE NOTICE 'pgsodium: cifrada columna %s.%s', r.tbl, r.col;
    ELSE
      RAISE NOTICE 'pgsodium: columna %s.%s ya estaba cifrada', r.tbl, r.col;
    END IF;
  END LOOP;
END
$$;

-- =============================================================================
-- MIGRACIÓN DE DATOS EXISTENTES EN CLARO
-- -----------------------------------------------------------------------------
-- Si las tablas YA tienen filas en claro ANTES de aplicar 0008, esas filas no
-- se cifran automáticamente y su lectura fallará (pgsodium asume que la columna
-- ya está cifrada). Procedimiento recomendado:
--
--   (a) ANTES de aplicar 0008, exportar el dato en claro:
--         COPY (SELECT id, contenido FROM public.memoria_usuario) TO '/tmp/memoria.csv' CSV;
--       (o el equivalente desde la app / pg_dump).
--   (b) Aplicar 0008 (crea clave + labels).
--   (c) Reinsertar el dato desde el volcado EN CLARO (el trigger lo cifra):
--         -- ejemplo conceptual (ajustar a la realidad del proyecto):
--         \copy memoria_import(id, contenido) FROM '/tmp/memoria.csv' CSV;
--         UPDATE public.memoria_usuario m
--            SET contenido = i.contenido
--           FROM memoria_import i WHERE m.id = i.id;
--         DROP TABLE memoria_import;
--
--   Si el arranque es "greenfield" (tablas vacías), 0008 se puede aplicar
--   directamente sin este paso. Ver README §9 para el detalle y la rotación.
-- =============================================================================
