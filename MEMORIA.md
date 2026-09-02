# MEMORIA — Dashboard de Administración Senior-IA

> Registro continuo de contexto, decisiones y estado del proyecto.
> Mantenido por el agente `memoria`. Fuentes de verdad: `PLAN-DASHBOARD-ADMIN.md`,
> `DB.md` y `supabase/` (README + migraciones).

---

## 1. Resumen ejecutivo

**Senior-IA** es un asistente de voz / compañero conversacional para **adultos
mayores en México**, entregado por **llamada telefónica** y (en menor medida)
**WhatsApp**. Su objetivo es *acompañar* (platicar, recordar medicamentos/citas,
detectar emergencias y avisar a cuidadores), no resolver tareas. Tiene dos
arquetipos de voz: **Lía** (mujer, cálida) y **Leo** (hombre, tranquilo).

Este repositorio (`AdminDashboardSeniorIA`) construye el **panel de administración**
desde el cual ver y gestionar todo lo relacionado al proyecto: base de datos,
llamadas, mensajes, logs, errores y quejas. **Alcance**: lectura completa + acciones
de administración (resolver, editar, gestionar). Es una capa de monitoreo y gestión
encima de Supabase, Twilio y ElevenLabs; **no** reemplaza al backend de voz.

> **Estado**: TODAS las fases del proyecto están **completadas y verificadas**
> (BD, backend, frontend y SecDevOps). Build integrado de Next.js **verde**
> (`tsc --noEmit` sin errores, `next build` OK, 17 páginas de ruta). El **worker
> de sync está verificado funcional** (llamadas con costo + `whatsapp_mensajes`,
> sync ~3s, 0 duplicados, `logs` poblado). El código está **listo pero NO
> commiteado**: todo el contenido es untracked salvo `.gitignore` (modificado);
> pendiente decisión de commit del orquestador.

---

## 2. Arquitectura

### Stack del dashboard
- **Next.js** (App Router) + **TypeScript** + **Tailwind CSS** + **shadcn/ui** + **Recharts**.
- **Auth**: Supabase Auth con múltiples admins nominados, confirmación de email +
  **MFA TOTP** (ver ADR-013, RESUELTA: el PO confirmó TOTP), signup público deshabilitado.
- **Despliegue**: Railway con **dos procesos**: app Next.js + **worker** persistente
  (`setInterval` válido para sync y purga).

### Stack del backend actual (repo `senior-ia`, intacto salvo logger aditivo)
Node.js ≥18 + Express · Claude (`claude-sonnet-4-5`) · ElevenLabs (TTS + agente
conversacional) · OpenAI Whisper (STT) · Twilio (llamadas + WhatsApp) · Supabase
(Postgres) · Cloudinary (audio) · Telegram (monitoreo) · Railway.

### Diagrama de capas

```
                     ┌─────────────────────────────┐
                     │   Dashboard (repo nuevo)    │
                     │   Next.js + shadcn + Supabase Auth
                     └──────────────┬──────────────┘
         servidor (service role)   │  solo lectura + acciones admin
     ┌─────────────────────────────┼──────────────────────────────┐
     ▼                             ▼                              ▼
Supabase (Postgres)          Twilio REST API              ElevenLabs REST API
usuarios, bitacora,          llamadas, mensajes           conversaciones, créditos
feedback, logs, etc.
```

### Modelo de acceso (server-side only)
- Todo el acceso a Supabase ocurre en el **servidor** con **service role**
  (Server Actions / Route Handlers / Server Components). **Ninguna** `anon` key ni
  cliente Supabase se expone al navegador.
- El rol `admin` se valida en el **servidor** en **cada** operación (middleware +
  cada acción) vía claim en `app_metadata`. Un redirect en cliente no es seguridad.
- El backend de voz solo agrega un **logger estructurado** que persiste en Supabase
  (con redacción de PII y secretos antes de persistir).

---

## 3. Registro de decisiones (ADR)

