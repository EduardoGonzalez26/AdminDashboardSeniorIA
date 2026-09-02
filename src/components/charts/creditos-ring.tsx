"use client";

import * as React from "react";
import { RadialBar, RadialBarChart, PolarAngleAxis, ResponsiveContainer } from "recharts";

export function CreditosRing({
  usados,
  total,
}: {
  usados: number | null;
  total: number | null;
}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="h-44" aria-hidden="true" />;
  }

  const pct =
    total != null && total > 0 && usados != null
      ? Math.min(100, Math.max(0, (usados / total) * 100))
      : null;

  const color =
    pct == null ? "hsl(var(--muted-foreground))"
    : pct >= 85 ? "hsl(var(--destructive))"
    : pct >= 65 ? "hsl(48 96% 53%)" // ámbar
    : "hsl(var(--primary))";

  const data = [{ value: pct ?? 0 }];

  return (
    <div className="relative h-44">
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart
          data={data}
          innerRadius="72%"
          outerRadius="100%"
          startAngle={90}
          endAngle={-270}
        >
          <PolarAngleAxis
            type="number"
            domain={[0, 100]}
            angleAxisId={0}
            tick={false}
          />
          <RadialBar
            dataKey="value"
            cornerRadius={12}
            fill={color}
            background={{ fill: "hsl(var(--muted))" }}
            angleAxisId={0}
          />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums">
          {pct == null ? "—" : `${Math.round(pct)}%`}
        </span>
        <span className="text-xs text-muted-foreground">créditos usados</span>
      </div>
    </div>
  );
}
