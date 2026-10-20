import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Middleware (@supabase/ssr) + CSP con nonce:
 *   1. Genera un `nonce` por petición, lo expone en la cabecera de petición
 *      `x-nonce` (Next.js App Router lo aplica automáticamente a los scripts
 *      inline que genera) y fija la cabecera `Content-Security-Policy` de la
 *      respuesta con ese nonce.
 *   2. Refresca la sesión (cookies HttpOnly).
 *   3. Verifica el rol `admin`/`manager` (claim `app_metadata.role`) y redirige
 *      a /login si no hay sesión o el usuario no tiene ninguno de los dos roles.
 *
 * El redirect del CLIENTE no es seguridad: la verificación real ocurre en cada
 * Server Action con `requireAdmin()`/`requireReadAccess()`. Esto solo protege la
 * navegación.
 */

const IS_PROD = process.env.NODE_ENV === "production";

/**
 * Política CSP.
 *
 * - PRODUCCIÓN: `script-src 'self' 'nonce-...'` (sin `unsafe-inline` ni
 *   `unsafe-eval`). Next.js añade el nonce a sus propios scripts inline; el
 *   `<script>` de tema en `src/app/layout.tsx` lo lee de `headers()`.
 * - DESARROLLO: se relaja (`unsafe-inline`/`unsafe-eval`) porque React Fast
 *   Refresh / HMR los requiere.
 * - `style-src 'unsafe-inline'`: NECESARIO para Tailwind + Radix/shadcn, que
 *   emiten atributos `style="..."` en línea. No se elimina sin rediseñar el
 *   sistema de estilos.
 * - `connect-src 'self'`: el navegador SOLO habla con este servidor (todo el
 *   acceso a Supabase/Twilio/ElevenLabs es server-side). Si en el futuro se
 *   añade Supabase en el cliente, agregar `https://*.supabase.co`.
 */
function buildCsp(nonce: string): string {
  const scriptSrc = IS_PROD
    ? `script-src 'self' 'nonce-${nonce}'`
    : `script-src 'self' 'unsafe-inline' 'unsafe-eval'`;

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    IS_PROD ? "upgrade-insecure-requests" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export async function middleware(request: NextRequest) {
  // Nonce por petición (Web Crypto; compatible con el Edge runtime del middleware).
  const nonce = crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", buildCsp(nonce));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Para refrescar sesión basta la anon key; si no existe, service role.
  const key =
    process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    // Sin configuración (build/CI) no podemos validar; dejamos pasar.
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request: { headers: requestHeaders } });
        response.headers.set("Content-Security-Policy", buildCsp(nonce));
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // IMPORTANTE: getUser() valida y refresca el token (rotación de refresh).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const role = (user?.app_metadata as { role?: unknown } | undefined)?.role;
  const hasDashboardRole = role === "admin" || role === "manager";
  const pathname = request.nextUrl.pathname;
  const isLoginPage = pathname.startsWith("/login");
  // Rutas públicas (assets, health) que no requieren auth.
  const isPublicPath =
    pathname.startsWith("/api/health") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon");

  if (!isPublicPath && !isLoginPage && !hasDashboardRole) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(loginUrl);
    redirect.headers.set("Content-Security-Policy", buildCsp(nonce));
    return redirect;
  }

  if (hasDashboardRole && isLoginPage) {
    const home = request.nextUrl.clone();
    home.pathname = "/";
    home.search = "";
    const redirect = NextResponse.redirect(home);
    redirect.headers.set("Content-Security-Policy", buildCsp(nonce));
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Ejecutar en todo EXCEPTO estáticos e imágenes.
     * Ver: https://nextjs.org/docs/app/building-your-application/routing/middleware#matcher
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