| ID | Decisión | Justificación / contexto |
|---|---|---|
| ADR-001 | **Repositorio separado** para el dashboard | Aislamiento de despliegue, stack distinto (frontend con build), separación de seguridad y llaves. El backend de voz queda intacto salvo logger aditivo. |
| ADR-002 | **Stack Next.js** + TS + Tailwind + shadcn/ui + Recharts | Stack estándar para dashboards con build, Server Actions y server-side only. |
| ADR-003 | **Auth Supabase + MFA Email OTP** + signup off | Múltiples admins nominados, confirmación de email obligatoria, segundo factor. Admins se crean solo vía service role. ⚠️ Implementado como TOTP (ver ADR-013, RESUELTA). |
| ADR-004 | **Acceso server-side only (service role)** | Ningún `anon` key en el navegador; navegador solo habla con el servidor. Rol validado en servidor en cada operación. |
| ADR-005 | **RLS fail-closed** (`TO admin` únicamente) | Defensa en profundidad: service role hace bypass, pero si se expone `anon`/`authenticated` no verán nada. Rol `admin` como rol de grupo `NOLOGIN` concedido a `authenticator`. |
| ADR-006 | **Rol `admin` vía claim `app_metadata` + Custom Access Token Hook** | El JWT debe mapear `app_metadata.role='admin'` → `role='admin'` de Postgres. Requiere hook manual (ver §7). |
| ADR-007 | **E.164 estricto para México** (devuelve `NULL`) | Evitar joins silenciosamente incorrectos. `NULL` es "falla fuerte" que el worker debe registrar como advertencia. No cubre `044/045` legado ni `+1` de EE.UU. |
| ADR-008 | **Polling en vez de status callbacks** | Evita configurar webhooks sobre el número gestionado por ElevenLabs y permite capturar costo. Sync incremental cada 5 min con cursor `StartTime >`, paginación, upsert idempotente por `twilio_call_sid`, backoff ante `429`. |
| ADR-009 | **Retención de logs: 72h** (pg_cron cada hora) | No saturar la BD. Errores que deben perdurar viven en `feedback` (`tipo = fallo_tecnico`), que no se purga. |
| ADR-010 | **`historia_vida` excluida de RLS** | No está en la lista de lectura del plan; se cubre con cifrado a nivel de columna (ADR-020). |
| ADR-011 | **CHECK de enums** en tablas nuevas | Codifica los enums como `CHECK` (mismo estilo que `DB.md`) para integridad. Los `CHECK` permiten `NULL`. |
| ADR-012 | **Dos procesos en Railway** (app + worker) | El worker (cron/sync) necesita `setInterval` persistente; la app es el frontend Next.js. |
| ADR-013 | **MFA = TOTP, no Email OTP** ✅ RESUELTA | Supabase no soporta Email OTP como 2º factor nativo (solo TOTP y Phone). Se implementó TOTP (`auth.mfa.enroll/verify`). El PO **confirmó TOTP** (más seguro y nativo). Cierra la divergencia del plan "Email OTP". |
| ADR-014 | **WhatsApp persistido localmente** ✅ IMPLEMENTADA | El PO decidió **persistir** el hilo (ya no "en vivo"). `whatsapp_mensajes` (0009) creado con retención 180 días (LFPDPPP); el worker lo sincroniza (upsert por `sid`) y `getHiloWhatsApp` sirve desde BD local. Verificado: sync funcional, 0 duplicados. |
| ADR-015 | **`elevenlabs_conversation_id`: ligado en webhook** ⚠️ PARCIAL | Se implementó el ligado en el webhook `/elevenlabs-post-call` de `senior-ia` (repo aparte): busca el `usuario_id` más reciente con `elevenlabs_conversation_id IS NULL`. Funciona para llamadas **futuras**; las ~10 existentes requieren **backfill** (pendiente). El transcript sigue obteniéndose on-demand (`getTranscript`). |
| ADR-016 | **Entidad `admin` en auditoría** ✅ (0007) | `createAdmin`/`disableAdmin`/`enableAdmin` auditan acciones sobre admins. La migración 0007 añade `'admin'` al CHECK de `auditoria_admin.entidad` (idempotente vía catálogo de constraints). ⚠️ Nota: `src/actions/seguridad.ts` aún escribe `entidad='usuario'`; queda pendiente actualizar el código para usar `'admin'`. |
| ADR-017 | **CSP con nonce dinámico** ✅ RESUELTA | `src/middleware.ts` genera un `nonce` por petición (`buildCsp()`); en producción `script-src 'self' 'nonce-…'` sin `unsafe-inline`/`unsafe-eval`. `style-src 'unsafe-inline'` se mantiene por Tailwind/Radix. Arrancó relajada (dev); quedó resuelta con el nonce. |
| ADR-018 | **Ventanas de KPI (UTC rolling → Mexico_City parcial)** ⚠️ PARCIAL | "hoy" ya usa medianoche `America/Mexico_City` (UTC-6 fijo, vía `startOfTodayMexicoIso()`, ver ADR-026); "semana"/"mes" (7/30 días) y la gráfica `llamadasPorDia` siguen en UTC rodante. Falta alinear el resto a `America/Mexico_City`. |
| ADR-019 | **`npm audit`: 1 high en Next 14/15** ⚠️ ABIERTA | Solo corregible con Next 16 (breaking). Incluye `GHSA-ffhc-5mcf-pf4q` (XSS en App Router al usar CSP con nonces). Next fijado a 14.2.35; mitigación documentada. |
| ADR-020 | **Cifrado de columnas TCE (pgsodium + Vault)** (0008) | `memoria_usuario.contenido`, `alertas_bienestar.mensaje` e `historia_vida.contenido` se cifran con `pgsodium` (clave AEAD en Vault). **Sin validar contra proyecto vivo**; fallback documentado (cifrado en app / pgcrypto) no implementado. |
| ADR-021 | **Rate limiting en memoria** (multi-instancia pendiente) | `src/lib/rate-limit.ts` usa almacén por instancia; en Railway con varias réplicas el límite no es global. Mejora: Upstash Redis (`@upstash/ratelimit`). Se mantiene la interfaz de funciones para no tocar `auth.ts`. |
| ADR-022 | **CI no-fail `ALLOW_AUDIT_FAIL`** | `npm audit --audit-level=high --omit=dev` no rompe el pipe (var `ALLOW_AUDIT_FAIL`, por defecto `true`) mientras exista el high de Next 14/15 (ADR-019). Deja traza como warning. |
| ADR-023 | **Dominio default de Railway (`*.up.railway.app`)** ✅ RESUELTA (sin dominio propio por ahora) | El PO decidió NO adquirir dominio propio por ahora. Implicaciones: `allowedOrigins` = dominio Railway, HSTS **sin** `preload`/`includeSubDomains`, cookies host-only (sin `COOKIE_DOMAIN`). Re-evaluar al tener dominio propio. |
| ADR-024 | **Bug crítico de paginación Twilio: parámetros camelCase** ✅ CORREGIDO | En `src/lib/twilio.ts` se pasaban params PascalCase (`PageSize`, `StartTime>`, `PageToken`) que el SDK Twilio **ignora** (espera camelCase: `pageSize`, `startTimeAfter`, `pageToken`). Causaba loop infinito en `syncWhatsAppMessages` y cuelgue en `syncLlamadas` ("worker mudo", `logs` vacío). Corregido con paginación nativa `page.nextPage()` + camelCase + `withNetworkTimeout` (20–30s). Verificado: sync ~3s, 0 duplicados, `logs` poblado. |
| ADR-025 | **Clave service_role formato nuevo `sb_secret_...`** ✅ VÁLIDA | El `.env` usa la service_role en formato nuevo (`sb_secret_...`), válido en Supabase (formato actual de claves JWT service role). URL `https://itgsvcifzkhxsnkhqkww.supabase.co`. Supabase y Twilio responden correctamente; no requiere el prefijo legacy `eyJ...`. |
| ADR-026 | **Bug `hoyIso` en `resumen.ts`** ✅ CORREGIDO | `isoDaysAgo(0)` devolvía "ahora" en vez de "inicio de hoy", dejando `llamadas.hoy`, `usuarios.nuevosHoy` y `gasto.hoy` en 0. Corregido con helper `startOfTodayMexicoIso()` (medianoche `America/Mexico_City`, UTC-6 fijo, sin DST). Ver ADR-018 (resto de ventanas siguen UTC). |

