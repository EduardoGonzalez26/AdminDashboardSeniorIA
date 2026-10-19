-- =============================================================================
-- 0011_eliminar_usuario_definitivo.sql
-- -----------------------------------------------------------------------------
-- Borrado definitivo de un registro de public.usuarios (adulto mayor) y
-- anonimización del historial de conversaciones asociado.
--
-- IMPORTANTE: esta migración NO toca auth.users (cuentas de administrador) ni
-- public.contratantes. El único punto de borrado es la RPC
-- public.eliminar_usuario_definitivo(...), ejecutada con service_role.
--
-- Política de datos (LFPDPPP):
--   - SE ELIMINAN: usuarios, memoria_usuario, recordatorios, cuidadores,
--     bitacora, alertas_bienestar, feedback e historia_vida (si existe).
--   - SE CONSERVAN ANONIMIZADOS: llamadas y whatsapp_mensajes (si existe).
--     La fila se mantiene por trazabilidad operativa/reportes, pero se anulan:
--       * llamadas: usuario_id, from_number, to_number,
--         elevenlabs_conversation_id.
--       * whatsapp_mensajes: usuario_id, from_number, to_number, cuerpo.
--   - auditoria_admin: las filas previas del usuario y de sus entidades hijas
--     conservan su metadata (admin, acción, entidad, fecha, IP), pero sus
--     snapshots antes/despues se redactan a NULL. Se inserta UNA fila nueva de
--     acción 'eliminar' SIN PII (solo motivo, conteos, supresión y política).
--
-- C1 — supresión de teléfonos (evita la reingesta de PII):
--   - public.telefonos_suprimidos guarda un HMAC-SHA256 en hex (64 caracteres)
--     del teléfono normalizado E.164, calculado por el backend con
--     ANONYMIZATION_PEPPER. No guarda el teléfono en claro y NO tiene FK a
--     public.usuarios (la supresión sobrevive al borrado y no retiene la fila).
--   - La RPC inserta/actualiza la supresión en la MISMA transacción del
--     borrado. La auditoría registra `supresion_telefono` (true/false).
--   - Si el teléfono del usuario normaliza a E.164, la RPC EXIGE
--     p_telefono_hash (SQLSTATE 22023 si llega NULL): sin supresión se podría
--     reingestar la PII. Solo se admite NULL cuando el teléfono no normaliza.
--   - El worker DEBE consultar esta tabla antes de cada upsert de
--     llamadas/whatsapp y, si el hash del teléfono está presente, forzar
--     `anonimizado=true` (o no persistir PII). La BD no puede calcular el HMAC
--     sin el pepper; por eso el control de reingesta es una obligación del
--     worker (cambio fuera de esta migración).
--
-- C2 — redacción de auditoría sin carreras:
--   - La RPC bloquea las filas hijas (cuidadores, feedback, alertas_bienestar)
--     con FOR UPDATE antes de contarlas/borrarlas. Esto serializa las
--     actualizaciones concurrentes sobre esas entidades.
--   - public.redactar_auditoria_entidad_eliminada() (BEFORE INSERT OR UPDATE
--     en auditoria_admin) comprueba la existencia de la entidad y del
--     usuario_id del snapshot con SELECT ... FOR KEY SHARE. Ese lock es
--     incompatible con el FOR UPDATE/DELETE de la RPC: una inserción
--     concurrente de auditoría espera al commit/rollback del borrado y, si la
--     fila ya no existe, redacta. Cierra la ventana de MVCC de versiones
--     anteriores.
--   - La excepción de la fila del propio borrado
--     (accion='eliminar' AND entidad='usuario') aplica SOLO a TG_OP='INSERT';
--     un UPDATE posterior sí pasa por la redacción si el usuario ya no existe.
--   - public.redactar_auditoria_hijo_eliminado() (AFTER DELETE en las tablas
--     hijas) redacta la auditoría del hijo en el instante del DELETE.
--   - La RPC ejecuta una pasada final de redacción explícita (entidad/
--     entidad_id) y por JSON (antes/despues->>'usuario_id') antes de insertar
--     su fila de auditoría y antes del DELETE del usuario. Juntas cubren:
--       * hijos ya borrados o reasignados antes de esta migración;
--       * acción concurrente que inserta la auditoría antes del DELETE del
--         hijo (la redacta el AFTER DELETE);
--       * acción concurrente que la inserta después (la redacta el BEFORE
--         INSERT de auditoría, con espera por FOR KEY SHARE).
--   - En READ COMMITTED (default de PostgREST) el INSERT concurrente espera y
--     termina redactado. En REPEATABLE READ/SERIALIZABLE puede abortar con
--     serialization_failure y el cliente debe reintentar; nunca conserva el
--     snapshot de una fila borrada. Un ciclo de locks con un borrado/auditoría
--     concurrente de un hijo puede abortar una transacción con
--     deadlock_detected (40P01); el cliente debe reintentar.
--   - El INSERT de auditoría que adquiere FOR KEY SHARE mantiene el lock hasta
--     su commit. Una transacción de auditoría anormalmente larga puede hacer
--     esperar al FOR UPDATE de la RPC; es el precio de cerrar la carrera.
--
-- Por qué NO se usa ON DELETE CASCADE global:
--   1. El orden de borrado es explícito y auditable.
--   2. Permite manejar tablas opcionales (historia_vida, whatsapp_mensajes)
--      sin romper en entornos donde no se aplicaron.
--   3. Evita borrados accidentales en cadena de datos que NO pertenecen al
--      usuario (p. ej. contratantes) y obliga a revisar cualquier FK nueva:
--      si existe una tabla hija no contemplada, la función falla y revierte
--      TODO (señal de que hay que actualizar la política de borrado).
--
-- Dependencias:
--   - 0001_llamadas.sql                  (public.llamadas).
--   - 0002_auditoria_admin.sql           (public.auditoria_admin).
--   - 0005_rls_politicas.sql             (rol admin / RLS; ya aplicado antes).
--   - 0006_normalizar_telefono_e164.sql  (public.normalizar_telefono_e164).
--     Es OBLIGATORIA: la anonimización de filas con usuario_id NULL compara
--     from_number/to_number normalizados contra el teléfono del usuario.
--   - 0007_auditoria_entidad_admin.sql   (CHECK de entidad).
--   - 0010_reportes_auditoria_e_indice_llamadas.sql (CHECK de accion/entidad).
--   - 0009_whatsapp_mensajes.sql         (OPCIONAL: se detecta con to_regclass).
--     Si 0009 se aplica DESPUÉS de 0011, re-ejecutar 0011 para crear la columna
--     y el trigger de WhatsApp.
--
-- Idempotencia: CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS,
-- CREATE OR REPLACE FUNCTION, DROP FUNCTION IF EXISTS,
-- DROP TRIGGER IF EXISTS + CREATE TRIGGER, bloques DO con to_regclass y
-- ALTER FUNCTION ... OWNER TO postgres (re-aplicable).
--
-- Atomicidad: la RPC se ejecuta dentro de una única transacción. Cualquier
-- fallo (validación, supresión, FK, auditoría) revierte todos los DELETE/UPDATE.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. Precondiciones: 0006 aplicada y rol postgres disponible
-- ---------------------------------------------------------------------------
-- La RPC usa normalizar_telefono_e164() para identificar llamadas/mensajes con
-- usuario_id NULL que pertenecen al teléfono del usuario. Sin 0006 fallaría en
-- tiempo de ejecución; mejor fallar aquí de forma explícita.
-- También se exige el rol `postgres` (owner de las funciones SECURITY DEFINER).
-- Si falta, la migración aborta aquí; no hay fallback silencioso.
DO $$
BEGIN
  IF to_regprocedure('public.normalizar_telefono_e164(text)') IS NULL THEN
    RAISE EXCEPTION
      '0011 requiere 0006_normalizar_telefono_e164.sql: falta public.normalizar_telefono_e164(text)';
  END IF;

  -- Requisito de despliegue: las funciones SECURITY DEFINER se fijan a
  -- `postgres`, dueño de las tablas en Supabase. Sin ese rol, los ALTER
  -- FUNCTION del final fallarían; se detecta aquí para un error temprano y
  -- explícito. No se usa un owner alternativo ni se silencia el fallo.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
    RAISE EXCEPTION
      '0011 requiere el rol postgres como owner de las funciones SECURITY DEFINER (requisito de despliegue)';
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 1. Tabla de supresión de teléfonos (C1)
-- ---------------------------------------------------------------------------
-- Solo se almacena el HMAC-SHA256 (hex, minúsculas, 64 caracteres) del teléfono
-- normalizado E.164. No se guarda el número en claro ni se referencia
-- public.usuarios: la supresión debe sobrevivir al DELETE y no puede bloquearlo.
--
-- Contrato del hash:
--   telefono_hash = lower(hex(HMAC-SHA256(
--     key = ANONYMIZATION_PEPPER,
--     msg = normalizar_telefono_e164(telefono)
--   )))
-- El pepper lo aporta el backend (web y worker con el MISMO valor, mínimo 32
-- caracteres). Su rotación exigiría rehash de toda la tabla.
CREATE TABLE IF NOT EXISTS public.telefonos_suprimidos (
  telefono_hash text PRIMARY KEY,
  eliminado_at  timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT telefonos_suprimidos_telefono_hash_formato_check
    CHECK (telefono_hash ~ '^[0-9a-f]{64}$')
);

