# SECURITY.md — Seguridad y cumplimiento LFPDPPP

> Dashboard de administración **Senior-IA** (adultos mayores, México).
> Este documento describe la postura de seguridad, el tratamiento de datos
> personales conforme a la **LFPDPPP** (Ley Federal de Protección de Datos
> Personales en Posesión de los Particulares) y el plan de respuesta. Es la
> fuente de referencia para auditoría y para el equipo de operación.

---

## 1. Modelo de amenazas y superficie de ataque

| Activo | Riesgo principal | Mitigación |
|---|---|---|
| Credenciales de admin | Credential stuffing / brute force | Rate limiting + lockout, MFA TOTP, contraseña ≥12, signup off |
| PII de adultos mayores | Exposición / acceso indebido | Acceso server-side only (service role), RLS fail-closed, cifrado de columnas sensibles |
| Secretos (Twilio, ElevenLabs, Supabase) | Fuga en logs o bundle | Nunca en cliente; redacción de logs; solo variables server-side |
| Integridad de datos | IDOR / acciones no autorizadas | `requireAdmin()` en cada acción, validación `zod`, auditoría de escritura |
| Transporte | MITM / clickjacking / XSS | HTTPS, HSTS, CSP con nonce, `X-Frame-Options: DENY` |
| Sesión | Secuestro | Cookies HttpOnly/Secure/SameSite, refresh tokens rotativos, logout global |

El navegador **solo** habla con el servidor Next.js. No se expone ninguna
`anon` key ni cliente Supabase al navegador.

> **Dominio (decisión temporal)**: mientras no exista dominio propio se usa el
> dominio default de Railway (`*.up.railway.app`), que es **compartido**. Por
> eso HSTS se emite **sin `preload` ni `includeSubDomains`** (solo
> `max-age=63072000`) y las cookies son **host-only** (`COOKIE_DOMAIN` vacío).
> Al migrar a dominio propio (p. ej. `admin.senior-ia.mx`), re-activar
> `includeSubDomains` + `preload`, setear `COOKIE_DOMAIN=.senior-ia.mx` y
> actualizar `allowedOrigins`. Ver `next.config.mjs` y `CLAUDE.md` §4.

---

## 2. Aviso de privacidad (resumen LFPDPPP)

Senior-IA es el **responsable** del tratamiento de los datos personales de los
adultos mayores (usuarios) y de sus cuidadores/contratantes. Los datos se
tratan con las siguientes finalidades:

1. **Necesarias**: operación del servicio de acompañamiento por voz/WhatsApp
   (nombre, teléfono, recordatorios, memoria, alertas de bienestar).
2. **De administración**: gestión del dashboard por personal autorizado
   (consultas, resolución de quejas/alertas, edición de registros).

Derechos ARCO (Acceso, Rectificación, Cancelación, Oposición) del titular:
- **Acceso/Rectificación**: vía el módulo de usuarios del dashboard.
- **Cancelación**: desactivación (`activo=false`) + supresión segura del PII
  bajo solicitud (no borrado físico inmediato si hay obligación legal).
- **Oposición**: limitación del tratamiento de datos no esenciales.

El aviso de privacidad **completo** (texto legal, domicilio del responsable,
medios de contacto) debe publicarse como documento formal por la organización;
este repositorio documenta las **medidas técnicas** que lo sustentan.

---

## 3. Consentimiento

- El consentimiento del usuario se recaba en el **onboarding** del backend de
  voz (repositorio `senior-ia`); el dashboard **no** recaba consentimiento
  nuevo, solo administra datos ya consentidos.
- La creación de admins nominados **no** requiere consentimiento del titular
  (es una relación laboral/proveedor), pero sí **control de acceso mínimo**.

---

## 4. Minimización de datos

- El dashboard consume **solo lectura + acciones administrativas acotadas**;
  no crea datos de usuarios finales salvo lo explícitamente requerido.
- `logs` (telemetría volátil) se **redacta**: sin PII ni secretos. Los
  teléfonos se reducen a últimos 4 dígitos; sin contenido médico ni
  transcripciones (redacción en `logger.js` del backend de voz).
- El worker de sync liga llamadas por **E.164** y registra solo números
  normalizables; los números no ligables generan advertencia, no persistencia
  de PII extra.

---

## 5. Política de retención por tabla