---

## 4. Mapa de progreso

| Área / Módulo | Estado | Responsable | Notas |
|---|---|---|---|
| BD — migraciones (0001–0006) | ✅ Completado | `bd` | `llamadas`, `auditoria_admin`, índices `logs`, `pg_cron` 72h, RLS `admin`, E.164. |
| BD — README + riesgos | ✅ Completado | `bd` | `supabase/README.md` §7 decisiones, §8 riesgos, §9 cifrado/rotación. |
| BD — follow-up (0007) | ✅ Completado | `bd` | `'admin'` en CHECK `auditoria_admin.entidad` (idempotente vía catálogo). |
| Backend (dashboard) | ✅ Completado | `backend` | Scaffold + capa server-side (service role, auth, audit, guard anti-IDOR, zod, phone E.164, pagination, twilio backoff, elevenlabs) + 13 server actions + worker sync + middleware + `contracts.ts`. |
| Backend — follow-up | ✅ Completado | `backend` | `getLlamada({id})`, `mfaEnabled` real (`auth.admin.mfa.listFactors`), joins `usuario_nombre`/`usuario_telefono` (`*ListItem` + `src/lib/join.ts`), serie `llamadasPorDia`. |
| Frontend | ✅ Completado | `frontend` | shadcn/ui (init manual clásico, Tailwind 3.4 + Radix), app shell + 12 módulos + login TOTP, Recharts, `qrcode.react`, accesible, español. |
| Frontend — polish | ✅ Completado | `frontend` | `/llamadas/[id]` usa `getLlamada` (sin hack), nombres de usuario en tablas, gráfica de tendencia en `/resumen`. |
| SecDevOps | ✅ Completado | `secdevops` | CSP dinámica nonce, HSTS/nosniff/DENY, rate limiting + lockout, cifrado columnas 0008, `railway.json`, CI, `SECURITY.md`, `CLAUDE.md`, `.eslintrc.json`. |
| Memoria | ✅ Al día | `memoria` | Este archivo. |
| BD — persistencia WhatsApp (0009) | ✅ Completado | `bd` | `whatsapp_mensajes` creado (`sid` UNIQUE, `direccion` `entrante`/`saliente`, RLS `admin`, índices, purga 180 días vía `pg_cron`). Ver ADR-014. |
| Backend — sync WhatsApp + `getHiloWhatsApp` local | ✅ Completado | `backend` | `syncWhatsAppMessages` persiste (upsert por `sid`) y `getHiloWhatsApp` sirve desde BD. Verificado con sync funcional. |
| Worker de sync (llamadas + WhatsApp) | ✅ Funcional (verificado) | `backend` | Paginación nativa Twilio (camelCase) + `withNetworkTimeout`; sync ~3s, 0 duplicados, `logs` poblado. Ver ADR-024. |
| SecDevOps — dominio Railway | 🟡 Parcial | `secdevops` | `next.config.mjs` listo (HSTS sin `preload`/`includeSubDomains`; TODO en `allowedOrigins` para el dominio público de Railway). Falta setear el dominio real + cookies host-only. Ver ADR-023. |
| Admins nominados (alta) | ⏳ Pendiente | `secdevops`/orquestador | Bootstrap 1º admin + alta de 4 (1 admin + 3 devs) vía `createAdmin`; emails pendientes. |

