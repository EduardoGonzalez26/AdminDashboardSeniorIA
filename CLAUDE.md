# CLAUDE.md — Guía operativa (Dashboard Senior-IA)

> Instrucciones para correr, construir, desplegar y configurar el dashboard.
> Fuente de verdad de configuración **manual** de Supabase / Railway / GitHub.
> Complementa a `SECURITY.md` (cumplimiento) y `supabase/README.md` (migraciones).

---

## 1. Stack

Next.js 14 (App Router) + TypeScript + Tailwind + shadcn/ui + Recharts.
Auth Supabase (admins nominados, email confirmado, MFA TOTP, signup off).
Despliegue Railway con **dos procesos**: `web` (Next) y `worker` (sync).

---

## 2. Correr en local

```bash
npm install          # instala dependencias

# (a) Configurar variables (copiar .env.example -> .env.local para Next,
#     y -> .env para el worker; NUNCA commitear valores reales)
cp .env.example .env.local

# (b) Aplicar migraciones de Supabase (ver §6): 0001–0011 en orden.

# (c) App Next.js (dev)
npm run dev          # http://localhost:3000

# (d) Worker de sync (proceso separado; en otra terminal)
npm run worker       # o: npm run worker:watch
```

Build de producción:

```bash
npm run build        # next build
npm run start        # next start (sirve el build)
npm run lint         # next lint
npm run typecheck    # tsc --noEmit
```

> El worker (`npm run worker`) carga `.env` vía `dotenv` y usa `src/lib/env.ts`
> (zod). Requiere `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y las
> claves de Twilio/ElevenLabs para sincronizar.

---

## 3. Variables de entorno (resumen)

Copiar de `.env.example` (completo). Clasificación:

**PÚBLICA (se incrusta en cliente por prefijo `NEXT_PUBLIC_`):**
- `NEXT_PUBLIC_SUPABASE_URL`

**SOLO SERVIDOR (nunca en navegador):**
- `SUPABASE_SERVICE_ROLE_KEY` (bypass RLS)
- `SUPABASE_ANON_KEY` (opcional; flujo de sesión `@supabase/ssr`)
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`
- `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`
- `RATE_LIMIT_LOGIN_*`, `RATE_LIMIT_MFA_*` (rate limiting)
- `WORKER_SYNC_INTERVAL_MS`, `WORKER_LOGS_PURGE_ENABLED`
- `ANONYMIZATION_PEPPER` (migración `0011`): pepper del HMAC-SHA256 de
  `public.telefonos_suprimidos`. Mínimo 32 caracteres aleatorios; **mismo valor
  en `web` y `worker`**. Sin él, el borrado definitivo falla cerrado (teléfono
  normalizable) y el worker desactiva la supresión por hash. **No rotarlo sin
  rehash** de toda la tabla y una ventana coordinada; alertar en operación si el
  worker emite el warning de supresión desactivada.
- (opcionales de cookie) `COOKIE_DOMAIN`, `COOKIE_SECURE`
  - **`COOKIE_DOMAIN` debe quedar VACÍO** con el dominio default de Railway
    (`*.up.railway.app`): cookies host-only. `COOKIE_SECURE=true`.

> El borrado definitivo de usuarios (migración `0011`) introduce **solo**
> `ANONYMIZATION_PEPPER`; el resto de secretos ya existían. No inventar
> variables adicionales para la supresión.

---

## 4. Despliegue en Railway (dos servicios)

Railway corre **dos servicios** desde este mismo repo:

| Servicio | Start command | Puerto | Healthcheck |
|---|---|---|---|
| `web` (Next) | `npm run start` | `$PORT` | `/api/health` |
| `worker` (sync) | `npm run worker` | — | — |

Configuración:

1. Crear dos servicios en el proyecto Railway apuntando a este repo.
2. **`web`**: usar `railway.json` (build NIXPACKS + `npm run build`; start
   `npm run start`; healthcheck `/api/health`). El `Procfile` declara ambos
   procesos (`web`, `worker`); Railway/Nixpacks lo respeta.
3. **`worker`**: start command `npm run worker` (o `worker` si se usa Procfile).
   **No** expone puerto; asegurar que Railway no le asigne healthcheck HTTP.
4. Configurar **todas** las variables de entorno de §3 (Railway → Variables),
   con los valores reales. Marcar como secretos las server-side.
5. **IMPORTANTE** — antes del primer deploy en prod, editar:
   - `next.config.mjs` → `allowedOrigins` con el dominio real
     `https://<app>.up.railway.app` (reemplazar `<app>` por el nombre del
     servicio).
