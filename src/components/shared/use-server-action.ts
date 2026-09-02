"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/use-toast";
import type { ActionResult } from "@/types/contracts";

/**
 * Hook para invocar Server Actions desde componentes de cliente con manejo
 * uniforme de `ActionResult`: loading, toast de éxito/error y refresh del
 * árbol de Server Components para reflejar el cambio.
 */
export function useServerAction<TArgs extends unknown[], TData>(
  action: (...args: TArgs) => Promise<ActionResult<TData>>,
  options?: {
    successMessage?: string | ((data: TData) => string);
    onSuccess?: (data: TData) => void;
    refresh?: boolean;
  },
) {
  const router = useRouter();
  const [isPending, setIsPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const run = React.useCallback(
    async (...args: TArgs): Promise<TData | undefined> => {
      setIsPending(true);
      setError(null);
      try {
        const result = await action(...args);
        if (result.ok) {
          const msg =
            typeof options?.successMessage === "function"
              ? options.successMessage(result.data)
              : options?.successMessage;
          if (msg) toast({ title: msg });
          options?.onSuccess?.(result.data);
          if (options?.refresh !== false) router.refresh();
          return result.data;
        }
        const message = result.error.message;
        setError(message);
        toast({ title: "Error", description: message, variant: "destructive" });
        return undefined;
      } finally {
        setIsPending(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [action, options?.refresh, options?.successMessage],
  );

  return { run, isPending, error };
}
