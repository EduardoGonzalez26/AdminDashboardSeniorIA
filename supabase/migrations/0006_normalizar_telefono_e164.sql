-- =============================================================================
-- 0006_normalizar_telefono_e164.sql
-- -----------------------------------------------------------------------------
-- Función IMMUTABLE que normaliza números de teléfono MEXICANOS a E.164.
-- Objetivo: que el JOIN entre `llamadas.from/to` y `usuarios.telefono_whatsapp`
-- no falle silenciosamente (ver PLAN-DASHBOARD-ADMIN.md sección 6).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.normalizar_telefono_e164(telefono text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
  WITH digitos AS (
    -- Elimina todo lo que no sea dígito: '+', espacios, guiones, paréntesis, puntos.
    SELECT regexp_replace(telefono, '[^0-9]', '', 'g') AS d
  )
  SELECT CASE
    -- +52 + "1" (indicador móvil legado) + 10 dígitos  ->  521XXXXXXXXXX
    WHEN d ~ '^521[0-9]{10}$' THEN '+52' || right(d, 10)
    -- +52 + 10 dígitos                                  ->  52XXXXXXXXXX
    WHEN d ~ '^52[0-9]{10}$'  THEN '+52' || right(d, 10)
    -- 10 dígitos nacionales                             ->  XXXXXXXXXX
    WHEN d ~ '^[0-9]{10}$'    THEN '+52' || d
    -- Cualquier otra cosa (vacío, corto, +1 de EE.UU., etc.): NULL => falla "fuerte"
    ELSE NULL
  END
  FROM digitos;
$$;

COMMENT ON FUNCTION public.normalizar_telefono_e164(text) IS
  'Normaliza un teléfono mexicano a E.164 (+52XXXXXXXXXX). Devuelve NULL si no es reconocible como número mexicano. Inmutable y sin efectos de lado.';

-- La función es una utilidad pura (no lee datos); se expone a todos los roles.
GRANT EXECUTE ON FUNCTION public.normalizar_telefono_e164(text) TO public;
