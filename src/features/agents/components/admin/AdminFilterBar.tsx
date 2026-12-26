"use client";

import { useState, useEffect, useRef } from "react";
import { Search } from "lucide-react";
import { useAgentOptions } from "../../hooks/use-admin-agents";
import { fieldCls } from "../shared";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ClearFiltersButton } from "@/components/common/clear-filters-button";

export interface FilterField {
  name: string;
  label: string;
  type: "text" | "date" | "select" | "agent";
  options?: { value: string; label: string }[];
}

interface Props {
  fields: FilterField[];
  values: Record<string, string>;
  onApply: (values: Record<string, string>) => void;
}

/** Filters auto-apply immediately for selects/dates and debounced (300ms) for text inputs. */
export function AdminFilterBar({ fields, values, onApply }: Props) {
  const [draft, setDraft] = useState<Record<string, string>>(values);
  const [prevValues, setPrevValues] = useState(values);
  const { data: agents } = useAgentOptions();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (values !== prevValues) {
    setPrevValues(values);
    setDraft(values);
  }

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const set = (name: string, value: string, debounce = false) => {
    const next = { ...draft, [name]: value };
    setDraft(next);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (debounce) {
      debounceRef.current = setTimeout(() => onApply(next), 300);
    } else {
      onApply(next);
    }
  };

  const hasActive = Object.values(draft).some((v) => Boolean(v?.trim()));

  return (
    <div className="flex flex-wrap items-end gap-3 px-4 py-3 sm:px-5">
      {fields.map((f) => (
        <div key={f.name} className="flex min-w-[10rem] flex-1 flex-col gap-1 text-xs font-medium text-neutral-600 sm:flex-none">
          <span>{f.label}</span>
          {f.type === "select" || f.type === "agent" ? (
            <div className="w-52">
              <Select
                className="h-10 rounded-xl"
                value={draft[f.name] ?? ""}
                onValueChange={(val) => set(f.name, val)}
                searchable={f.type === "agent"}
                portal={true}
                options={[
                  { value: "", label: "All" },
                  ...(f.type === "agent"
                    ? (agents ?? []).map((a) => ({
                        value: a.id,
                        label: `${a.name}${a.agentCode ? ` (${a.agentCode})` : ""}`,
                      }))
                    : (f.options ?? [])),
                ]}
                aria-label={f.label}
              />
            </div>
          ) : f.type === "text" ? (
            <div className="w-52">
              <Input
                leftIcon={<Search className="h-4 w-4" />}
                value={draft[f.name] ?? ""}
                onChange={(e) => set(f.name, e.target.value, true)}
                placeholder={`Search ${f.label.toLowerCase()}...`}
                className="h-10 text-xs"
              />
            </div>
          ) : (
            <input
              className={fieldCls}
              type={f.type}
              value={draft[f.name] ?? ""}
              onChange={(e) => set(f.name, e.target.value)}
            />
          )}
        </div>
      ))}
      {hasActive && (
        <ClearFiltersButton
          onClick={() => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            setDraft({});
            onApply({});
          }}
        />
      )}
    </div>
  );
}