COMMENT ON TABLE public.telefonos_suprimidos IS
  'Lista de supresión de teléfonos de usuarios eliminados. Guarda un HMAC-SHA256 hex (64) del teléfono normalizado E.164 con ANONYMIZATION_PEPPER; no contiene el teléfono en claro ni FK a usuarios. El worker debe consultarla antes de reingestar llamadas/WhatsApp. RLS fail-closed: service_role solo tiene SELECT; la RPC escribe como owner postgres.';

COMMENT ON COLUMN public.telefonos_suprimidos.telefono_hash IS
  'HMAC-SHA256 en hex minúscula (64 caracteres) del teléfono normalizado E.164. No es reversible sin el pepper; no almacenar el teléfono en claro.';

COMMENT ON COLUMN public.telefonos_suprimidos.eliminado_at IS
  'Última vez que se solicitó la supresión de este teléfono (se actualiza en cada borrado del mismo teléfono).';

COMMENT ON COLUMN public.telefonos_suprimidos.created_at IS
  'Fecha de creación de la fila de supresión. Se conserva en los UPSERT posteriores.';

-- RLS fail-closed: sin políticas, ningún rol sujeto a RLS puede leer/escribir.
-- service_role hace bypass de RLS y recibe SOLO SELECT: el worker únicamente
-- necesita leer la lista. La RPC inserta/actualiza la supresión como owner
-- `postgres` vía SECURITY DEFINER (los privilegios de ownership no dependen de
-- los grants de service_role). El rol `admin` (0005) tampoco debe ver esta
-- lista de hashes.
ALTER TABLE public.telefonos_suprimidos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.telefonos_suprimidos
  FROM PUBLIC, anon, authenticated, admin;

-- Idempotencia: si una versión anterior de 0011 concedió escritura a
-- service_role, se retira antes de volver a conceder únicamente SELECT.
REVOKE ALL ON TABLE public.telefonos_suprimidos
  FROM service_role;

GRANT SELECT ON TABLE public.telefonos_suprimidos
  TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Columna de anonimización en public.llamadas
-- ---------------------------------------------------------------------------
-- El DEFAULT false permite que las filas existentes sigan siendo tratadas como
-- no anonimizadas. En PostgreSQL 11+ añadir una columna con DEFAULT no volátil
-- no reescribe la tabla (solo toma un lock breve de AccessExclusive).
ALTER TABLE public.llamadas
  ADD COLUMN IF NOT EXISTS anonimizado boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.llamadas.anonimizado IS
  'true = fila anonimizada por eliminacion definitiva del usuario; el trigger llamadas_anonimizar fuerza PII a NULL y el worker no puede repoblarla.';

-- ---------------------------------------------------------------------------
-- 3. Columna de anonimización en public.whatsapp_mensajes (si 0009 se aplicó)
-- ---------------------------------------------------------------------------
-- Bloque condicional: la migración debe seguir siendo válida si 0009 no existe.
-- Igual que en `llamadas`, ADD COLUMN con DEFAULT no volátil no reescribe la
-- tabla (lock breve); aplicar en ventana de baja carga si la tabla es grande.
DO $$
BEGIN
  IF to_regclass('public.whatsapp_mensajes') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.whatsapp_mensajes
               ADD COLUMN IF NOT EXISTS anonimizado boolean NOT NULL DEFAULT false';

    EXECUTE $sql$COMMENT ON COLUMN public.whatsapp_mensajes.anonimizado IS
      'true = fila anonimizada por eliminacion definitiva del usuario; el trigger whatsapp_mensajes_anonimizar fuerza PII a NULL y el worker no puede repoblarla.'$sql$;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 4. Trigger anti-repoblación de PII en public.llamadas
