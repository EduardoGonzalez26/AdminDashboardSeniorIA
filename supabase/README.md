# Supabase — Migraciones del Dashboard Senior-IA

Esquema, índices, purga, políticas RLS y utilidades para el **dashboard de
administración** de Senior-IA. Corresponde a los puntos 5b/5c, 6, 10 y 11 de
`PLAN-DASHBOARD-ADMIN.md`.

> **Importante** — el esquema base (usuarios, cuidadores, recordatorios,
> memoria_usuario, bitacora, alertas_bienestar, feedback, historial_creditos,
> logs, contratantes, historia_vida) **ya existe** y está documentado en `DB.md`
> (solo de contexto, **no** debe ejecutarse tal cual). Estas migraciones son
> **aditivas** sobre ese esquema.

---

## 1. Estructura y orden de aplicación

Las migraciones son numeradas y deben aplicarse **en orden**:

| Archivo | Qué hace | Depende de |
|---|---|---|
| `0001_llamadas.sql` | Crea `public.llamadas` + índice único `twilio_call_sid` | `public.usuarios` (existente) |
| `0002_auditoria_admin.sql` | Crea `public.auditoria_admin` + 2 índices | `auth.users` (Supabase) |
| `0003_logs_indexes.sql` | Índices faltantes en `public.logs` | `public.logs` (existente) |
| `0004_pg_cron_purga_logs.sql` | `pg_cron` + purga 72h de `logs` | `public.logs` |
| `0005_rls_politicas.sql` | Rol `admin` + RLS fail-closed | todas las tablas (0001/0002 incluidas) |
| `0006_normalizar_telefono_e164.sql` | Función E.164 para el join de llamadas | — (independiente) |
| `0007_auditoria_entidad_admin.sql` | Amplía el `CHECK` de `entidad` de `auditoria_admin` con `'admin'` | `0002_auditoria_admin.sql` |
| `0008_column_encryption.sql` | Cifrado TCE (pgsodium + Vault) de columnas sensibles | `pgsodium`/`vault` (Supabase) |
| `0009_whatsapp_mensajes.sql` | Crea `public.whatsapp_mensajes` + índices + RLS + purga 180d | `public.usuarios` (existente), rol `admin` (0005), `pg_cron` (0004) |
| `0010_reportes_auditoria_e_indice_llamadas.sql` | Amplía los `CHECK` de `accion` (`'exportar'`) y `entidad` (`'reporte'`) de `auditoria_admin` + índice `llamadas (fecha_inicio DESC)` | `0001_llamadas.sql`, `0002_auditoria_admin.sql`, `0007_auditoria_entidad_admin.sql` |

## 2. Cómo aplicar

### Opción A — Supabase CLI (recomendada para CI/local)

```bash
# Requiere el proyecto vinculado (supabase login / supabase link)
supabase db push
# o, contra una BD remota:
supabase db push --db-url "$DATABASE_URL"
```

### Opción B — SQL Editor de Supabase

1. Abrir **Dashboard → SQL Editor**.
2. Ejecutar cada archivo en orden (0001 → 0010), o pegarlos en una sola sesión
   respetando el orden.
3. Para `0004` puede ser necesario que la extensión `pg_cron` esté habilitada
   (ver §5).

Todas las migraciones son **idempotentes** (`CREATE ... IF NOT EXISTS`,
`CREATE INDEX IF NOT EXISTS`, `DROP POLICY IF EXISTS` + `CREATE POLICY`, y
`cron.schedule` con nombre hace *upsert*). Pueden re-ejecutarse sin efectos
secundarios.

---

## 3. Resumen de cada migración

- **0001 — `llamadas`**: historial de llamadas (Twilio + ElevenLabs).
  `twilio_call_sid` es `UNIQUE` (clave natural del *upsert* del worker de sync).
  Se agregan `CHECK` sobre los enums de texto (`direccion`, `tipo_llamada`,
  `estado`) para integridad de datos.
- **0002 — `auditoria_admin`**: trazabilidad de acciones de admin. `admin_id`
  referencia `auth.users(id)`. `CHECK` sobre `accion` y `entidad`. Índices
  `(created_at DESC)` y `(entidad)`.
- **0003 — índices de `logs`**: `logs_created_at_idx (created_at DESC)`,
  `logs_servicio_idx (servicio)`, `logs_nivel_idx (nivel)`.
