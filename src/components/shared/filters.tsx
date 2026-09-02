"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type FilterOption = { value: string; label: string };

export type FilterDef =
  | { type: "search"; key: string; placeholder: string }
  | {
      type: "select";
      key: string;
      placeholder: string;
      options: FilterOption[];
    }
  | { type: "date"; key: string; placeholder: string };

function SearchFilter({
  def,
  value,
  onApply,
}: {
  def: Extract<FilterDef, { type: "search" }>;
  value: string;
  onApply: (key: string, value: string | null) => void;
}) {
  const [text, setText] = React.useState(value);

  React.useEffect(() => {
    setText(value);
  }, [value]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      if (text !== value) onApply(def.key, text || null);
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className="relative w-full sm:w-64">
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={def.placeholder}
        className="pl-8"
        aria-label={def.placeholder}
      />
    </div>
  );
}

function SelectFilter({
  def,
  value,
  onApply,
}: {
  def: Extract<FilterDef, { type: "select" }>;
  value: string;
  onApply: (key: string, value: string | null) => void;
}) {
  return (
    <Select
      value={value || "all"}
      onValueChange={(v) => onApply(def.key, v === "all" ? null : v)}
    >
      <SelectTrigger className="w-full sm:w-44" aria-label={def.placeholder}>
        <SelectValue placeholder={def.placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">Todos</SelectItem>
        {def.options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function DateFilter({
  def,
  value,
  onApply,
}: {
  def: Extract<FilterDef, { type: "date" }>;
  value: string;
  onApply: (key: string, value: string | null) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <label className="text-xs text-muted-foreground">{def.placeholder}</label>
      <input
        type="date"
        value={value}
        onChange={(e) => onApply(def.key, e.target.value || null)}
        className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      />
    </div>
  );
}

export function FiltersBar({ filters }: { filters: FilterDef[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const apply = React.useCallback(
    (key: string, value: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
      params.delete("page");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    },
    [router, pathname, searchParams],
  );

  const hasActive = filters.some((f) => {
    const v = searchParams.get(f.key);
    return v !== null && v !== "";
  });

  const clearAll = () => router.replace(pathname);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {filters.map((f) => {
        if (f.type === "search") {
          return (
            <SearchFilter
              key={f.key}
              def={f}
              value={searchParams.get(f.key) ?? ""}
              onApply={apply}
            />
          );
        }
        if (f.type === "date") {
          return (
            <DateFilter
              key={f.key}
              def={f}
              value={searchParams.get(f.key) ?? ""}
              onApply={apply}
            />
          );
        }
        return (
          <SelectFilter
            key={f.key}
            def={f}
            value={searchParams.get(f.key) ?? ""}
            onApply={apply}
          />
        );
      })}
      {hasActive ? (
        <Button variant="ghost" size="sm" onClick={clearAll}>
          <X className="h-4 w-4" />
          Limpiar
        </Button>
      ) : null}
    </div>
  );
}