-- ---------------------------------------------------------------------------
-- El worker hace UPSERT por twilio_call_sid y NO envía la columna anonimizado.
-- Por tanto, en una fila ya anonimizada:
--   - El INSERT propuesto (antes de detectar el conflicto) tiene
--     anonimizado=false y no se toca.
--   - Al resolverse el ON CONFLICT DO UPDATE, NEW conserva anonimizado=true
--     (la columna no está en el SET) y este trigger BEFORE UPDATE vuelve a
--     anular cualquier PII que el worker intente repoblar.
--
-- La anonimización es irreversible: si la fila ya estaba anonimizada, se
-- fuerza anonimizado=true incluso si un UPDATE intentara volver a false.
CREATE OR REPLACE FUNCTION public.anonimizar_llamadas()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.anonimizado IS TRUE THEN
      NEW.anonimizado := true;
    END IF;
  END IF;

  IF NEW.anonimizado IS TRUE THEN
    NEW.usuario_id := NULL;
    NEW.from_number := NULL;
    NEW.to_number := NULL;
    NEW.elevenlabs_conversation_id := NULL;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.anonimizar_llamadas() IS
  'BEFORE INSERT/UPDATE en public.llamadas: si anonimizado=true anula usuario_id, from_number, to_number y elevenlabs_conversation_id. Impide que el upsert del worker repueble PII y hace irreversible la anonimizacion.';

DROP TRIGGER IF EXISTS llamadas_anonimizar ON public.llamadas;

CREATE TRIGGER llamadas_anonimizar
  BEFORE INSERT OR UPDATE ON public.llamadas
  FOR EACH ROW
  EXECUTE FUNCTION public.anonimizar_llamadas();

COMMENT ON TRIGGER llamadas_anonimizar ON public.llamadas IS
  'Anula PII de llamadas en filas anonimizadas; resiste el upsert del worker por twilio_call_sid (0011).';

-- ---------------------------------------------------------------------------
-- 5. Trigger anti-repoblación de PII en public.whatsapp_mensajes (opcional)
-- ---------------------------------------------------------------------------
-- Mismo razonamiento que en llamadas, con la clave natural `sid` del worker.
-- La función se crea siempre (es inocua sin tabla); el trigger solo si existe
-- la tabla. Si 0009 se aplica después de 0011, re-ejecutar 0011.
CREATE OR REPLACE FUNCTION public.anonimizar_whatsapp_mensajes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.anonimizado IS TRUE THEN
      NEW.anonimizado := true;
    END IF;
  END IF;

  IF NEW.anonimizado IS TRUE THEN
    NEW.usuario_id := NULL;
    NEW.from_number := NULL;
    NEW.to_number := NULL;
    NEW.cuerpo := NULL;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.anonimizar_whatsapp_mensajes() IS
  'BEFORE INSERT/UPDATE en public.whatsapp_mensajes: si anonimizado=true anula usuario_id, from_number, to_number y cuerpo. Impide que el upsert del worker repueble PII y hace irreversible la anonimizacion.';

DO $$
BEGIN
  IF to_regclass('public.whatsapp_mensajes') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS whatsapp_mensajes_anonimizar ON public.whatsapp_mensajes';

    EXECUTE 'CREATE TRIGGER whatsapp_mensajes_anonimizar
               BEFORE INSERT OR UPDATE ON public.whatsapp_mensajes
               FOR EACH ROW
               EXECUTE FUNCTION public.anonimizar_whatsapp_mensajes()';

    EXECUTE $sql$COMMENT ON TRIGGER whatsapp_mensajes_anonimizar ON public.whatsapp_mensajes IS
      'Anula PII de WhatsApp en filas anonimizadas; resiste el upsert del worker por sid (0011).'$sql$;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 6. Índice de apoyo para el borrado/anonimización por usuario
-- ---------------------------------------------------------------------------
-- `llamadas.usuario_id` no tenía índice (0010 dejó ese punto pendiente). La RPC
-- filtra y actualiza por usuario_id; además el DELETE del usuario comprueba la
-- FK. Sin índice, cada borrado hace un seq scan de llamadas.
--
-- Nota operativa: CREATE INDEX (sin CONCURRENTLY) toma un lock de escritura
-- breve sobre `llamadas`. Se usa así para ser compatible con `supabase db push`
-- (CONCURRENTLY no puede ejecutarse dentro de una transacción). Si la tabla ya
-- es grande y hay tráfico, aplicar en ventana de baja carga o crear el índice
-- aparte con CONCURRENTLY antes de esta migración.
--
-- No se crean índices funcionales sobre normalizar_telefono_e164(from/to): el
-- borrado es una operación excepcional y esos índices encarecerían cada upsert
-- del worker. La rama por teléfono solo recorre filas con usuario_id IS NULL.
CREATE INDEX IF NOT EXISTS llamadas_usuario_id_idx
  ON public.llamadas (usuario_id);

