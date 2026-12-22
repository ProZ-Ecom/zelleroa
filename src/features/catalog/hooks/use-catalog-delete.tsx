"use client";

import { useState, useCallback } from "react";
import { toast } from "@/components/ui/Toast";
import { DeleteImpactDetails } from "@/components/admin/DeleteImpactDetails";
import { executeCatalogBulkDelete } from "@/lib/api/bulk-delete-client";

interface UseCatalogDeleteOptions {
  endpoint: string;
  itemLabel: string;
  pluralLabel: string;
  impactInfo?: string;
  onDeleted: (deletedCount: number) => void | Promise<void>;
}

interface PendingTarget {
  ids: string[];
  label?: string;
  isBulk: boolean;
}

export function useCatalogDelete({
  endpoint,
  itemLabel,
  pluralLabel,
  impactInfo,
  onDeleted,
}: UseCatalogDeleteOptions) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [target, setTarget] = useState<PendingTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openSingleDelete = useCallback((id: string, label?: string) => {
    setTarget({ ids: [id], label, isBulk: false });
  }, []);

  const openBulkDelete = useCallback(() => {
    if (selectedIds.length === 0) return;
    setTarget({ ids: selectedIds, isBulk: true });
  }, [selectedIds]);

  const close = useCallback(() => {
    if (isDeleting) return;
    setTarget(null);
  }, [isDeleting]);

  const handleConfirm = useCallback(async () => {
    if (!target || target.ids.length === 0) return;
    setIsDeleting(true);
    try {
      const result = await executeCatalogBulkDelete(endpoint, target.ids);
      if (result.failed.length === 0) {
        toast.success(
          target.isBulk ? `${pluralLabel} deleted` : `${itemLabel} deleted`,
          result.message
        );
      } else if (result.deletedCount > 0) {
        toast.warning("Partial delete", result.message);
      } else {
        toast.error(
          `Failed to delete ${target.isBulk ? pluralLabel.toLowerCase() : itemLabel.toLowerCase()}`,
          result.failed[0]?.reason || result.message
        );
      }

      if (result.deletedCount > 0) {
        const deletedSet = new Set(
          target.ids.filter((id) => !result.failed.some((f) => f.id === id))
        );
        setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
        await onDeleted(result.deletedCount);
      }
      setTarget(null);
    } catch (err) {
      toast.error(
        `Failed to delete ${target.isBulk ? pluralLabel.toLowerCase() : itemLabel.toLowerCase()}`,
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setIsDeleting(false);
    }
  }, [target, endpoint, itemLabel, pluralLabel, onDeleted]);

  const title = target
    ? target.isBulk
      ? `Delete ${target.ids.length} ${pluralLabel}?`
      : `Delete ${itemLabel}?`
    : "";

  const description = target
    ? target.isBulk
      ? `You are about to delete ${target.ids.length} selected ${pluralLabel.toLowerCase()}. This action cannot be undone.`
      : `Are you sure you want to delete ${target.label ? `"${target.label}"` : `this ${itemLabel.toLowerCase()}`}? This action cannot be undone.`
    : "";

  return {
    selectedIds,
    setSelectedIds,
    clearSelection: () => setSelectedIds([]),
    openSingleDelete,
    openBulkDelete,
    isDeleting,
    confirmProps: {
      open: Boolean(target),
      onClose: close,
      onConfirm: handleConfirm,
      title,
      description,
      details: impactInfo ? <DeleteImpactDetails info={impactInfo} /> : undefined,
      confirmText: target?.isBulk ? `Delete (${target.ids.length})` : "Delete",
      variant: "destructive" as const,
      isLoading: isDeleting,
      autoClose: false,
    },
  };
}