> **⚠️ Estado del repo**: todo el trabajo está **untracked** (solo `.gitignore`
> modificado); no hay commit del trabajo de las fases. Pendiente decisión de
> **commit/push del orquestador** (`master`).

### Orden de delegación
`master` (orquestador) → `bd` → `backend` → `frontend` → `secdevops`, con `memoria`
manteniendo el registro en paralelo. Las delegaciones de las fases principales están
**cerradas**; tras las decisiones del PO se reabrieron tareas derivadas (BD 0009,
sync WhatsApp, dominio Railway, alta de admins).

---

## 5. Contratos de integración

### Contrato de API (backend, entregado — fuente: `src/types/contracts.ts`)

**Envelope estándar** de toda Server Action:

```ts
type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
interface ApiError { code: ErrorCode; message: string }
type ErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "VALIDATION"
  | "CONFLICT" | "RATE_LIMITED" | "EXTERNAL" | "INTERNAL";
```

`safeAction()` captura `AppError` y devuelve siempre el envelope (nunca lanza al cliente;
los errores inesperados se registran en servidor y devuelven `INTERNAL`).

**Convenciones**: fechas como string ISO-8601 (`timestamptz`); ids UUID string; enums
como union types coincidentes con los `CHECK`; paginación `Paginated<T>` =
`{ items, total, page, pageSize, totalPages }` con `PaginationInput = { page?, pageSize? }`.

**Rutas**: Server Actions (no REST). `/login` + resto bajo `/` (protegido por
middleware). El middleware refresca sesión y hace gate `admin`, pero la seguridad
real está en cada acción vía `requireAdmin()`.

**Server actions por módulo** (13 archivos, ~38 funciones exportadas; firma resumida):

| Módulo | Actions | Entrada → Salida |
|---|---|---|
| 1 Auth | `loginWithPassword` | `LoginInput` → `ActionResult<LoginResult>` (`ok` \| `mfa_required`) |
| | `verifyMfaOtp` | `{ factorId, code }` → `ActionResult<{ email }>` |
| | `logout` / `getCurrentAdminAction` | `LogoutInput?` → `null`; `()` → `AdminInfo \| null` |
| 2 Resumen | `getResumen` | `()` → `ActionResult<ResumenKpi>` |
| 3 Usuarios | `listUsuarios` / `getUsuario` | `ListUsuariosInput` → `Paginated<UsuarioRow>`; `{ id }` → `UsuarioDetalle` |
| | `updateUsuario` / `desactivarUsuario` | `UpdateUsuarioInput` → `UsuarioRow`; `DesactivarUsuarioInput` → `{ id, activo }` |
| 4 Llamadas | `listLlamadas` / `getLlamada` / `getTranscript` | `ListLlamadasInput` → `Paginated<LlamadaListItem>`; `{ id }` → `LlamadaRow`; `{ conversationId }` → `Transcript` |
| 5 WhatsApp | `getHiloWhatsApp` | `GetHiloWhatsAppInput` → `WhatsAppHilo` (sirve desde BD local `whatsapp_mensajes`, ADR-014/0009) |
| 6 Feedback | `listFeedback` / `resolverFeedback` | `ListFeedbackInput` → `Paginated<FeedbackListItem>`; `ResolverFeedbackInput` → `FeedbackRow` |
| 7 Alertas | `listAlertas` / `resolverAlerta` | `ListAlertasInput` → `Paginated<AlertaListItem>`; `ResolverAlertaInput` → `AlertaRow` |
| 8 Créditos | `getCreditos` / `listHistorialCreditos` | `()` → `CreditosActuales`; `ListHistorialCreditosInput` → `Paginated<HistorialCreditosRow>` |
| 9 Logs | `listLogs` | `ListLogsInput` → `Paginated<LogRow>` (filtro 72h) |
| 10a Cuidadores | `listCuidadores` / `createCuidador` / `updateCuidador` / `deleteCuidador` | CRUD → `Paginated<CuidadorRow>` / `CuidadorRow` / `{ id }` |
| 10b Contratantes | `listContratantes` / `createContratante` / `updateContratante` / `deleteContratante` | CRUD → `Paginated<ContratanteRow>` / `ContratanteRow` / `{ id }` |
| 11 Auditoría | `listAuditoria` | `ListAuditoriaInput` → `Paginated<AuditoriaRow>` |
| 12 Seguridad | `listAdmins` / `createAdmin` / `disableAdmin` / `enableAdmin` | gestión de admins vía service role |
| | `enrollMfa` / `verifyMfaEnrollment` / `listMfaFactors` / `unEnrollMfa` | MFA TOTP |
| | `logoutAll` | `()` → `null` (revoca refresh tokens) |

