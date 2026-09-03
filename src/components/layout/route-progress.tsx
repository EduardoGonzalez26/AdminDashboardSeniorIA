"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Barra de progreso superior (estilo "nprogress") que da feedback visual en los
 * cambios de ruta. Es ligera y no bloqueante:
 * - `pointer-events-none` para no interceptar clics.
 * - `aria-hidden` porque es decorativa (no anuncia progreso falso a lectores).
 * - Respeta `prefers-reduced-motion` vía `motion-reduce:transition-none`.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const [visible, setVisible] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const firstRender = React.useRef(true);

  React.useEffect(() => {
    // No mostrar la barra en el montaje inicial (primera carga de la app).
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }

    let alive = true;
    setVisible(true);
    setProgress(25);

    const timers = [
      window.setTimeout(() => alive && setProgress(70), 150),
      window.setTimeout(() => alive && setProgress(90), 450),
      window.setTimeout(() => alive && setProgress(100), 700),
      window.setTimeout(() => {
        if (!alive) return;
        setVisible(false);
        setProgress(0);
      }, 950),
    ];

    return () => {
      alive = false;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [pathname]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5"
    >
      <div
        className={cn(
          "h-full w-full bg-primary transition-[width,opacity] duration-300 ease-out motion-reduce:transition-none",
          visible ? "opacity-100" : "opacity-0",
        )}
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
