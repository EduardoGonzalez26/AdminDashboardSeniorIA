import type { Metadata } from "next";
import { headers } from "next/headers";
import { Toaster } from "@/components/ui/toaster";
import "./globals.css";

export const metadata: Metadata = {
  title: "Senior-IA · Dashboard de Administración",
  description:
    "Panel de administración de Senior-IA: usuarios, llamadas, mensajes, feedback, alertas, créditos, logs y auditoría.",
};

const themeInitScript = `(function () {
  try {
    var stored = localStorage.getItem("senioria-theme");
    var dark =
      stored === "dark" ||
      (!stored && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) document.documentElement.classList.add("dark");
  } catch (e) {}
})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Nonce inyectado por el middleware para la CSP `script-src` (evita
  // `unsafe-inline`). En build/CI puede no existir => cadena vacía (la CSP
  // en ese contexto es irrelevante, no hay navegador).
  const nonce = headers().get("x-nonce") ?? "";

  return (
    <html lang="es" suppressHydrationWarning>
      <body>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