**Capa server-side (`src/lib/`)**: `env` (zod perezoso), `errors` (`AppError` + subclases
por `ErrorCode`), `result` (`safeAction`), `supabase/service` (service role) y
`supabase/auth` (`requireAdmin`, `createSessionClient`, `toAdminInfo`), `audit`
(`registrarAuditoria`, `getClientIp`), `guard` (anti-IDOR: `requireRow` / `requireUsuario`
/ `requireContratante` / `assertNotResolved`), `validation` (zod schemas), `phone`
(E.164 espejo JS), `pagination`, `twilio` (backoff ante 429), `elevenlabs`,
`join` (`resolverUsuarios`, `conUsuarioResuelto`), `rate-limit` (login/MFA + lockout).

**Worker (`src/worker/`)**: `index.ts` (entrada Railway `npm run worker`, `setInterval`
configurable por `WORKER_SYNC_INTERVAL_MS`, primera corrida inmediata) + `sync.ts`
(`syncLlamadas` upsert idempotente por `twilio_call_sid` con cursor `StartTime >` y
solape 5 min + backfill inicial 24h; `syncWhatsAppMessages` persiste en `whatsapp_mensajes`
(upsert por `sid`, ligado E.164); `syncCreditos` muestrea ElevenLabs solo si cambió;
`purgeLogsFallback` opcional). Paginación nativa Twilio (`nextPage()`) + `withNetworkTimeout`
(`src/lib/withTimeout.ts`) para no colgarse. Ver ADR-014/015/024.

### Contratos añadidos en el follow-up de backend

- **`getLlamada({ id })`** → `ActionResult<LlamadaRow>`: lectura de una llamada por
  id para la vista de detalle (`/llamadas/[id]`). Devuelve el Row base (sin join
  decorativo de nombre/teléfono).
- **Tipos `*ListItem`** (joins decorativos de solo lectura): `LlamadaListItem`,
  `FeedbackListItem`, `AlertaListItem`, definidos como `XRow & UsuarioResuelto`.
  `UsuarioResuelto = { usuario_nombre?: string | null; usuario_telefono?: string | null }`.
  Se rellenan con `src/lib/join.ts` (`resolverUsuarios` hace **una** consulta por
  página — evita N+1 — y `conUsuarioResuelto` mezcla los campos; si el join falla se
  devuelve el listado sin esos campos, no se tumba la acción).
- **`AdminInfo.mfaEnabled` real**: `listAdmins` ya no infiere `false`; consulta
  `auth.admin.mfa.listFactors({ userId })` por admin y devuelve `true` si existe al
  menos un factor `verified` (mejor-esfuerzo: si GoTrue falla, queda `false`).
- **`ResumenKpi.llamadasPorDia?`**: serie `{ fecha: string; total: number }[]` de los
  últimos 7 días (UTC) para graficar tendencia. Tipado opcional, pero `getResumen`
  **siempre** lo devuelve (rellena días sin llamadas con `total: 0`).

### Esquema de BD (nuevo, entregado por `bd`)

#### `public.llamadas` (0001)
Historial de llamadas (Twilio + ElevenLabs).
- `id uuid PK`, `twilio_call_sid text UNIQUE` (clave natural del upsert),
  `elevenlabs_conversation_id text`, `usuario_id uuid REFERENCES usuarios(id)` (nullable,
  se liga por teléfono E.164), `from_number text`, `to_number text`,
  `direccion` CHECK (`entrante`|`saliente`), `tipo_llamada` CHECK (`normal`|`recordatorio`|`emergencia`),
  `estado` CHECK (`queued`|`ringing`|`in-progress`|`completed`|`busy`|`failed`|`no-answer`|`canceled`),
  `duracion integer` (segundos), `costo numeric`, `fecha_inicio timestamptz`, `fecha_fin timestamptz`,
  `created_at timestamptz DEFAULT now()`.

#### `public.auditoria_admin` (0002, ampliada en 0007)
Rendición de cuentas de acciones admin (distinta de `logs`).
- `id uuid PK`, `admin_id uuid NOT NULL REFERENCES auth.users(id)`,
  `accion` CHECK (`crear`|`editar`|`desactivar`|`resolver`|`eliminar`),
  `entidad` CHECK (`usuario`|`cuidador`|`feedback`|`alerta`|`contratante`|`admin`),
  `entidad_id text`, `antes jsonb`, `despues jsonb`, `ip inet`, `created_at timestamptz`.
- Índices: `(created_at DESC)`, `(entidad)`.
- 0007 reemplaza el CHECK de `entidad` (localizado por catálogo, idempotente) para
  incluir `'admin'`.

#### Índices de `logs` (0003)
`logs_created_at_idx (created_at DESC)`, `logs_servicio_idx (servicio)`, `logs_nivel_idx (nivel)`.

#### Purga 72h (0004)
`pg_cron` job `purga-logs` cada hora (`0 * * * *`): `DELETE FROM public.logs WHERE created_at < now() - interval '72 hours'`.