-- ---------------------------------------------------------------------------
-- 7. Redacción de auditoría — trigger BEFORE INSERT OR UPDATE (C2)
-- ---------------------------------------------------------------------------
-- Reglas:
--   1. La constancia del propio borrado (accion='eliminar', entidad='usuario')
--      se conserva SOLO en INSERT: solo lleva motivo/conteos/política, sin PII.
--      Un UPDATE posterior de esa fila sí pasa por la redacción.
--   2. entidad='usuario': si el usuario ya no existe, redactar.
--   3. entidad='cuidador'/'feedback'/'alerta': si la entidad ya no existe,
--      redactar.
--   4. Regla genérica: si antes/despues->>'usuario_id' apunta a un usuario
--      inexistente, redactar (cubre hijos ya borrados o reasignados antes de
--      esta migración).
--
-- Concurrencia (C2): las comprobaciones de existencia usan
-- SELECT ... FOR KEY SHARE. Ese lock es incompatible con el FOR UPDATE que la
-- RPC toma sobre el usuario y las filas hijas antes de borrarlas. Si una
-- transacción inserta auditoría mientras la RPC mantiene el lock, el SELECT
-- espera al commit/rollback; si el borrado confirma, la fila ya no existe,
-- FOUND = false y el snapshot se redacta. Así se cierra la ventana de MVCC en
-- la que el INSERT concurrente todavía veía la fila antes del commit.
--
-- Orden de locks: la regla genérica del usuario_id se evalúa ANTES del bloque
-- por entidad para replicar el orden de la RPC (usuario -> hijos). Si el trigger
-- bloqueara primero al hijo y luego al usuario, podría formarse un ciclo con el
-- FOR UPDATE de la RPC y PostgreSQL abortaría una transacción por deadlock.
--
-- Se usa FOUND (no NOT EXISTS) porque el PERFORM ... FOR KEY SHARE devuelve 0
-- filas cuando la transacción bloqueante confirmó el DELETE. En READ COMMITTED
-- (default de PostgREST) el INSERT espera y continúa; en REPEATABLE
-- READ/SERIALIZABLE puede abortar con serialization_failure y el cliente debe
-- reintentar (nunca conserva el snapshot de una fila borrada).
--
-- Todas las comparaciones usan id::text para no castear entidad_id ni valores
-- JSON a uuid (evita errores con datos históricos no-UUID).
--
-- Recursión: este trigger solo modifica NEW. El AFTER DELETE de las tablas
-- hijas actualiza auditoria_admin, lo que dispara este BEFORE UPDATE; como aquí
-- no se escribe en auditoria_admin, no hay recursión.
CREATE OR REPLACE FUNCTION public.redactar_auditoria_entidad_eliminada()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_usuario_id text;
  v_redactar   boolean := false;
BEGIN
  -- La constancia del borrado definitivo no contiene PII y debe preservarse.
  -- La excepción se limita a INSERT: un UPDATE posterior debe redactarse si el
  -- usuario ya no existe.
  IF TG_OP = 'INSERT'
     AND NEW.accion = 'eliminar'
     AND NEW.entidad = 'usuario' THEN
    RETURN NEW;
  END IF;

  v_usuario_id := coalesce(
    NEW.antes->>'usuario_id',
    NEW.despues->>'usuario_id'
  );

  -- Regla genérica por JSON (cualquier entidad, incluida 'contratante',
  -- 'admin' o 'reporte'): si el snapshot referencia un usuario que ya no
  -- existe, no se conserva. Cubre hijos borrados/reasignados antes de 0011.
  --
  -- Se evalúa ANTES de la entidad para respetar el orden de locks de la RPC
  -- (usuario -> hijos). Si se bloqueara primero el hijo y luego el usuario, una
  -- inserción concurrente podría formar un ciclo con el FOR UPDATE de la RPC
  -- (deadlock): el trigger tendría el hijo y esperaría al usuario, mientras la
  -- RPC tendría el usuario y esperaría al hijo.
  IF v_usuario_id IS NOT NULL THEN
    PERFORM 1
       FROM public.usuarios
      WHERE id::text = v_usuario_id
        FOR KEY SHARE;
    IF NOT FOUND THEN
      v_redactar := true;
    END IF;
  END IF;

  IF NEW.entidad = 'usuario' THEN
    PERFORM 1
       FROM public.usuarios
      WHERE id::text = NEW.entidad_id
        FOR KEY SHARE;
    IF NOT FOUND THEN
      v_redactar := true;
    END IF;
  ELSIF NEW.entidad = 'cuidador' THEN
    PERFORM 1
       FROM public.cuidadores
      WHERE id::text = NEW.entidad_id
        FOR KEY SHARE;
    IF NOT FOUND THEN
      v_redactar := true;
    END IF;
  ELSIF NEW.entidad = 'feedback' THEN
    PERFORM 1
       FROM public.feedback
      WHERE id::text = NEW.entidad_id
        FOR KEY SHARE;
    IF NOT FOUND THEN
      v_redactar := true;
    END IF;
  ELSIF NEW.entidad = 'alerta' THEN
    PERFORM 1
       FROM public.alertas_bienestar
      WHERE id::text = NEW.entidad_id
        FOR KEY SHARE;
    IF NOT FOUND THEN
      v_redactar := true;
    END IF;
  END IF;

  IF v_redactar THEN
    NEW.antes := NULL;
    NEW.despues := NULL;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.redactar_auditoria_entidad_eliminada() IS
  'BEFORE INSERT/UPDATE en auditoria_admin: comprueba con FOR KEY SHARE si la entidad o el usuario_id del snapshot existen (espera al DELETE de la RPC) y redacta antes/despues si ya no existen. Conserva en INSERT la fila accion=eliminar/entidad=usuario del propio borrado; un UPDATE posterior sí se redacta. SECURITY DEFINER; no escribe en auditoria_admin (sin recursion).';

DROP TRIGGER IF EXISTS auditoria_admin_redactar_entidad_eliminada
  ON public.auditoria_admin;

CREATE TRIGGER auditoria_admin_redactar_entidad_eliminada
  BEFORE INSERT OR UPDATE ON public.auditoria_admin
  FOR EACH ROW
  EXECUTE FUNCTION public.redactar_auditoria_entidad_eliminada();

COMMENT ON TRIGGER auditoria_admin_redactar_entidad_eliminada
  ON public.auditoria_admin IS
  'Redacta snapshots de entidades/usuarios ya eliminados. Con FOR KEY SHARE espera al DELETE/FOR UPDATE de la RPC y cierra la insercion concurrente de auditoria (0011).';

-- ---------------------------------------------------------------------------
-- 8. Redacción de auditoría — trigger AFTER DELETE en tablas hijas (C2)
-- ---------------------------------------------------------------------------
-- Si la auditoría del hijo se insertó ANTES de su DELETE, el BEFORE INSERT no
-- pudo saber que sería borrado. Este trigger AFTER DELETE la localiza por
-- entidad + entidad_id y anula los snapshots justo después del borrado.
--
-- TG_ARGV[0] identifica la entidad: 'cuidador', 'feedback' o 'alerta'. El
-- UPDATE dispara el BEFORE UPDATE de auditoría, que solo modifica NEW (no hay
-- recursión).
CREATE OR REPLACE FUNCTION public.redactar_auditoria_hijo_eliminado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.auditoria_admin
     SET antes = NULL,
         despues = NULL
   WHERE entidad = TG_ARGV[0]
     AND entidad_id = OLD.id::text;

  RETURN OLD;
END;
$$;

COMMENT ON FUNCTION public.redactar_auditoria_hijo_eliminado() IS
  'AFTER DELETE en cuidadores/feedback/alertas_bienestar: redacta antes/despues de la auditoria del hijo usando TG_ARGV[0] como entidad y OLD.id::text. SECURITY DEFINER; el UPDATE resultante no recursa (el trigger BEFORE solo modifica NEW).';