6. Railway hace `npm run build` en deploy; si el build falla, revisar que
   `NEXT_PUBLIC_SUPABASE_URL` esté definida (aunque `next build` no la exige,
   evita sorpresas).
7. **`ANONYMIZATION_PEPPER` (0011)**: definir el **mismo valor** en las
   variables de los servicios `web` y `worker` (mínimo 32 caracteres
   aleatorios; p. ej. `openssl rand -base64 48`). Reiniciar ambos servicios
   tras cambiarlo. Si difieren, el worker no reconocerá las supresiones del
   dashboard y C1 quedará inactivo. No rotarlo sin rehash de
   `public.telefonos_suprimidos`. El worker emite un warning cuando la supresión
   está desactivada: generar una **alerta operativa obligatoria** y no operar
   producción sin pepper/tabla/BYPASSRLS verificados.

> **Decisión (dominio por ahora)**: NO hay dominio propio aún; se usa el
> dominio default de Railway (`*.up.railway.app`). Por eso:
> - **HSTS sin `preload` ni `includeSubDomains`** (dominio compartido);
>   `max-age=63072000` sí se mantiene. Ver `next.config.mjs`.
> - **Cookies host-only**: `COOKIE_DOMAIN` vacío (sin `Domain=`).
> - `COOKIE_SECURE=true` (Railway sirve HTTPS).
>
> **Re-evaluar al tener dominio propio** (p. ej. `admin.senior-ia.mx`):
> re-activar `includeSubDomains` + `preload` en HSTS, setear
> `COOKIE_DOMAIN=.senior-ia.mx`, y actualizar `allowedOrigins`.

---

## 5. CI (GitHub Actions)

`.github/workflows/ci.yml` ejecuta, en cada push/PR a `main`:
`npm ci` → `npm run lint` → `npm run typecheck` → `npm run build` →
`npm audit --audit-level=high --omit=dev`.

- El paso de **audit es no-fail configurable**: variable de repo
  `ALLOW_AUDIT_FAIL` (por defecto `true`). Ver §7 (npm audit).
- No se usan secretos reales en CI (placeholders en `vars`).

---

## 6. Checklist de configuración MANUAL (Supabase Dashboard)

Ejecutar/verificar en el proyecto Supabase **real** (no hay credenciales en el
repo):

- [ ] **MFA TOTP**: Authentication → Multi-factor → habilitar **TOTP**
      (⚠️ diverge del plan "Email OTP"; Supabase no ofrece Email OTP como
      factor nativo. Ver ADR-013, pendiente de PO).
- [ ] **Confirmación de email obligatoria**: Authentication → Email →
      "Confirm email" ON. `createAdmin` usa `email_confirm: true` (service role).
- [ ] **Signup público deshabilitado**: Authentication → Providers → Email →
      desactivar "Allow new users to sign up".
- [ ] **Custom Access Token Hook** (mapea `app_metadata.role='admin'` →
      `role='admin'` en el JWT): pegar en Authentication → Hooks el SQL de
      `supabase/README.md` §4a (`public.custom_access_token_hook(jsonb)`) y
      `GRANT EXECUTE` a `supabase_auth_admin`.
- [ ] **Extensión `pg_cron`** habilitada: Database → Extensions → `pg_cron`.
- [ ] **Extensiones `pgsodium` + `vault`** habilitadas (para `0008`):
      Database → Extensions.
- [ ] **Aplicar migraciones en orden** 0001 → 0011 (Supabase CLI `db push` o
      SQL Editor). Ver `supabase/README.md` (idempotencia y riesgos de 0005).
- [ ] **Verificar que el backend de voz NO usa llaves `anon`/`authenticated`**
      contra las tablas con RLS antes de aplicar `0005` en prod.
- [ ] **Confirmar datos previos** en las columnas a cifrar antes de `0008`
      (procedimiento de volcado/reinserción en `0008` y README §9).
