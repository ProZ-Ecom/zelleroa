import { createApiHandler } from "@/lib/api/api-handler";
import { apiSuccess } from "@/lib/api/api-response";
import { bulkOrderService } from "@/features/bulk-orders/services/bulk-order.service";

/**
 * Search active products, models (styles), variants, and SKUs for bulk order enquiry.
 * GET /api/bulk-order/products?search=...
 */
export const GET = createApiHandler(
  {
    GET: async (_request, context) => {
      const search = (context.searchParams?.get("search") ?? "").trim().slice(0, 100);
      const options = await bulkOrderService.searchProducts(search || undefined);
      return apiSuccess(options, "Products fetched successfully");
    },
  },
  {
    requireAuth: false,
    rateLimit: { limit: 180, windowMs: 60_000 },
  }
);