#### RLS rol `admin` (0005)
- Rol `admin` `NOLOGIN` concedido a `authenticator`; `USAGE` en `public`.
- **Lectura + escritura (FOR ALL)**: `usuarios`, `cuidadores`, `contratantes`, `feedback`, `alertas_bienestar`, `auditoria_admin`.
- **Solo lectura (SELECT)**: `recordatorios`, `memoria_usuario`, `bitacora`, `historial_creditos`, `logs`, `llamadas`.
- `historia_vida` **excluida** (cubierta por cifrado 0008, ADR-010/020).

#### Función E.164 (0006)
`public.normalizar_telefono_e164(text) → text` — `IMMUTABLE`, `STRICT`, `PARALLEL SAFE`.
Normaliza números **mexicanos** a `+52XXXXXXXXXX`; devuelve `NULL` si no es
reconocible como mexicano (reglas: `52`+10, `521`+10, 10 nacionales). No cubre
`044`/`045` ni `+1` EE.UU.

#### Cifrado de columnas TCE (0008)
`pgsodium` + Vault (`senioria_tce_v1`, AEAD `aead-det`) sobre:
`memoria_usuario.contenido`, `alertas_bienestar.mensaje`, `historia_vida.contenido`.
Cifra al escribir y descifra al leer (transparente para `service_role`). Requiere
`pgsodium`/`vault` habilitadas y manejo de datos previos en claro (volcado/reinserción).
Ver ADR-020 y `supabase/README.md` §9.

#### `public.whatsapp_mensajes` (0009)
Historial local persistente de mensajes WhatsApp (decisión del PO, ADR-014). **Creada**
(0009). Forma final (espejo del contrato `WhatsAppMensaje` y de los campos de Twilio):
- `id uuid PK`, `sid text UNIQUE` (Twilio Message SID, clave natural del upsert del worker),
  `usuario_id uuid REFERENCES usuarios(id)` (nullable, se liga por E.164),
  `from_number text`, `to_number text`, `direccion` CHECK (`entrante`|`saliente`),
  `cuerpo text`, `estado text`, `num_media integer NOT NULL DEFAULT 0`, `fecha_envio timestamptz`,
  `created_at timestamptz DEFAULT now()`.
- Índices: `(usuario_id)`, `(fecha_envio DESC)`, `(created_at DESC)`, `(usuario_id, fecha_envio DESC)`.
- RLS: solo lectura al rol `admin` (patrón 0005); escribe el worker vía `service_role`.
- **Retención 180 días** (LFPDPPP): purga vía `pg_cron` (`purga-whatsapp-mensajes`, cada hora).

---

## 6. Bloqueos y riesgos

### Riesgos de SecDevOps (consolidados)

1. **`npm audit`: 1 high en Next 14/15** — solo corregible con **Next 16** (breaking).
   Incluye `GHSA-ffhc-5mcf-pf4q` (XSS en App Router al usar CSP con nonces, mecanismo
   que implementa `src/middleware.ts`). Next fijado a **14.2.35**. Mitigación: no exponer
   el dashboard sin el resto de controles (auth dura, CSP, RLS, service-role only) y
   programar migración a Next 16. Ver ADR-019 y `CLAUDE.md` §7.
2. **Migración 0008 sin validar** — pgsodium/Vault no se probó contra un proyecto
   Supabase vivo. Requiere: extensiones habilitadas, manejo de **datos previos en claro**
   (volcado/reinserción), y confirmar que PostgREST devuelve el texto descifrado. Fallback
   (cifrado en app / pgcrypto) **documentado pero no implementado**. Ver ADR-020.
3. **Rate limiting en memoria** — almacén por instancia; en Railway multi-instancia el
   límite **no es global** (un atacante podría rotar réplicas). Mejora: Upstash Redis.
   Ver ADR-021, `SECURITY.md` §11 y `CLAUDE.md` §8.
4. **MFA TOTP vs Email OTP** — ✅ resuelto por el PO (TOTP confirmado). Ver ADR-013.
5. **HSTS con dominio Railway default** — el PO decidió usar `*.up.railway.app` (sin
   dominio propio). `next.config.mjs` ya está corregido (HSTS **sin** `preload`/
   `includeSubDomains`, TODO en `allowedOrigins` para el dominio público). Falta setear
   el dominio real `https://<app>.up.railway.app` antes del primer deploy. Ver ADR-023
   y `CLAUDE.md` §4.
6. **`glob` (dev-only)** — el audit completo (con dev) añade 3 high más vía `glob@10`
   arrastrado por `eslint-config-next@14`. Solo build/CI, no runtime; excluido del audit
   de CI con `--omit=dev`. Ver `CLAUDE.md` §7.
7. **Persistencia WhatsApp (0009)** ✅ — `whatsapp_mensajes` creado, worker sincroniza
   (upsert por `sid`) y `getHiloWhatsApp` sirve desde BD. Ver ADR-014.
8. **Alta de admins nominados pendiente** — 1 admin + 3 devs (todos rol `admin`), emails
   por recibir; falta bootstrap del primer admin. Ver §8.
