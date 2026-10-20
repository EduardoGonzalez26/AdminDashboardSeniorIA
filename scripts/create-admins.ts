/**
 * Bootstrap one-off: alta de los admins nominados vía service role.
 *
 * El signup público está DESHABILITADO y `createAdmin` (módulo Seguridad)
 * requiere una sesión de admin existente. Este script resuelve el "huevo y la
 * gallina" creando las cuentas iniciales directamente con el service role.
 *
 * Decisión del PO: 1 admin + 3 devs con rol `admin` (permisos completos) y
 * 1 manager (`xavier`) con rol `manager` (solo lectura + exportar PDF).
 *
 * Uso (NUNCA hardcodees la contraseña; va por entorno):
 *   echo 'BOOTSTRAP_ADMIN_PASSWORD=<temporal>' >> .env
 *   npm run create-admins
 *
 * Requiere en .env: NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.
 */
import "dotenv/config";
import { getServiceClient } from "@/lib/supabase/service";

const NOMINADOS: ReadonlyArray<{ email: string; role: "admin" | "manager" }> = [
  { email: "jorge@webi.mx", role: "admin" },
  { email: "axel@webi.mx", role: "admin" },
  { email: "diego.carrillo@webi.mx", role: "admin" },
  { email: "eduardo@webi.mx", role: "admin" },
  { email: "xavier@webi.mx", role: "manager" },
];

async function main(): Promise<void> {
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!password) {
    console.error("[create-admins] Falta BOOTSTRAP_ADMIN_PASSWORD en .env");
    process.exit(1);
  }

  const client = getServiceClient();
  let creados = 0;
  let existentes = 0;

  for (const { email, role } of NOMINADOS) {
    const { data, error } = await client.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role },
    });

    if (error) {
      if (/already (been )?registered/i.test(error.message)) {
        console.log(`[skip] ${email} — ya existe`);
        existentes += 1;
      } else {
        console.error(`[error] ${email} — ${error.message}`);
      }
    } else if (data?.user) {
      console.log(`[ok] ${email} (id=${data.user.id})`);
      creados += 1;
    }
  }

  console.log(`[done] ${creados} creados, ${existentes} ya existían.`);
}

main().catch((err) => {
  console.error("[create-admins] Error fatal:", err);
  process.exit(1);
});