DROP TRIGGER IF EXISTS cuidadores_redactar_auditoria ON public.cuidadores;
CREATE TRIGGER cuidadores_redactar_auditoria
  AFTER DELETE ON public.cuidadores
  FOR EACH ROW
  EXECUTE FUNCTION public.redactar_auditoria_hijo_eliminado('cuidador');

DROP TRIGGER IF EXISTS feedback_redactar_auditoria ON public.feedback;
CREATE TRIGGER feedback_redactar_auditoria
  AFTER DELETE ON public.feedback
  FOR EACH ROW
  EXECUTE FUNCTION public.redactar_auditoria_hijo_eliminado('feedback');

DROP TRIGGER IF EXISTS alertas_bienestar_redactar_auditoria
  ON public.alertas_bienestar;
CREATE TRIGGER alertas_bienestar_redactar_auditoria
  AFTER DELETE ON public.alertas_bienestar
  FOR EACH ROW
  EXECUTE FUNCTION public.redactar_auditoria_hijo_eliminado('alerta');

COMMENT ON TRIGGER cuidadores_redactar_auditoria ON public.cuidadores IS
  'Redacta la auditoria del cuidador al eliminarlo (0011).';
COMMENT ON TRIGGER feedback_redactar_auditoria ON public.feedback IS
  'Redacta la auditoria del feedback al eliminarlo (0011).';
COMMENT ON TRIGGER alertas_bienestar_redactar_auditoria
  ON public.alertas_bienestar IS
  'Redacta la auditoria de la alerta al eliminarla (0011).';

-- ---------------------------------------------------------------------------
-- 9. RPC de borrado definitivo (firma nueva de 7 parámetros)
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER + search_path vacío + nombres calificados con public.:
--   - La función se ejecuta con los privilegios del owner (postgres), que es
--     dueño de las tablas y no queda sujeto a las políticas RLS de 0005.
--   - El caller solo necesita EXECUTE; se concede únicamente a service_role.
--
-- Se elimina explícitamente la sobrecarga antigua de 5 parámetros para que no
-- quede ejecutable sin registro de supresión. IF EXISTS la hace idempotente y
-- segura si la función nunca existió.
DROP FUNCTION IF EXISTS public.eliminar_usuario_definitivo(uuid, uuid, text, text, inet);

