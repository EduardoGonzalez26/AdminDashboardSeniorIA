-- =============================================================================
-- 0005_rls_politicas.sql
-- -----------------------------------------------------------------------------
-- RLS de "defensa en profundidad" para el rol `admin`.
--
-- El acceso REAL del dashboard es por `service_role` (que hace BYPASS de RLS),
-- por lo que estas políticas NO afectan al flujo principal. Son una segunda
-- línea de defensa, pensada para el día en que se exponga una vía con llaves
-- anon/authenticated. Diseño FAIL-CLOSED: no se crea ninguna política abierta
-- para `anon`/`authenticated`; sólo se otorga acceso al rol `admin`.
--
-- Lectura   : SELECT para todas las tablas principales.
-- Escritura : SELECT/INSERT/UPDATE/DELETE sólo para las tablas que el dashboard
--             modifica (usuarios, cuidadores, contratantes, feedback,
--             alertas_bienestar, auditoria_admin).
--
-- NOTA PRE-APLICACIÓN: habilitar RLS no afecta a service_role, pero sí bloquea
-- cualquier cliente que use llaves anon/authenticated contra estas tablas.
-- Confirma que no existen (o audítalos) antes de aplicar en producción.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Rol `admin` (rol de grupo, sin login)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'admin') THEN
    CREATE ROLE admin NOLOGIN;
  END IF;
END
$$;

-- Permite que `authenticator` (PostgREST) pueda asumir el rol `admin` cuando el
-- JWT así lo indique (rol = 'admin'). Sin esto, PostgREST no puede cambiar al rol.
GRANT admin TO authenticator;

-- Acceso al esquema `public`.
GRANT USAGE ON SCHEMA public TO admin;

-- ---------------------------------------------------------------------------
-- 2) Tablas con LECTURA + ESCRITURA (el dashboard las modifica)
-- ---------------------------------------------------------------------------

-- usuarios
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.usuarios TO admin;
DROP POLICY IF EXISTS "admin_all_usuarios" ON public.usuarios;
CREATE POLICY "admin_all_usuarios" ON public.usuarios FOR ALL TO admin USING (true) WITH CHECK (true);

-- cuidadores
ALTER TABLE public.cuidadores ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cuidadores TO admin;
DROP POLICY IF EXISTS "admin_all_cuidadores" ON public.cuidadores;
CREATE POLICY "admin_all_cuidadores" ON public.cuidadores FOR ALL TO admin USING (true) WITH CHECK (true);

-- contratantes
ALTER TABLE public.contratantes ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contratantes TO admin;
DROP POLICY IF EXISTS "admin_all_contratantes" ON public.contratantes;
CREATE POLICY "admin_all_contratantes" ON public.contratantes FOR ALL TO admin USING (true) WITH CHECK (true);

-- feedback
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feedback TO admin;
DROP POLICY IF EXISTS "admin_all_feedback" ON public.feedback;
CREATE POLICY "admin_all_feedback" ON public.feedback FOR ALL TO admin USING (true) WITH CHECK (true);

-- alertas_bienestar
ALTER TABLE public.alertas_bienestar ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alertas_bienestar TO admin;
DROP POLICY IF EXISTS "admin_all_alertas_bienestar" ON public.alertas_bienestar;
CREATE POLICY "admin_all_alertas_bienestar" ON public.alertas_bienestar FOR ALL TO admin USING (true) WITH CHECK (true);

-- auditoria_admin (también se le da SELECT: el módulo "Auditoría" debe leerla)
ALTER TABLE public.auditoria_admin ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auditoria_admin TO admin;
DROP POLICY IF EXISTS "admin_all_auditoria_admin" ON public.auditoria_admin;
CREATE POLICY "admin_all_auditoria_admin" ON public.auditoria_admin FOR ALL TO admin USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 3) Tablas con SOLO LECTURA
-- ---------------------------------------------------------------------------

-- recordatorios
ALTER TABLE public.recordatorios ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.recordatorios TO admin;
DROP POLICY IF EXISTS "admin_read_recordatorios" ON public.recordatorios;
CREATE POLICY "admin_read_recordatorios" ON public.recordatorios FOR SELECT TO admin USING (true);

-- memoria_usuario
ALTER TABLE public.memoria_usuario ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.memoria_usuario TO admin;
DROP POLICY IF EXISTS "admin_read_memoria_usuario" ON public.memoria_usuario;
CREATE POLICY "admin_read_memoria_usuario" ON public.memoria_usuario FOR SELECT TO admin USING (true);

-- bitacora
ALTER TABLE public.bitacora ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.bitacora TO admin;
DROP POLICY IF EXISTS "admin_read_bitacora" ON public.bitacora;
CREATE POLICY "admin_read_bitacora" ON public.bitacora FOR SELECT TO admin USING (true);

-- historial_creditos
ALTER TABLE public.historial_creditos ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.historial_creditos TO admin;
DROP POLICY IF EXISTS "admin_read_historial_creditos" ON public.historial_creditos;
CREATE POLICY "admin_read_historial_creditos" ON public.historial_creditos FOR SELECT TO admin USING (true);

-- logs
ALTER TABLE public.logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.logs TO admin;
DROP POLICY IF EXISTS "admin_read_logs" ON public.logs;
CREATE POLICY "admin_read_logs" ON public.logs FOR SELECT TO admin USING (true);

-- llamadas
ALTER TABLE public.llamadas ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.llamadas TO admin;
DROP POLICY IF EXISTS "admin_read_llamadas" ON public.llamadas;
CREATE POLICY "admin_read_llamadas" ON public.llamadas FOR SELECT TO admin USING (true);

-- ---------------------------------------------------------------------------
-- Nota: `historia_vida` NO se incluye (no está en la lista de lectura del plan).
-- Si el dashboard necesita leerla más adelante, replicar el patrón de solo lectura.
-- ---------------------------------------------------------------------------
