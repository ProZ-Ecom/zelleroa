import { apiClient } from "@/lib/api/api-client";

export interface BulkDeleteResult {
  deletedCount: number;
  failed: Array<{ id: string; reason: string }>;
  message: string;
}

export async function executeCatalogBulkDelete(
  endpoint: string,
  ids: string[]
): Promise<BulkDeleteResult> {
  const res = await apiClient.post<BulkDeleteResult>(endpoint, { ids });
  if (!res.data) {
    throw new Error(res.message || "Bulk delete failed");
  }
  return res.data;
}