CREATE OR REPLACE FUNCTION public.eliminar_usuario_definitivo(
  p_usuario_id        uuid,
  p_admin_id          uuid,
  p_motivo            text,
  p_confirmacion      text,
  p_telefono_hash     text,
  p_telefono_esperado text,
  p_ip                inet
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_nombre         text;
  v_telefono       text;
  v_motivo         text;

  -- Conteos calculados ANTES de modificar (valores por defecto 0 para las
  -- tablas opcionales si no existen).
  v_memoria        bigint := 0;
  v_recordatorios  bigint := 0;
  v_cuidadores     bigint := 0;
  v_bitacora       bigint := 0;
  v_alertas        bigint := 0;
  v_feedback       bigint := 0;
  v_historia_vida  bigint := 0;
  v_llamadas       bigint := 0;
  v_whatsapp       bigint := 0;

  -- IDs de entidades hijas para redactar sus snapshots de auditoría.
  v_cuidadores_ids text[] := ARRAY[]::text[];
  v_feedback_ids   text[] := ARRAY[]::text[];
  v_alertas_ids    text[] := ARRAY[]::text[];

  v_conteos        jsonb;
  v_antes          jsonb;
BEGIN
  -- -------------------------------------------------------------------------
  -- a) Validaciones de entrada
  -- -------------------------------------------------------------------------
  IF p_usuario_id IS NULL
     OR p_admin_id IS NULL
     OR p_motivo IS NULL
     OR p_confirmacion IS NULL THEN
    RAISE EXCEPTION
      'Parámetros inválidos: p_usuario_id, p_admin_id, p_motivo y p_confirmacion no pueden ser NULL'
      USING ERRCODE = '22023';
  END IF;

  -- El teléfono esperado es obligatorio: evita registrar una supresión con un
  -- teléfono obsoleto si el usuario cambió de número entre la previsualización
  -- y la confirmación.
  IF p_telefono_esperado IS NULL
     OR btrim(p_telefono_esperado) = '' THEN
    RAISE EXCEPTION
      'p_telefono_esperado no puede ser NULL ni estar vacío'
      USING ERRCODE = '22023';
  END IF;

  -- El hash es opcional en la entrada (NULL si el teléfono no es
  -- normalizable), pero si se envía debe ser un HMAC-SHA256 en hexadecimal
  -- minúscula. Más abajo (sección e) se exige cuando el teléfono del usuario
  -- normaliza a E.164.
  IF p_telefono_hash IS NOT NULL
     AND p_telefono_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION
      'p_telefono_hash debe ser un HMAC-SHA256 en hexadecimal minúscula de 64 caracteres'
      USING ERRCODE = '22023';
  END IF;

  v_motivo := btrim(p_motivo);

  IF char_length(v_motivo) < 5 OR char_length(v_motivo) > 500 THEN
    RAISE EXCEPTION
      'El motivo debe tener entre 5 y 500 caracteres después de recortar espacios (recibido: %)',
      char_length(v_motivo)
      USING ERRCODE = '22023';
  END IF;

  IF btrim(p_confirmacion) = '' THEN
    RAISE EXCEPTION 'La confirmación no puede estar vacía'
      USING ERRCODE = '22023';
  END IF;

  -- -------------------------------------------------------------------------
  -- b) Bloquear la fila del usuario (serializa contra sync/updates concurrentes)
  -- -------------------------------------------------------------------------
  SELECT u.nombre, u.telefono_whatsapp
    INTO v_nombre, v_telefono
    FROM public.usuarios AS u
   WHERE u.id = p_usuario_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe el usuario con id %', p_usuario_id
      USING ERRCODE = 'P0002';
  END IF;

  -- -------------------------------------------------------------------------
  -- c) Confirmación: nombre exacto, sin distinguir mayúsculas ni espacios
  -- -------------------------------------------------------------------------
  IF v_nombre IS NULL
     OR lower(btrim(p_confirmacion)) <> lower(btrim(v_nombre)) THEN
    RAISE EXCEPTION 'La confirmación no coincide con el nombre del usuario'
      USING ERRCODE = 'P0001';
  END IF;

  -- -------------------------------------------------------------------------
  -- d) Teléfono: debe coincidir con el valor actual del usuario
  -- -------------------------------------------------------------------------
  -- Si el teléfono cambió entre la previsualización y la confirmación, se
  -- aborta antes de insertar la supresión. Así no se registra un hash de un
  -- número obsoleto ni se anonimizan filas del número nuevo por error.
  IF v_telefono IS NULL
     OR btrim(p_telefono_esperado) <> btrim(v_telefono) THEN
    RAISE EXCEPTION
      'El teléfono del usuario cambió; recarga el detalle e inténtalo de nuevo.'
      USING ERRCODE = 'P0001';
  END IF;

  -- -------------------------------------------------------------------------
  -- e) Guarda de hash obligatorio cuando el teléfono es normalizable (C1)
  -- -------------------------------------------------------------------------
  -- Si el teléfono normaliza a E.164, el backend debía poder calcular el
  -- HMAC-SHA256. Omitirlo dejaría la supresión sin registrar y permitiría
  -- reingestar PII: es un error, no un caso degradado. Si NO normaliza, no
  -- existe supresión posible y se permite p_telefono_hash NULL.
  IF public.normalizar_telefono_e164(v_telefono) IS NOT NULL
     AND p_telefono_hash IS NULL THEN
    RAISE EXCEPTION
      'El teléfono del usuario es normalizable; se requiere p_telefono_hash para registrar la supresión'
      USING ERRCODE = '22023';
  END IF;

  -- -------------------------------------------------------------------------
  -- f) Supresión del teléfono (C1) — parte de la misma transacción
  -- -------------------------------------------------------------------------
  -- La RPC escribe como owner postgres (SECURITY DEFINER), por lo que no
  -- depende de los grants de service_role sobre esta tabla. p_telefono_hash
  -- solo puede ser NULL cuando el teléfono no normaliza (guarda anterior).
  IF p_telefono_hash IS NOT NULL THEN
    INSERT INTO public.telefonos_suprimidos (telefono_hash, eliminado_at)
    VALUES (p_telefono_hash, now())
    ON CONFLICT (telefono_hash) DO UPDATE
      SET eliminado_at = excluded.eliminado_at;
  END IF;

  -- -------------------------------------------------------------------------
  -- g) Bloquear filas hijas antes de contarlas/eliminarlas (C2)
  -- -------------------------------------------------------------------------
  -- Serializa actualizaciones concurrentes sobre estas entidades mientras la
  -- RPC cuenta, redacta y borra. Sin estos locks, una acción concurrente podía
  -- insertar una auditoría con PII entre la redacción y el DELETE.
  PERFORM 1 FROM public.cuidadores
   WHERE usuario_id = p_usuario_id
     FOR UPDATE;

  PERFORM 1 FROM public.feedback
   WHERE usuario_id = p_usuario_id
     FOR UPDATE;

  PERFORM 1 FROM public.alertas_bienestar
   WHERE usuario_id = p_usuario_id
     FOR UPDATE;

  -- -------------------------------------------------------------------------
  -- h) Conteos ANTES de modificar + IDs para redactar auditoría
  -- -------------------------------------------------------------------------
  SELECT count(*) INTO v_memoria
    FROM public.memoria_usuario
   WHERE usuario_id = p_usuario_id;

  SELECT count(*) INTO v_recordatorios
    FROM public.recordatorios
   WHERE usuario_id = p_usuario_id;

  SELECT count(*), coalesce(array_agg(id::text), ARRAY[]::text[])
    INTO v_cuidadores, v_cuidadores_ids
    FROM public.cuidadores
   WHERE usuario_id = p_usuario_id;

  SELECT count(*) INTO v_bitacora
    FROM public.bitacora
   WHERE usuario_id = p_usuario_id;

  SELECT count(*), coalesce(array_agg(id::text), ARRAY[]::text[])
    INTO v_alertas, v_alertas_ids
    FROM public.alertas_bienestar
   WHERE usuario_id = p_usuario_id;

  SELECT count(*), coalesce(array_agg(id::text), ARRAY[]::text[])
    INTO v_feedback, v_feedback_ids
    FROM public.feedback
   WHERE usuario_id = p_usuario_id;

  -- La anonimización cubre:
  --   a) filas ligadas al usuario;
  --   b) filas NO ligadas (usuario_id IS NULL) cuyo from/to normalizado
  --      coincide con el teléfono del usuario.
  -- No toca filas ligadas a OTRO usuario con el mismo teléfono.
  SELECT count(*) INTO v_llamadas
    FROM public.llamadas
   WHERE usuario_id = p_usuario_id
      OR (
           usuario_id IS NULL
           AND (
             public.normalizar_telefono_e164(from_number)
               = public.normalizar_telefono_e164(v_telefono)
             OR public.normalizar_telefono_e164(to_number)
               = public.normalizar_telefono_e164(v_telefono)
           )
         );

  -- Tabla opcional: SQL dinámico con nombre de tabla fijo (sin input de
  -- usuario) y parámetros vía USING.
  IF to_regclass('public.historia_vida') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.historia_vida WHERE usuario_id = $1'
      INTO v_historia_vida
      USING p_usuario_id;
  END IF;

  IF to_regclass('public.whatsapp_mensajes') IS NOT NULL THEN
    EXECUTE 'SELECT count(*)
               FROM public.whatsapp_mensajes
              WHERE usuario_id = $1
                 OR (
                      usuario_id IS NULL
                      AND (
                        public.normalizar_telefono_e164(from_number)
                          = public.normalizar_telefono_e164($2)
                        OR public.normalizar_telefono_e164(to_number)
                          = public.normalizar_telefono_e164($2)
                      )
                    )'
      INTO v_whatsapp
      USING p_usuario_id, v_telefono;
  END IF;

  v_conteos := jsonb_build_object(
    'memoria',            v_memoria,
    'recordatorios',      v_recordatorios,
    'cuidadores',         v_cuidadores,
    'bitacora',           v_bitacora,
    'alertas',            v_alertas,
    'feedback',           v_feedback,
    'historia_vida',      v_historia_vida,
    'llamadas',           v_llamadas,
    'whatsapp_mensajes',  v_whatsapp
  );

  -- -------------------------------------------------------------------------
  -- i) Borrado de datos del perfil/salud/conversación, en orden explícito
  -- -------------------------------------------------------------------------
  -- Si aparece una FK no contemplada, el DELETE falla y la transacción
  -- revierte TODO. No hay CASCADE global por diseño.
  --
  -- Los AFTER DELETE de cuidadores/feedback/alertas_bienestar redactan en este
  -- momento la auditoría de los hijos que existían.
  IF to_regclass('public.historia_vida') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.historia_vida WHERE usuario_id = $1'
      USING p_usuario_id;
  END IF;

  DELETE FROM public.memoria_usuario   WHERE usuario_id = p_usuario_id;
  DELETE FROM public.recordatorios     WHERE usuario_id = p_usuario_id;
  DELETE FROM public.bitacora          WHERE usuario_id = p_usuario_id;
  DELETE FROM public.alertas_bienestar WHERE usuario_id = p_usuario_id;
  DELETE FROM public.feedback          WHERE usuario_id = p_usuario_id;
  DELETE FROM public.cuidadores        WHERE usuario_id = p_usuario_id;

  -- -------------------------------------------------------------------------
  -- j) Anonimizar historial (los triggers anulan las columnas PII)
  -- -------------------------------------------------------------------------
  -- Misma condición que los conteos: usuario_id o teléfono normalizado para
  -- filas no ligadas. Las filas ligadas a otro usuario no se tocan.
  UPDATE public.llamadas
     SET anonimizado = true
   WHERE usuario_id = p_usuario_id
      OR (
           usuario_id IS NULL
           AND (
             public.normalizar_telefono_e164(from_number)
               = public.normalizar_telefono_e164(v_telefono)
             OR public.normalizar_telefono_e164(to_number)
               = public.normalizar_telefono_e164(v_telefono)
           )
         );

  IF to_regclass('public.whatsapp_mensajes') IS NOT NULL THEN
    EXECUTE 'UPDATE public.whatsapp_mensajes
                SET anonimizado = true
              WHERE usuario_id = $1
                 OR (
                      usuario_id IS NULL
                      AND (
                        public.normalizar_telefono_e164(from_number)
                          = public.normalizar_telefono_e164($2)
                        OR public.normalizar_telefono_e164(to_number)
                          = public.normalizar_telefono_e164($2)
                      )
                    )'
      USING p_usuario_id, v_telefono;
  END IF;

  -- -------------------------------------------------------------------------
  -- k) Pasada final de redacción de auditoría (C2)
  -- -------------------------------------------------------------------------
  -- Se ejecuta ANTES de insertar la fila nueva y ANTES del DELETE del usuario.
  -- 1) Redacción explícita por entidad/entidad_id (IDs capturados arriba).
  UPDATE public.auditoria_admin
     SET antes = NULL,
         despues = NULL
   WHERE entidad = 'usuario'
     AND entidad_id = p_usuario_id::text;

  IF cardinality(v_cuidadores_ids) > 0 THEN
    UPDATE public.auditoria_admin
       SET antes = NULL,
           despues = NULL
     WHERE entidad = 'cuidador'
       AND entidad_id = ANY (v_cuidadores_ids);
  END IF;

  IF cardinality(v_feedback_ids) > 0 THEN
    UPDATE public.auditoria_admin
       SET antes = NULL,
           despues = NULL
     WHERE entidad = 'feedback'
       AND entidad_id = ANY (v_feedback_ids);
  END IF;

  IF cardinality(v_alertas_ids) > 0 THEN
    UPDATE public.auditoria_admin
       SET antes = NULL,
           despues = NULL
     WHERE entidad = 'alerta'
       AND entidad_id = ANY (v_alertas_ids);
  END IF;

  -- 2) Redacción por JSON: cubre snapshots de hijos ya borrados/reasignados
  --    antes de esta migración (su entidad_id ya no se puede descubrir por
  --    usuario_id). Solo se comparan claves de primer nivel.
  UPDATE public.auditoria_admin
     SET antes = NULL,
         despues = NULL
   WHERE antes->>'usuario_id' = p_usuario_id::text
      OR despues->>'usuario_id' = p_usuario_id::text;

  -- -------------------------------------------------------------------------
  -- l) Auditoría del borrado (sin PII), ANTES del DELETE del usuario
  -- -------------------------------------------------------------------------
  -- Se inserta antes del DELETE para que el trigger de auditoría no redacte
  -- esta fila (además, el trigger la exceptúa explícitamente). Solo contiene
  -- motivo, conteos, el booleano de supresión y la política.
  v_antes := jsonb_build_object(
    'motivo',               v_motivo,
    'conteos',              v_conteos,
    'supresion_telefono',   (p_telefono_hash IS NOT NULL),
    'politica',             'datos_personales_eliminados_historial_anonimizado_auditoria_redactada'
  );

  INSERT INTO public.auditoria_admin (
    admin_id,
    accion,
    entidad,
    entidad_id,
    antes,
    despues,
    ip
  ) VALUES (
    p_admin_id,
    'eliminar',
    'usuario',
    p_usuario_id::text,
    v_antes,
    NULL,
    p_ip
  );

  -- -------------------------------------------------------------------------
  -- m) Eliminar el perfil — ÚLTIMO paso de datos
  -- -------------------------------------------------------------------------
  DELETE FROM public.usuarios WHERE id = p_usuario_id;

  -- -------------------------------------------------------------------------
  -- n) Resultado
  -- -------------------------------------------------------------------------
  RETURN jsonb_build_object(
    'id',      p_usuario_id,
    'conteos', v_conteos
  );
