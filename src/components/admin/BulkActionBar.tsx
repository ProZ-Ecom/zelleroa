"use client";

import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BulkActionBarProps {
  selectedCount: number;
  onClear: () => void;
  onDelete: () => void;
  isDeleting?: boolean;
  itemLabel?: string;
}

/** Contextual toolbar shown when rows are selected in an admin DataTable. */
export function BulkActionBar({
  selectedCount,
  onClear,
  onDelete,
  isDeleting,
  itemLabel = "selected",
}: BulkActionBarProps) {
  if (selectedCount <= 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs">
      <div className="flex items-center gap-3">
        <span className="font-semibold text-red-900">
          {selectedCount} {itemLabel}
        </span>
        <button
          type="button"
          onClick={onClear}
          disabled={isDeleting}
          className="inline-flex items-center gap-1 font-medium text-neutral-600 hover:text-neutral-900 cursor-pointer disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          Clear
        </button>
      </div>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        onClick={onDelete}
        isLoading={isDeleting}
        className="h-8 gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
      >
        <Trash2 className="h-3.5 w-3.5" />
        Delete Selected ({selectedCount})
      </Button>
    </div>
  );
}
