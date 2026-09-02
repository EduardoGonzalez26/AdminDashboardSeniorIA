"use client";

import * as React from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatNumber } from "@/components/shared/format";

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

/**
 * Convierte una fecha `YYYY-MM-DD` (UTC) en una etiqueta corta "d mes" sin
 * depender de `new Date`, para evitar el corrimiento de día por la zona horaria
 * local del navegador.
 */
function labelDia(fecha: string): string {
  const [y, m, d] = fecha.split("-").map(Number);
  if (!y || !m || !d) return fecha;
  return `${d} ${MESES_CORTOS[m - 1] ?? ""}`;
}

export function LlamadasTendenciaChart({
  data,
}: {
  data: { fecha: string; total: number }[];
}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const chartData = React.useMemo(
    () =>
      (data ?? []).map((p) => ({
        fecha: labelDia(p.fecha),
        total: Number(p.total) || 0,
      })),
    [data],
  );

  if (!mounted) {
    return <div className="h-64" aria-hidden="true" />;
  }

  return (
    <ResponsiveContainer width="100%" height={256}>
      <LineChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
        <XAxis
          dataKey="fecha"
          tickLine={false}
          axisLine={false}
          minTickGap={12}
          className="text-xs text-muted-foreground"
        />
        <YAxis
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width={32}
          tickFormatter={(v: number) => formatNumber(v)}
          className="text-xs text-muted-foreground"
        />
        <Tooltip
          cursor={{ stroke: "hsl(var(--muted-foreground))", strokeDasharray: "3 3" }}
          formatter={(value: number | string) => [
            formatNumber(Number(value)),
            "Llamadas",
          ]}
          contentStyle={{
            borderRadius: 8,
            border: "1px solid hsl(var(--border))",
            background: "hsl(var(--popover))",
            fontSize: 12,
          }}
        />
        <Line
          type="monotone"
          dataKey="total"
          stroke="hsl(var(--primary))"
          strokeWidth={2}
          dot={{ r: 3, fill: "hsl(var(--primary))", strokeWidth: 0 }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