9. **Backfill de `elevenlabs_conversation_id` pendiente** — ~10 llamadas existentes sin
   ligar; el webhook de `senior-ia` solo liga llamadas futuras. Ver ADR-015.
10. **Ligado E.164 solo cubre números mexicanos** — números `whatsapp:+521...` (prefijo
    legado) o no mexicanos quedan sin ligar a usuario y se loguea warning (llamadas/mensajes
    con `usuario_id NULL`, no aparecen en ningún hilo). Evaluar cobertura internacional.
    Ver ADR-007.

### Observaciones menores (frontend / backend follow-up)

- **Icono semántico en `/llamadas`**: el enlace "ver detalle" usa `MessageSquareText`
  (semántica de mensaje/transcript), cuando debería ser un icono de navegación
  (p. ej. `ArrowUpRight` / `Eye`). Cosmético/accesibilidad.
- **`getLlamada` sin `usuario_nombre`**: devuelve `LlamadaRow` (sin join decorativo),
  por lo que el detalle de llamada muestra solo números y no el nombre resuelto del
  usuario (el join sí se aplica en el listado).
- **`llamadasPorDia` opcional vs siempre devuelto**: tipado como `?` en `ResumenKpi`,
  pero `getResumen` lo devuelve siempre; el frontend lo renderiza siempre. Inconsistencia
  menor de contrato.
- **Zona horaria UTC en gráfica**: `llamadasPorDia` usa `toISOString().slice(0,10)`
  (días UTC), etiquetado "UTC". Vinculado a ADR-018 (ventanas UTC).
- **`seguridad.ts` aún audita con `entidad='usuario'`**: aunque 0007 ya permite `'admin'`
  en el CHECK, las acciones de admin siguen escribiendo `'usuario'`. Pendiente actualizar
  el código para usar `'admin'`. Ver ADR-016.
- **`resumen.ts` conserva bucle de paginación manual muerto**: tras la corrección de
  `listTwilioMessages` (agrega todas las páginas internamente y devuelve
  `nextPageToken: null`), el `do/while` con `pageToken` de `getResumen` ejecuta una sola
  iteración. Funcional (conteo correcto con tope de páginas), pero el param `pageToken`
  está deprecado y se ignora; limpiar.
- **Copy desactualizada en `/mensajes`**: `src/app/(dashboard)/mensajes/page.tsx` aún dice
  "Hilos de WhatsApp por usuario (en vivo desde Twilio)" cuando `getHiloWhatsApp` ya sirve
  desde BD local (`whatsapp_mensajes`). Cosmético; actualizar el texto.

### Riesgos / pendientes generales (heredados del plan)
- Cifrado a nivel de columna aplicado (0008), pero **sin validar** en proyecto real.
- Headers CSP/HSTS + rate-limit + lockout implementados; **rate-limit es en memoria**.
- Cumplimiento LFPDPPP: aviso de privacidad, consentimiento, minimización, retención por
  tabla y backups documentados en `SECURITY.md`; quedan pendientes organizativos
  (aviso formal, responsable de datos, canal ARCO, borrado seguro).
- `npm audit` + parches de Next.js en CI (no-fail configurable, ADR-022).

---

## 7. Checklist de configuración manual (Supabase Dashboard)

> Pendientes de verificar/ejecutar por `secdevops` u orquestador en el entorno real.
> `[x]` = **confirmado como requerido por el backend** (aún por ejecutar en el entorno real).

- [x] **MFA TOTP** (✅ confirmado por el PO, ver ADR-013): Dashboard → Authentication → Multi-factor auth → habilitar **TOTP**.
- [x] **Confirmación de email obligatoria**: el login exige email confirmado; `createAdmin` usa `email_confirm: true` (service role).
- [x] **Signup público deshabilitado**: Authentication → Providers → Email → desactivar "Allow new users to sign up".
- [x] **Custom Access Token Hook** (mapea `app_metadata.role='admin'` → `role='admin'`):
  pegar en Authentication → Hooks el SQL del README §4a
  (`public.custom_access_token_hook(event jsonb)`), y `GRANT EXECUTE` a `supabase_auth_admin`.
- [x] **Extensión `pg_cron` habilitada**: Database → Extensions → `pg_cron` (o confirmar disponible).
- [x] **Aplicar migraciones en orden** (0001–0009) vía Supabase CLI `db push` o SQL Editor (0009 = `whatsapp_mensajes`).
- [x] **Extensiones `pgsodium` + `vault` habilitadas** (para 0008): Database → Extensions.
- [ ] **Verificar que el backend de voz no usa llaves `anon`/`authenticated`** contra las tablas con RLS antes de aplicar 0005 en prod.
- [ ] **Migración 0008 con datos previos**: confirmar datos en claro en las columnas a cifrar
      y ejecutar el procedimiento de volcado/reinserción (ver `0008` y README §9) antes de aplicar.
