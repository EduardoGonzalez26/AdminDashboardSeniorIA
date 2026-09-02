"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/components/shared/format";

export interface GastoSeries {
  hoy: number;
  semana: number;
  mes: number;
}

export function GastoBarChart({ data }: { data: GastoSeries }) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const chartData = [
    { nombre: "Hoy", gasto: data.hoy },
    { nombre: "7 días", gasto: data.semana },
    { nombre: "30 días", gasto: data.mes },
  ];

  if (!mounted) {
    return <div className="h-64" aria-hidden="true" />;
  }

  return (
    <ResponsiveContainer width="100%" height={256}>
      <BarChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
        <XAxis
          dataKey="nombre"
          tickLine={false}
          axisLine={false}
          className="text-xs text-muted-foreground"
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={70}
          tickFormatter={(v: number) => formatCurrency(v)}
          className="text-xs text-muted-foreground"
        />
        <Tooltip
          cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
          formatter={(value: number | string) => [
            formatCurrency(Number(value)),
            "Gasto",
          ]}
          contentStyle={{
            borderRadius: 8,
            border: "1px solid hsl(var(--border))",
            background: "hsl(var(--popover))",
            fontSize: 12,
          }}
        />
        <Bar
          dataKey="gasto"
          fill="hsl(var(--primary))"
          radius={[6, 6, 0, 0]}
          maxBarSize={64}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
