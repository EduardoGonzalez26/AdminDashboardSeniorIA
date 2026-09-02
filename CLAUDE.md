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

# (b) Aplicar migraciones de Supabase (ver §6): 0001–0008 en orden.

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
- (opcionales de cookie) `COOKIE_DOMAIN`, `COOKIE_SECURE`
  - **`COOKIE_DOMAIN` debe quedar VACÍO** con el dominio default de Railway
    (`*.up.railway.app`): cookies host-only. `COOKIE_SECURE=true`.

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
- [ ] **Aplicar migraciones en orden** 0001 → 0008 (Supabase CLI `db push` o
      SQL Editor). Ver `supabase/README.md` (idempotencia y riesgos de 0005).
- [ ] **Verificar que el backend de voz NO usa llaves `anon`/`authenticated`**
      contra las tablas con RLS antes de aplicar `0005` en prod.
- [ ] **Confirmar datos previos** en las columnas a cifrar antes de `0008`
      (procedimiento de volcado/reinserción en `0008` y README §9).

---

## 7. Estado de `npm audit` (ADR-019)

`npm audit --omit=dev` reporta **1 vulnerabilidad `high`** en Next 14/15
(presente en `next@14.2.35`); agrupa múltiples advisories (DoS en Image
Optimizer/RSC/Server Actions, SSRF en rewrites/Server Actions, request
smuggling, cache poisoning, etc.). **Solo Next 16 los corrige**, lo que
implica un cambio *breaking*. El audit completo (con dev) añade **3 high más**
vía `glob@10` que arrastra `eslint-config-next@14` (solo build/CI, no runtime).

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

> Las dependencias de dev (eslint, eslint-config-next y su `glob`) se excluyen
> del audit de CI con `--omit=dev`; su exposición es solo de build/CI, no de
> runtime.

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
src/middleware.ts          # sesión + rol admin + CSP con nonce
src/actions/auth.ts        # login/MFA/logout (integra rate limiting)
next.config.mjs            # headers estáticos + allowedOrigins
supabase/migrations/       # 0001–0008 (0008 = cifrado de columnas)
.github/workflows/ci.yml   # lint + typecheck + build + audit
SECURITY.md                # cumplimiento LFPDPPP
```