- **0004 — purga 72h**: habilita `pg_cron` y programa `purga-logs` cada hora
  (`0 * * * *`) borrando `logs` con más de 72h.
- **0005 — RLS**: crea el rol `admin`, lo concede a `authenticator`, otorga
  privilegios de tabla y políticas RLS fail-closed (detalle en §4).
- **0006 — E.164**: función `normalizar_telefono_e164(text)` inmutable (detalle
  en §6).
- **0007 — entidad `admin`**: reemplaza el `CHECK` de `entidad` de
  `auditoria_admin` para incluir `'admin'` junto a los valores existentes
  (`usuario`, `cuidador`, `feedback`, `alerta`, `contratante`). Localiza el
  constraint por catálogo (idempotente, sin asumir el nombre auto-generado).
- **0008 — cifrado a nivel de columna**: cifra `memoria_usuario.contenido`,
  `alertas_bienestar.mensaje` e `historia_vida.contenido` con pgsodium + Vault
  (TCE). Detalle, gestión de claves, rotación y fallback en §9.
- **0009 — `whatsapp_mensajes`**: historial de mensajes de WhatsApp (Twilio).
  `sid` es `UNIQUE` (clave natural del *upsert* del worker de sync). Se liga a
  `usuarios` por teléfono normalizado a E.164 (mismo patrón que `llamadas`).
  Incluye 4 índices (por `usuario_id`, `fecha_envio DESC`, `created_at DESC` y
  compuesto `usuario_id + fecha_envio DESC`), RLS de solo lectura al rol `admin`
  y purga `pg_cron` con retención de 180 días (LFPDPPP).
- **0010 — reportes (auditoría + índice)**: amplía los `CHECK` de `accion`
  (agrega `'exportar'`) y `entidad` (agrega `'reporte'`) de `auditoria_admin`
  para el módulo "Reportes", con la misma técnica idempotente por catálogo de
  `0007` (drop del CHECK por columna + `ADD CONSTRAINT` con nombre explícito).
  Además crea `llamadas_fecha_inicio_idx (fecha_inicio DESC)` para las consultas
  por rango de fecha (recomendado desde `0001`). No modifica RLS (el insert de
  auditoría lo hace `service_role`).

---

## 4. Rol `admin` y políticas RLS

### Qué se crea

- Rol Postgres `admin` (`NOLOGIN`), rol de grupo.
- `GRANT admin TO authenticator` → permite que PostgREST **asuma** el rol `admin`
  cuando el JWT lo indique.
- Políticas RLS **fail-closed** (solo `TO admin`; nada para `anon`/`authenticated`):

| Alcance | Tablas |
|---|---|
| Lectura + Escritura (`FOR ALL`) | `usuarios`, `cuidadores`, `contratantes`, `feedback`, `alertas_bienestar`, `auditoria_admin` |
| Solo lectura (`FOR SELECT`) | `recordatorios`, `memoria_usuario`, `bitacora`, `historial_creditos`, `logs`, `llamadas`, `whatsapp_mensajes` |

`historia_vida` se dejó **fuera** a propósito (no está en la lista de lectura del
plan). Si se necesita, replicar el patrón de solo lectura.

### Por qué no afecta al dashboard

El dashboard accede por **`service_role`**, que hace *bypass* de RLS. Estas
políticas son defensa en profundidad: si algún día se expone una vía con llaves
`anon`/`authenticated`, por defecto **no verán nada** (fail-closed).

### Cómo se otorga el rol `admin` a un usuario

Hay dos mecanismos complementarios:

#### a) Vía Supabase Auth (recomendado, coincide con el plan)

El plan valida el rol en el servidor con el claim `app_metadata`. Para que además
la RLS funcione por PostgREST, hay que **mapear** ese claim al rol de Postgres.
La forma oficial es un **Custom Access Token Hook**:

```sql
-- Hook (pegar en Dashboard > Authentication > Hooks, tipo "Custom Access Token").
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
as $$
declare
  claims jsonb := event -> 'claims';
  is_admin boolean := false;
begin
  -- Decisión de admin: app_metadata.role = 'admin'
  is_admin := coalesce(claims -> 'app_metadata' ->> 'role', '') = 'admin';

  if is_admin then
    claims := jsonb_set(claims, '{role}', to_jsonb('admin'::text));
  end if;

  return jsonb_set(event, '{claims}', claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from anon, authenticated, public;
```