END;
$$;

COMMENT ON FUNCTION public.eliminar_usuario_definitivo(uuid, uuid, text, text, text, text, inet) IS
  'Borra definitivamente un usuario de public.usuarios: valida nombre/telefono, exige hash de supresion cuando el telefono normaliza, registra la supresion del telefono (hash HMAC), elimina perfil/salud/conversacion, anonimiza llamadas y whatsapp_mensajes por usuario_id o telefono normalizado (incluye filas usuario_id NULL), redacta snapshots de auditoria e inserta una fila de auditoria sin PII. SECURITY DEFINER; solo service_role. No toca auth.users ni contratantes.';

-- ---------------------------------------------------------------------------
-- 10. Owner de las funciones SECURITY DEFINER
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER ejecuta con los privilegios del owner. En Supabase el rol
-- `postgres` es dueño de las tablas y, por ownership, no queda sujeto a las
-- políticas RLS de 0005. Fijar el owner de forma explícita evita que la función
-- herede el rol de quien aplica la migración (que sí podría estar sujeto a RLS).
--
-- Requisito de despliegue: el rol `postgres` debe existir (se valida en la
-- sección 0) y el rol que aplica la migración debe poder cederle el ownership.
-- Si no hay permiso, ALTER FUNCTION falla de forma visible; NO se silencia con
-- un bloque DO ni se usa un owner alternativo. Un fallo aquí es un bloqueante
-- de despliegue.
--
-- Se ejecuta después de todos los CREATE OR REPLACE (idempotente en re-ejecución).
ALTER FUNCTION public.eliminar_usuario_definitivo(
  uuid, uuid, text, text, text, text, inet
) OWNER TO postgres;

