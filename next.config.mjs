/**
 * Configuración de Next.js — Senior-IA Dashboard.
 *
 * Aquí se declaran los headers de seguridad ESTÁTICOS (iguales para toda
 * petición). La `Content-Security-Policy` se genera DINÁMICAMENTE en
 * `src/middleware.ts` con un `nonce` único por petición (necesario porque
 * Next.js App Router inyecta scripts inline en producción; sin nonce, una CSP
 * `script-src 'self'` estricta rompería la hidratación). Ver la función
 * `buildCsp()` en el middleware para la política completa.
 *
 * HSTS: se usa el dominio default de Railway (`*.up.railway.app`), que es un
 * dominio COMPARTIDO entre proyectos. Por eso NO se envían `preload` ni
 * `includeSubDomains` (afectarían a otros tenants de `*.up.railway.app`).
 * Cuando exista un DOMINIO PROPIO (p. ej. `admin.senior-ia.mx`), re-activar:
 *   `max-age=63072000; includeSubDomains; preload`
 * y registrar el dominio en hstspreload.org.
 */

/**
 * Orígenes permitidos para invocar Server Actions (anti-CSRF de Next.js).
 * El valor por defecto es "same-origin". Aquí se lista el entorno local y se
 * deja un TODO claro para producción.
 */
const ALLOWED_ACTION_ORIGINS = [
  "http://localhost:3000",
  // TODO (secdevops): REEMPLAZAR `<app>` por el nombre real del servicio y
  // DESCOMENTAR antes del primer deploy a producción. Por ahora NO hay dominio
  // propio: se usará el dominio default de Railway (protocolo https:// y SIN
  // barra final):
  //   "https://<app>.up.railway.app",
  // TODO (secdevops): al llegar el DOMINIO PROPIO (p. ej. admin.senior-ia.mx),
  // reemplazar la entrada de Railway por el dominio definitivo.
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Strict-Transport-Security",
            // Sin `includeSubDomains` ni `preload`: dominio compartido de
            // Railway (*.up.railway.app). Re-activar ambos al tener DOMINIO
            // PROPIO (ver nota al inicio del archivo).
            value: "max-age=63072000",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },

  experimental: {
    serverActions: {
      allowedOrigins: ALLOWED_ACTION_ORIGINS,
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