| Tabla | Retención | Mecanismo | Fundamento |
|---|---|---|---|
| `logs` | **72 h** | `pg_cron` cada hora (migración 0004); fallback worker | Telemetría volátil; minimización |
| `auditoria_admin` | **Sin purga** | — | Rendición de cuentas / trazabilidad |
| `feedback` (fallos técnicos) | **Sin purga** | — | Errores persistentes que deben perdurar |
| `usuarios` / `memoria_usuario` / `bitacora` / `alertas_bienestar` / `historia_vida` / `recordatorios` / `historial_creditos` / `llamadas` | Duración del servicio + solicitud ARCO | Borrado/desactivación bajo solicitud | Finalidad necesaria |
| `cuidadores` / `contratantes` | Duración de la relación contractual | — | Finalidad contractual |

> **Regla**: `logs` es efímero (72 h). Lo que deba perdurar se audita en
> `auditoria_admin` o se registra en `feedback` (`tipo = fallo_tecnico`), que
> no se purga.

---

## 6. Backups

- Los backups los provee **Supabase** (Point-in-Time Recovery según plan). Los
  backups heredan el **TDE en reposo** de Supabase (cifrado en disco).
- Las columnas cifradas a nivel de columna (`memoria_usuario.contenido`,
  `alertas_bienestar.mensaje`, `historia_vida.contenido`) se respaldan
  **cifradas**; la clave de Vault debe respaldarse **por separado** (gestor de
  secretos) para poder restaurar.
- Recomendación: **cifrar los backups exportados** si se generan dumps
  manuales (`pg_dump`), y nunca volcarlos al repositorio.

---

## 7. PII y redacción

- **PII de usuarios finales**: nombre, teléfono (E.164), edad, ciudad,
  condición médica, contenido de memoria/biografía, mensajes de alerta.
- **Redacción en logs**: se eliminan teléfonos (últimos 4 dígitos), contenido
  médico/transcripciones y secretos (lista negra explícita de claves Twilio,
  ElevenLabs, Supabase) antes de persistir en `logs`.
- **Redacción en UI/exportaciones**: el dashboard muestra PII solo a admins
  autenticados (nunca público). Cualquier exportación debe pasar por el mismo
  control.

---

## 8. Secretos y gestión de claves

- Solo en variables de entorno **server-side** (Railway). Nunca en el bundle
  del cliente, nunca en el repo (ver `.gitignore` y `.env.example`).
- **Separación de entornos**: dev / staging / prod con secretos distintos.
- **Rotación**: al rotar una clave (Twilio/ElevenLabs/Supabase), actualizar
  Railway y reiniciar los servicios. La rotación de la clave de Vault se trata
  en `supabase/README.md` §9.2.

---

## 9. Reporte de vulnerabilidades / divulgación responsable

Reportar hallazgos de seguridad **en privado** (no issues públicos) al
responsable de SecDevOps. Flujo:
1. Triaje (severidad, explotabilidad).
2. Contención (bloqueo/config si aplica).
3. Corrección + test.
4. Despliegue + nota interna.
5. Auditoría post-incidente en `auditoria_admin`.

---

## 10. Nota sobre la CSP y el runtime de Next.js

La CSP se emite con un `nonce` por petición desde `src/middleware.ts` (ver
`buildCsp()`); en producción `script-src` NO incluye `unsafe-inline` ni
`unsafe-eval`. Se verificó en runtime que Next.js 14.2.35 auto-aplica el nonce
a sus scripts inline (`self.__next_f.push(...)`) y al `<script>` de tema.

> Advertencia: Next 14/15 tiene un advisory de XSS específico del uso de nonces
> en App Router (`GHSA-ffhc-5mcf-pf4q`), corregido solo en Next 16. El nonce
> endurece la CSP pero **no** elimina ese riesgo de runtime; se mitiga con el
> resto de controles (server-side only, RLS, auth dura) y se planifica la
> migración a Next 16. Ver `CLAUDE.md` §7.

## 11. Cumplimiento y pendientes

- [ ] Publicar el **aviso de privacidad** formal (texto legal) en la
      organización.
- [ ] Definir el **responsable de datos** y el canal de solicitudes ARCO.
- [ ] Implementar **borrado seguro** (cancelación ARCO) con auditoría.
- [ ] Confirmar pgsodium/Vault y aplicar `0008` en el proyecto Supabase real
      (ver `supabase/README.md` §9.3).
- [ ] Sustituir el rate limiting en memoria por **Upstash Redis** si se escala
      a multi-instancia.
- [ ] Rotar claves tras cualquier incidente o cambio de personal con acceso.