- [ ] **0011 — borrado definitivo**: aplicar después de `0010`. Si `0009` se
      aplica después, re-ejecutar `0011` (columna/trigger de WhatsApp).
      Verificar:
      - tabla `telefonos_suprimidos` (columnas, RLS activo, **0 políticas**,
        `anon/authenticated/admin` sin privilegios, owner `postgres` y
        `service_role` **solo con `SELECT`**: `INSERT/UPDATE/DELETE=false`);
        confirmar que `service_role` tiene `BYPASSRLS` (Supabase) o que la
        lectura de la tabla devuelve filas; sin bypass, RLS sin políticas
        devuelve 0 filas y el worker creería que no hay supresiones;
      - columnas `anonimizado` en `llamadas` y (si existe) `whatsapp_mensajes`
        (`boolean NOT NULL DEFAULT false`);
      - triggers `llamadas_anonimizar`, `whatsapp_mensajes_anonimizar`,
        `auditoria_admin_redactar_entidad_eliminada`,
        `cuidadores_redactar_auditoria`, `feedback_redactar_auditoria` y
        `alertas_bienestar_redactar_auditoria`;
      - **firma nueva de 7 parámetros** y ausencia de la antigua de 5
        `(uuid,uuid,text,text,inet)`; `EXECUTE` solo para `service_role`; owner
        `postgres` en las **tres** funciones `SECURITY DEFINER`
        (`eliminar_usuario_definitivo`, `redactar_auditoria_entidad_eliminada`
        y `redactar_auditoria_hijo_eliminado`);
      - guarda de hash: con teléfono normalizable, `p_telefono_hash=NULL` debe
        abortar con `SQLSTATE 22023` sin escrituras; hash con formato inválido
        también `22023`;
      - confirmar que las tablas hijas tienen FK a `public.usuarios`; sin FK,
        una inserción concurrente con `usuario_id` podría sobrevivir al `DELETE`;
      - `NOTIFY pgrst, 'reload schema';` o reinicio para que PostgREST vea la
        firma y `anonimizado`.
      Desplegar el `worker` con la consulta de supresión **después** de aplicar
      `0011`; una versión anterior no suprime y puede reingestar PII. Detalle
      SQL: `supabase/README.md` §10; política y riesgos: `SECURITY.md` §5.1.
- [ ] **`ANONYMIZATION_PEPPER`**: definir el **mismo valor** (mínimo 32
      caracteres aleatorios) en los servicios `web` y `worker`; reiniciar
      ambos. Confirmar que el worker no emite el warning de supresión
      desactivada y que el borrado no falla por pepper ausente. No rotarlo sin
      rehash de `telefonos_suprimidos` (ver `SECURITY.md` §8).
- [ ] **Probar 0011 en staging** con un usuario sintético: previsualización,
      confirmación, motivo inválido, usuario inexistente, doble borrado,
      atomicidad, anonimización de llamadas/WhatsApp (incluida una fila con
      `usuario_id IS NULL` cuyo teléfono coincide), supresión con hash y
      simulación del upsert del worker (no debe repoblar PII en filas ya
      anonimizadas).
- [ ] **Probar la guarda de hash**: con el usuario sintético normalizable,
      invocar la RPC con `p_telefono_hash=NULL` y confirmar `SQLSTATE 22023`
      sin escrituras (ni supresión, ni anonimización, ni auditoría); repetir
      con un hash de formato inválido.
- [ ] **Probar la supresión con una fila nueva**: tras borrar el usuario
      sintético, simular/esperar un sync de una llamada o mensaje **anterior**
      al borrado con el teléfono suprimido; debe quedar `anonimizado=true` y sin
      PII. Verificar también que un registro **posterior** al borrado no se
      suprime por diseño (riesgo residual documentado). Confirmar que el worker
      pagina la lista por keyset (`telefono_hash > último`, sin offset), que el
      límite de filas de PostgREST es ≥ `SUPPRESSION_PAGE_SIZE` (1000) y que no
      emite el warning de supresión desactivada (fail-open documentado).
- [ ] **Probar la auditoría antes/después**: auditoría de un hijo insertada
      antes de su `DELETE` (la redacta el `AFTER DELETE`) y después del
      `DELETE` (la redacta el `BEFORE INSERT`). Probar la concurrencia normal con
      dos sesiones: el `INSERT` debe esperar al `FOR KEY SHARE` y quedar
      redactado tras el `COMMIT` del borrado. Confirmar que la fila
      `accion='eliminar', entidad='usuario'` se conserva sin PII y que un
      `UPDATE` posterior sí se redacta. Documentar `40001`/`40P01` como
      reintentables (la Server Action no reintenta automáticamente).
- [ ] **Worker + borrado concurrente**: un upsert puede fallar con FK `23503`
      mientras la RPC tiene el `FOR UPDATE`; revisar los `logs` del worker y
      confirmar la recuperación en el siguiente sync. Los triggers solo
      protegen filas ya anonimizadas; ver el riesgo de reingesta de filas
      nuevas en `SECURITY.md` §5.1.