- [ ] **Variables de entorno** (Railway, dashboard): `NEXT_PUBLIC_SUPABASE_URL`,
      `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` (opcional), `TWILIO_ACCOUNT_SID`,
      `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `ELEVENLABS_API_KEY`,
      `ELEVENLABS_AGENT_ID`, `WORKER_SYNC_INTERVAL_MS`, `WORKER_LOGS_PURGE_ENABLED`,
      `RATE_LIMIT_LOGIN_*`, `RATE_LIMIT_MFA_*`, y opcionales de cookie (`COOKIE_SECURE`;
      **sin** `COOKIE_DOMAIN`, cookies host-only en Railway). Ver `.env.example`.
- [ ] **Railway — dos servicios** (`web` + `worker`): `web` = `npm run start` + healthcheck
      `/api/health`; `worker` = `npm run worker` sin puerto/healthcheck HTTP. Ver `railway.json`,
      `Procfile` y `CLAUDE.md` §4.
- [ ] **`allowedOrigins` en `next.config.mjs`**: la config ya está lista (HSTS **sin**
      `preload`/`includeSubDomains`; TODO en `allowedOrigins` para el dominio público de
      Railway `https://<app>.up.railway.app`, sin dominio propio, ADR-023). Solo falta
      reemplazar `<app>` por el nombre real del servicio y descomentar antes del primer
      deploy. El hostname interno `*.railway.internal` fue **eliminado** (no va en
      `allowedOrigins`, que espera el dominio PÚBLICO).
- [ ] **CI**: confirmar var de repo `ALLOW_AUDIT_FAIL` (por defecto `true`) para el paso de
      audit no-fail (ADR-022).
- [ ] **Alta de admins nominados**: bootstrap del 1º admin y alta de los 4 (1 admin +
      3 devs) vía `createAdmin` (emails pendientes de recibir). Todos rol `admin`.

---

## 8. Decisiones del PO (estado)

> Estado de las 5 preguntas abiertas tras la ronda de decisiones del PO (2026-09-02).

| # | Pregunta | Estado | Resolución |
|---|---|---|---|
| 1 | MFA: TOTP vs Email OTP | ✅ RESUELTA | **TOTP** (más seguro y nativo en Supabase). Ver ADR-013. |
| 2 | Admins nominados | 🟡 PARCIALMENTE RESUELTA | **1 admin + 3 devs**, todos con **permisos completos** (rol único `admin`; la distinción admin/dev es humana, no de permisos). **Emails pendientes de recibir**; falta bootstrap del primer admin + alta de los 4 vía `createAdmin`/script. Sin rol "dev" diferenciado por ahora. |
| 3 | Dominio de producción | ✅ RESUELTA | **Sin dominio propio** por ahora → dominio default Railway (`*.up.railway.app`). HSTS sin `preload`/`includeSubDomains`, `allowedOrigins` = Railway, cookies host-only (sin `COOKIE_DOMAIN`). Re-evaluar al tener dominio propio. Ver ADR-023. |
| 4 | Persistencia de WhatsApp | ✅ RESUELTA | **Persistir localmente**: tabla `whatsapp_mensajes` (0009) + sync en el worker + retención 180 días (LFPDPPP). Ver ADR-014. |
| 5 | Origen de `elevenlabs_conversation_id` | 🟡 PARCIAL | Implementado el ligado en el webhook `/elevenlabs-post-call` de `senior-ia` (por `usuario_id` más reciente con `elevenlabs_conversation_id IS NULL`). Cubre llamadas **futuras**; **backfill pendiente** de ~10 llamadas existentes. Ver ADR-015. |

### Pendientes restantes (consolidado)
1. **Emails de los 4 admins** (1 admin + 3 devs) — pendientes de recibir; luego bootstrap
   del primer admin y alta vía `createAdmin`/script (todos rol `admin`).
2. **Backfill de `elevenlabs_conversation_id`** — ~10 llamadas existentes sin ligar; el
   webhook de `senior-ia` solo liga llamadas futuras (ADR-015).
3. **Ajuste de dominio Railway**: setear el dominio real en `next.config.mjs`
   (`allowedOrigins`) y confirmar cookies host-only. La config ya está lista (HSTS sin
   `preload`/`includeSubDomains`). Ver ADR-023.
4. **Números no mexicanos / `whatsapp:+521...` sin ligar** — el ligado por E.164 solo
   cubre mexicanos; se loguea warning y el registro queda con `usuario_id NULL`. Evaluar
   cobertura para números internacionales (ADR-007/ADR-015).
5. **Commit del trabajo** — el repo sigue **untracked**; pendiente decisión de commit/push
   del orquestador (heredado).

---

*Última actualización: 2026-09-02 — ronda de depuración: worker de sync verificado
funcional (paginación Twilio camelCase + `withNetworkTimeout`), bug `hoyIso` corregido,
persistencia WhatsApp 0009 implementada de punta a punta, ligado `elevenlabs_conversation_id`
implementado en webhook (backfill pendiente de ~10 existentes). Estado previo: TODAS las
fases (BD 0001–0008, backend + follow-up, frontend + polish, SecDevOps) completadas; build
Next.js **verde** (14.2.35, 17 páginas). El código sigue **NO commiteado** (untracked;
pendiente decisión de commit del orquestador).*