> El claim `role` del JWT es el que PostgREST usa para cambiar de rol. Como el rol
> `admin` está concedido a `authenticator`, PostgREST puede asumirlo. Si el usuario
> **no** es admin, el `role` del JWT sigue siendo `authenticated` y las políticas
> `TO admin` no aplican (fail-closed).

#### b) Vía Postgres directo (GRANT literal del rol)

Para conexiones **directas** a Postgres (psql, no la API):

```sql
-- Conceder el rol admin a un rol/connection específico
GRANT admin TO <rol_postgres>;
-- Ejemplo: crear un rol de login para un admin humano
-- CREATE ROLE admin_alice WITH LOGIN PASSWORD '...';
-- GRANT admin TO admin_alice;
```

En la práctica, con Supabase Auth **no** se crean roles por usuario; el mecanismo
(a) es el camino correcto para la API.

> Alternativa sin cambiar el `role` del JWT: definir las políticas con
> `TO authenticated` y una condición `auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'`.
> No es lo implementado aquí (el plan pidió un rol `admin`), pero es una opción
> válida si no se desea configurar el hook.

---

## 5. Purga automática de `logs` (72h)

- `CREATE EXTENSION IF NOT EXISTS pg_cron;` — disponible en Supabase
  (Dashboard → Database → Extensions) y en la imagen local de `supabase start`.
- Job `purga-logs` cada hora: `DELETE FROM public.logs WHERE created_at < now() - interval '72 hours'`.
- `cron.schedule('purga-logs', ...)` hace *upsert* sobre el nombre del job
  (re-ejecutar no duplica). Eliminar manualmente: `SELECT cron.unschedule('purga-logs');`.

### Fallback si `pg_cron` no está disponible

Si el plan de Supabase no permite extensiones, usar el **worker/scheduler** de
Railway (el plan ya contempla un `setInterval`):

```js
setInterval(async () => {
  await supabase.from('logs')
    .delete()
    .lt('created_at', new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString());
}, 60 * 60 * 1000);
```

En ese caso, aplicar solo la parte `CREATE INDEX` de `0003` y **no** aplicar `0004`.

---

## 6. Función `normalizar_telefono_e164(text)`

Normaliza números **mexicanos** a `+52XXXXXXXXXX`. Es `IMMUTABLE`, `STRICT`
(NULL entra → NULL sale), sin efectos de lado.

### Comportamiento esperado

| Entrada (ejemplo) | Dígitos resultantes | Salida | Nota |
|---|---|---|---|
| `+52 55 1234 5678` | `525512345678` | `+525512345678` | con `+`, con `52` |
| `52 55 1234 5678` | `525512345678` | `+525512345678` | sin `+`, con `52` |
| `55 1234 5678` | `5512345678` | `+525512345678` | sin `52` (nacional 10 díg.) |
| `+52 1 55 1234 5678` | `5215512345678` | `+525512345678` | `1` móvil legado → se elimina |
| `(55) 12-34-56.78` | `5512345678` | `+525512345678` | espacios/guiones/paréntesis/puntos se eliminan |
| `+1 555 123 4567` | `15551234567` | `NULL` | país `1` (EE.UU.) → no es mexicano |
| `123` / `''` / `abcdef` | — | `NULL` | no reconocible |
| `044 55 1234 5678` (legado) | `0445512345678` | `NULL` | prefijo `044/045` no cubierto |

Reglas:
1. Se elimina todo carácter no numérico (incluido `+`).
2. `52` + 10 dígitos → `+52` + últimos 10.
3. `521` + 10 dígitos (indicador móvil legado) → se elimina el `1` → `+52` + últimos 10.
4. 10 dígitos (nacional) → `+52` + dígitos.
5. Cualquier otra cosa → `NULL`.

### Por qué devuelve `NULL` (y qué implica)

Devuelve `NULL` en vez de "adivinar" un `+52` para evitar **joins incorrectos**.
Esto **no** es un fallo silencioso si el worker lo detecta:

```sql
SELECT
  u.id,
  normalizar_telefono_e164(l.from_number) AS from_norm,
  normalizar_telefono_e164(u.telefono_whatsapp) AS user_norm
FROM public.llamadas l
LEFT JOIN public.usuarios u
  ON normalizar_telefono_e164(l.from_number) = normalizar_telefono_e164(u.telefono_whatsapp);
```