ALTER FUNCTION public.redactar_auditoria_entidad_eliminada()
  OWNER TO postgres;

ALTER FUNCTION public.redactar_auditoria_hijo_eliminado()
  OWNER TO postgres;

-- ---------------------------------------------------------------------------
-- 11. Privilegios de la RPC: solo service_role
-- ---------------------------------------------------------------------------
-- Por defecto toda función nueva se concede a PUBLIC. Se revoca explícitamente
-- y se concede únicamente a service_role (el dashboard). No se concede a
-- authenticated ni al rol admin de 0005. El owner `postgres` conserva sus
-- privilegios de ownership; esto solo limita quién puede invocar la función.
REVOKE ALL ON FUNCTION public.eliminar_usuario_definitivo(
  uuid, uuid, text, text, text, text, inet
) FROM PUBLIC, anon, authenticated, admin;

GRANT EXECUTE ON FUNCTION public.eliminar_usuario_definitivo(
  uuid, uuid, text, text, text, text, inet
) TO service_role;

-- ---------------------------------------------------------------------------
-- Verificación sugerida tras aplicar (SQL Editor):
--
--   -- Firma vigente: solo debe existir la de 7 parámetros.
--   SELECT p.oid::regprocedure AS firma
--     FROM pg_proc p
--     JOIN pg_namespace n ON n.oid = p.pronamespace
--    WHERE n.nspname = 'public'
--      AND p.proname = 'eliminar_usuario_definitivo';
--
--   -- La sobrecarga antigua de 5 parámetros no debe existir.
--   SELECT to_regprocedure(
--     'public.eliminar_usuario_definitivo(uuid,uuid,text,text,inet)'
--   ) IS NULL AS firma_antigua_ausente;
--   -- Esperado: t.
--
--   -- Privilegios de la firma nueva (esperado: f, f, f, t).
--   -- PUBLIC se revoca en la migración; para inspeccionar su ACL usa proacl.
--   SELECT
--     has_function_privilege('anon',          'public.eliminar_usuario_definitivo(uuid,uuid,text,text,text,text,inet)', 'EXECUTE') AS anon,
--     has_function_privilege('authenticated', 'public.eliminar_usuario_definitivo(uuid,uuid,text,text,text,text,inet)', 'EXECUTE') AS authenticated,
--     has_function_privilege('admin',         'public.eliminar_usuario_definitivo(uuid,uuid,text,text,text,text,inet)', 'EXECUTE') AS admin,
--     has_function_privilege('service_role',  'public.eliminar_usuario_definitivo(uuid,uuid,text,text,text,text,inet)', 'EXECUTE') AS service_role;
--
--   -- Owner de las funciones SECURITY DEFINER (esperado: postgres en las 3).
--   SELECT p.oid::regprocedure AS firma,
--          pg_get_userbyid(p.proowner) AS owner
--     FROM pg_proc p
--     JOIN pg_namespace n ON n.oid = p.pronamespace
--    WHERE n.nspname = 'public'
--      AND p.prokind = 'f'
--      AND p.proname IN (
--        'eliminar_usuario_definitivo',
--        'redactar_auditoria_entidad_eliminada',
--        'redactar_auditoria_hijo_eliminado'
--      )
--    ORDER BY 1;
--
--   -- Guarda de hash: con un teléfono normalizable, p_telefono_hash NULL
--   -- debe fallar con SQLSTATE 22023 (procedimiento en README §10.3, Paso 4).
--
--   -- Supresión: RLS activo, sin políticas, solo SELECT para service_role.
--   SELECT relrowsecurity
--     FROM pg_class
--    WHERE oid = 'public.telefonos_suprimidos'::regclass;
--   -- Esperado: t.
--
--   SELECT count(*) AS politicas
--     FROM pg_policies
--    WHERE schemaname = 'public'
--      AND tablename = 'telefonos_suprimidos';
--   -- Esperado: 0.
--
--   SELECT
--     has_table_privilege('anon',          'public.telefonos_suprimidos', 'SELECT') AS anon_select,
--     has_table_privilege('authenticated', 'public.telefonos_suprimidos', 'SELECT') AS authenticated_select,
--     has_table_privilege('admin',         'public.telefonos_suprimidos', 'SELECT') AS admin_select,
--     has_table_privilege('service_role',  'public.telefonos_suprimidos', 'SELECT') AS service_role_select,
--     has_table_privilege('service_role',  'public.telefonos_suprimidos', 'INSERT') AS service_role_insert,
--     has_table_privilege('service_role',  'public.telefonos_suprimidos', 'UPDATE') AS service_role_update,
--     has_table_privilege('service_role',  'public.telefonos_suprimidos', 'DELETE') AS service_role_delete;
--   -- Esperado: f, f, f, t, f, f, f.
--
--   -- Triggers de anonimización y redacción.
--   SELECT c.relname AS tabla, t.tgname AS trigger_name
--     FROM pg_trigger t
--     JOIN pg_class c ON c.oid = t.tgrelid
--     JOIN pg_namespace n ON n.oid = c.relnamespace
--    WHERE n.nspname = 'public'
--      AND t.tgname IN (
--        'llamadas_anonimizar',
--        'whatsapp_mensajes_anonimizar',
--        'auditoria_admin_redactar_entidad_eliminada',
--        'cuidadores_redactar_auditoria',
--        'feedback_redactar_auditoria',
--        'alertas_bienestar_redactar_auditoria'
--      )
--      AND NOT t.tgisinternal
--    ORDER BY 1, 2;
--
-- Verificación funcional completa (conteos, fila no ligada con el teléfono,
-- supresión, guarda de hash, redacción de auditoría antes/después del borrado
-- de un hijo, concurrencia con FOR KEY SHARE, atomicidad e idempotencia) en
-- supabase/README.md, sección 10.3.
-- ---------------------------------------------------------------------------
