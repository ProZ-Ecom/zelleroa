import { apiClient } from "@/lib/api/api-client";
import type {
  BulkOrderAvailabilityResponse,
  BulkOrderEnquiryResponse,
  BulkOrderProductOption,
} from "../types";
import type { CreateBulkOrderInput } from "../validations/bulk-order.schema";

/**
 * Search active products, models, variants, and SKUs for the bulk order form.
 * GET /api/bulk-order/products
 */
export async function searchBulkOrderProducts(
  search: string
): Promise<BulkOrderProductOption[]> {
  const response = await apiClient.get<BulkOrderProductOption[]>(
    "/api/bulk-order/products",
    {
      params: { search: search.trim() || undefined },
    }
  );

  return response.data ?? [];
}

/**
 * Check soft stock availability for the selected variant and quantity.
 * GET /api/bulk-order/availability
 */
export async function checkBulkOrderAvailability(
  variantUnitPriceId: string,
  quantity: number
): Promise<BulkOrderAvailabilityResponse> {
  const response = await apiClient.get<BulkOrderAvailabilityResponse>(
    "/api/bulk-order/availability",
    {
      params: {
        id: variantUnitPriceId,
        quantity,
      },
    }
  );

  return response.data!;
}

/**
 * Submit a bulk order enquiry (public, customer-facing form)
 * POST /api/bulk-order
 */
export async function submitBulkOrderEnquiry(
  input: CreateBulkOrderInput
): Promise<BulkOrderEnquiryResponse> {
  const response = await apiClient.post<BulkOrderEnquiryResponse>(
    "/api/bulk-order",
    input
  );

  return response.data!;
}
