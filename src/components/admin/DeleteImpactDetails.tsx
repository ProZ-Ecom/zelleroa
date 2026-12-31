"use client";

import { Info } from "lucide-react";

interface DeleteImpactDetailsProps {
  info?: string;
}

/** Displays a concise info note in ConfirmDialog about linked records affected by deletion. */
export function DeleteImpactDetails({ info }: DeleteImpactDetailsProps) {
  if (!info) return null;

  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
      <p className="leading-relaxed">{info}</p>
    </div>
  );
}
