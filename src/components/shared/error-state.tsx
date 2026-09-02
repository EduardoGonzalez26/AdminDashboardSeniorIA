"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ErrorState({
  message,
  retry,
  className,
}: {
  message?: string;
  retry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-destructive/40 bg-destructive/5 px-6 py-14 text-center",
        className,
      )}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </span>
      <div className="space-y-1">
        <h3 className="text-sm font-semibold">No se pudo cargar la información</h3>
        {message ? (
          <p className="mx-auto max-w-sm text-sm text-muted-foreground">
            {message}
          </p>
        ) : null}
      </div>
      {retry ? (
        <Button variant="outline" size="sm" onClick={retry}>
          <RefreshCw className="h-4 w-4" />
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}