- Si `from_norm` es `NULL`, el worker debe registrar una **advertencia** en `logs`
  (número no ligado) para que nadie pierda la asociación "en silencio".
- Si `user_norm` es `NULL`, significa que `usuarios.telefono_whatsapp` tiene un
  valor no mexicano → vale la pena auditar el dato de origen.

### Limitaciones conocidas

- No cubre los prefijos legados `044`/`045` (móvil antiguo). Si existen en
  `usuarios.telefono_whatsapp`, se devolverá `NULL`; normalizar esos datos en el
  onboarding o ampliar la función.
- Un `+1` de EE.UU. (Twilio puede usar números de EE.UU. para WhatsApp) **no** se
  convierte a `+52`; devuelve `NULL`. Si `from`/`to` incluyen números no mexicanos,
  filtrar/segmentar por país antes de normalizar.

---

## 7. Supuestos y decisiones

1. **CHECK de enums**: el plan anota los enums como comentarios; aquí se codifican
   como `CHECK` (mismo estilo que `DB.md`) para integridad (`direccion`,
   `tipo_llamada`, `estado`, `accion`, `entidad`). Los `CHECK` permiten `NULL`
   (solo los campos `NOT NULL` del plan lo prohíben).
2. **`llamadas` sin índices extra en 0001**: se respeta la definición del plan
   (solo el `UNIQUE` de `twilio_call_sid`). Se recomiendan índices adicionales
   (funcional E.164, `fecha_inicio DESC`, `usuario_id`) tras perfilar el módulo
   "Llamadas". El de `fecha_inicio DESC` se creó en `0010` para el módulo
   "Reportes"; los funcionales E.164 y `usuario_id` siguen pendientes de
   perfilar.
3. **`auditoria_admin` con SELECT para admin**: el plan la lista solo como
   "escritura", pero el módulo "Auditoría" necesita leerla; se otorga `FOR ALL`.
4. **`historia_vida` excluida de RLS**: no está en la lista de lectura del plan.
5. **E.164 estricto para México**: `NULL` ante cualquier número no mexicano para
   evitar falsos positivos en el join (ver §6).
6. **Orden**: tablas nuevas → índices → cron → RLS → función. RLS va después de
   `0001`/`0002` porque referencia `llamadas` y `auditoria_admin`.
7. **`pg_cron`**: se asume disponible en Supabase; hay fallback documentado (§5).

## 8. Riesgos / bloqueos para el resto del equipo

- **Habilitar RLS (0005) bloquea a clientes `anon`/`authenticated`.** Si el backend
  de voz o algún otro servicio usa esas llaves contra estas tablas, dejará de ver
  filas. **Verificar antes de aplicar en prod.** `service_role` no se afecta.
- **El hook de rol (access token)** requiere habilitación manual en
  `Dashboard → Authentication → Hooks`. Sin él, la RLS `TO admin` nunca se activa
  vía API (pero el dashboard usa `service_role`, así que no lo bloquea).
- **El worker de sync debe tratar `NULL`** de `normalizar_telefono_e164` como
  advertencia (no silenciosa), o perderá ligados de `llamadas` ↔ `usuarios`.
- **`auditoria_admin.admin_id` referencia `auth.users`**: si se borra un admin en
  Auth, la fila de auditoría queda huérfana (no hay `ON DELETE`). Valorar
  `ON DELETE SET NULL`/`RESTRICT` como política de retención de auditoría.
- **Rendimiento del join E.164**: el join con `normalizar_telefono_e164()` por fila
  no usa índice. Si `llamadas` crece, crear **índices funcionales**
  (`ON public.llamadas (normalizar_telefono_e164(from_number))` y
  `... (to_number)`, y en `usuarios (normalizar_telefono_e164(telefono_whatsapp))`).
- **`pg_cron` corre en la BD `postgres`**: confirmar que el job se ejecuta en la
  base correcta (por defecto Supabase usa `postgres`). Si se usan múltiples esquemas
  o BDs, revisar `cron.database_name`.
- **Retención de logs**: la purga de 72h es de `logs`; los errores que deban
  perdurar ya viven en `feedback` (`tipo = fallo_tecnico`), que **no** se purga.

---

## 9. Cifrado a nivel de columna (pgsodium + Vault)

La migración `0008_column_encryption.sql` aplica **Transparent Column
Encryption (TCE)** de pgsodium sobre las columnas sensibles:

| Tabla | Columna | Tipo | Sensibilidad |
|---|---|---|---|
| `memoria_usuario` | `contenido` | `text NOT NULL` | Recuerdos/personalidad del adulto mayor |
| `alertas_bienestar` | `mensaje` | `text NOT NULL` | Motivo de alerta de salud/bienestar |
| `historia_vida` | `contenido` | `text` (nullable) | Narrativa biográfica |

### 9.1 Mecanismo

- `pgsodium.create_key(name := 'senioria_tce_v1', key_type := 'aead-det')`
  crea una clave **AEAD** que se guarda en **Vault**.
- `SECURITY LABEL FOR pgsodium ON COLUMN ... IS 'ENCRYPT WITH KEY ID <id>'`
  hace que pgsodium instale un trigger que **cifra al escribir** y **descifra
  al leer** de forma transparente para el rol `service_role`.
- La clave nunca viaja por las queries de la aplicación: la gestiona Vault.

### 9.2 Gestión de claves y rotación

- **Clave** `senioria_tce_v1` con `aead-det` (detached nonce), sin fecha de
  expiración automática (Vault permite `key_type` y `derived_key`; no se
  configura expiración para no romper lecturas históricas de forma abrupta).
- **Rotación**: crear una clave nueva y re-etiquetar las columnas:
  ```sql
  SELECT pgsodium.create_key(name := 'senioria_tce_v2', key_type := 'aead-det');
  -- re-cifrar filas con la clave nueva (leer con v1, escribir con v2):
  --   UPDATE ... SET col = col  NO basta; pgsodium usa la clave del label.
  ```
  El procedimiento real de rotación exige **recifrar** los datos (volcar en
  claro con la clave vieja, reinsertar bajo el label de la clave nueva) y
  después retirar la clave vieja (`SELECT vault.delete_secret(...)` o
  `pgsodium.valid_key` + revoke). **Rotar claves está fuera del arranque y
  requiere verificación en el proyecto real.** Ver también Supabase docs →
  "Managing Secrets".
- **Respaldo de la clave**: exportar la clave maestra de Vault y guardarla en
  un gestor de secretos fuera de la BD (si se pierde Vault, los datos cifrados
  son irrecuperables).

### 9.3 Verificación requerida en el proyecto Supabase real

No hay credenciales en el repo; esta migración **no se validó contra un
proyecto vivo**. Antes de aplicar en producción hay que confirmar:

1. **`pgsodium` y `vault` habilitadas** (Dashboard → Database → Extensions).
   Supabase las incluye por defecto en proyectos nuevos; en proyectos antiguos
   puede haber que habilitarlas.
2. **Datos previos en claro**: si las tablas ya tienen filas, seguir el
   procedimiento de volcado/reinserción documentado al pie de `0008`.
3. **Restricciones de TCE**:
   - No se puede indexar, ordenar, hacer `LIKE`/full-text ni `GROUP BY` sobre
     la columna cifrada sin descifrar. Hoy la app lee por `id`/`usuario_id`,
     así que **no** impacta; confirmar si se añade búsqueda por contenido.
   - Los valores cifrados ocupan más espacio (overhead AEAD + base64/bytea).
   - El descifrado es transparente para `service_role`, pero verificar que
     PostgREST devuelve el texto en claro en el módulo "Usuarios"/"Alertas".

### 9.4 Fallback si `pgsodium` NO está disponible

Si el plan/entorno no expone pgsodium, la migración 0008 **falla en el
`CREATE EXTENSION`** (a propósito, falla fuerte para que se decida el plan B).
Opciones en orden de preferencia:

1. **Cifrado en la aplicación** (recomendado como fallback): cifrar/descifrar
   en el servidor con una clave gestionada por el gestor de secretos de Railway
   (p. ej. `libsodium`/`@noble/ciphers` XChaCha20-Poly1305) y guardar el
   ciphertext en la columna. La BD nunca ve el texto en claro.
2. **pgcrypto** (último recurso): `pgp_sym_encrypt`/`pgp_sym_decrypt` con un
   trigger `BEFORE INSERT/UPDATE`. Desventaja: la clave viaja en cada query (no
   hay aislamiento Vault) y `pgcrypto` no ofrece el mismo nivel de gestión.

Ninguno de los dos fallbacks está implementado en `0008` (solo documentado)
para no duplicar mecanismos; si se activa el fallback, crear `0009_*.sql`.
