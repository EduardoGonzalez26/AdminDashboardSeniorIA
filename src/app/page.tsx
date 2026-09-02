import { redirect } from "next/navigation";

/**
 * Ruta raíz: redirige al resumen (módulo principal del dashboard).
 */
export default function HomePage() {
  redirect("/resumen");
}
