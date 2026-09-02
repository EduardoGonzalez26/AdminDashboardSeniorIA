"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDate, formatNumber } from "@/components/shared/format";
import type { HistorialCreditosRow } from "@/types/contracts";

export function HistorialCreditosChart({
  data,
}: {
  data: HistorialCreditosRow[];
}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  // El listado viene desc; para la gráfica cronológica invertimos a asc.
  const chartData = React.useMemo(
    () =>
      [...data]
        .sort(
          (a, b) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
        )
        .map((r) => ({
          fecha: formatDate(r.created_at),
          usados: Number(r.usados),
          total: Number(r.total),
        })),
    [data],
  );

  if (!mounted) {
    return <div className="h-72" aria-hidden="true" />;
  }

  return (
    <ResponsiveContainer width="100%" height={288}>
      <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <defs>
          <linearGradient id="fillUsados" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
            <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
        <XAxis
          dataKey="fecha"
          tickLine={false}
          axisLine={false}
          minTickGap={24}
          className="text-xs text-muted-foreground"
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={70}
          tickFormatter={(v: number) => formatNumber(v)}
          className="text-xs text-muted-foreground"
        />
        <Tooltip
          formatter={(value: number | string, name: string) => [
            formatNumber(Number(value)),
            name === "usados" ? "Usados" : "Total",
          ]}
          contentStyle={{
            borderRadius: 8,
            border: "1px solid hsl(var(--border))",
            background: "hsl(var(--popover))",
            fontSize: 12,
          }}
        />
        <Area
          type="monotone"
          dataKey="total"
          stroke="hsl(var(--muted-foreground))"
          strokeDasharray="4 4"
          fill="none"
          name="total"
        />
        <Area
          type="monotone"
          dataKey="usados"
          stroke="hsl(var(--primary))"
          fill="url(#fillUsados)"
          strokeWidth={2}
          name="usados"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