- [ ] **Logs del worker**: confirmar que los warnings de normalización
      enmascaran los teléfonos (`***1234`), que no hay números completos y que
      no aparece el warning de supresión desactivada. Revisar también los
      errores de Supabase/Twilio y la retención de logs de Railway.
- [ ] **Tablas opcionales**: la previsualización consulta `historia_vida` y
      `whatsapp_mensajes`; si no existen, el borrado desde la UI no estará
      disponible. Confirmar `0009` y el esquema base antes de habilitar el
      botón.
- [ ] **Aprobación de producción**: PO/legal deben aceptar por escrito los
      riesgos residuales de `SECURITY.md` §5.1 (C1-R1–C1-R9: ventana del mapa,
      fail-open/BYPASSRLS, pepper, registros posteriores, teléfono no
      normalizable, sobre-anonimización, copias externas/backups, cursor y
      retención; C2-R1–C2-R4: reintentos `40001`/`40P01`, snapshots históricos,
      excepción por forma y `motivo` libre) antes de usar `0011` en producción.

---

## 7. Estado de `npm audit` (ADR-019)

`npm audit --omit=dev` reporta vulnerabilidades en Next 14/15 (presente en
`next@14.2.35`). En la revisión de la feature 0011 (oct 2026) se observaron
**9 avisos: 1 critical, 6 high y 2 moderate**, incluidos Next y
`source-map-js`; la cifra depende de la base de advisories. Next agrupa
múltiples avisos (DoS en Image Optimizer/RSC/Server Actions, SSRF en
rewrites/Server Actions, request smuggling, cache poisoning, RCE en Windows,
etc.). **Solo Next 16 los corrige**, lo que implica un cambio *breaking*. El
audit completo (con dev) añade además avisos de `eslint-config-next@14`/`glob`
(solo build/CI, no runtime).

⚠️ **Relevante para esta base de código**: uno de los advisories
(`GHSA-ffhc-5mcf-pf4q`) es una **XSS en App Router al usar CSP con nonces**, el
mecanismo que implementa `src/middleware.ts`. En Next 14.2.35 el nonce mitiga
el riesgo de `unsafe-inline`, pero el advisory en sí solo se cierra en Next 16.
Es la razón adicional para **priorizar la migración a Next 16**.

Plan de mitigación mientras tanto:

1. Mantener `next` fijado en `14.2.35` y **monitorear** los advisories en cada CI.
2. No exponer el dashboard a Internet abierta sin el resto de controles
   (auth dura, CSP, RLS, service-role only).
3. Programar la **migración a Next 16** en una ventana dedicada, con tests.
4. `npm audit --omit=dev` en CI con `ALLOW_AUDIT_FAIL=true` (no rompe el pipe,
   pero deja traza).

> `--omit=dev` excluye eslint/eslint-config-next, pero **no** la cadena
> `tailwindcss-animate → tailwindcss → chokidar/micromatch/braces`, que está en
> `dependencies` y aparece en el audit (9 avisos). Su exposición es de build, no
> del runtime del servidor, pero debe seguir monitoreándose.

---

## 8. Rate limiting (limitación conocida)

`src/lib/rate-limit.ts` usa un **almacén en memoria** (por instancia). En
Railway con **múltiples réplicas** de `web`, el límite no es global. Mejora
recomendada para producción multi-instancia: **Upstash Redis** con
`@upstash/ratelimit` (sliding window), manteniendo la misma interfaz de
funciones (`guardLogin`, `recordLoginFailure`, etc.) para no tocar
`src/actions/auth.ts`.

---

## 9. Estructura de carpetas relevante

```
src/lib/rate-limit.ts      # rate limiting + lockout (memoria, TTL)
src/lib/errors.ts          # AppError + subclases (incluye RateLimitError)
src/lib/anonymization.ts   # hash HMAC del teléfono + maskTelefono (servidor/worker)
src/middleware.ts          # sesión + rol admin + CSP con nonce
src/actions/auth.ts        # login/MFA/logout (integra rate limiting)
next.config.mjs            # headers estáticos + allowedOrigins
supabase/migrations/       # 0001–0011 (0008 = cifrado; 0011 = borrado definitivo)
src/components/usuarios/   # incluye eliminar-usuario-dialog.tsx (borrado 0011)
.github/workflows/ci.yml   # lint + typecheck + build + audit
SECURITY.md                # cumplimiento LFPDPPP + borrado definitivo (§5.1)
```
