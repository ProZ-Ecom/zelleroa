import { createApiHandler } from "@/lib/api/api-handler";
import { apiSuccess } from "@/lib/api/api-response";
import { ApiError } from "@/lib/api/api-error";
import { bulkOrderService } from "@/features/bulk-orders/services/bulk-order.service";

/**
 * Soft availability check for bulk order enquiry (Option 1).
 * Never exposes exact warehouse stock counts; only tells storefront customer
 * whether requested quantity fits ready sellable stock or needs team review.
 * GET /api/bulk-order/availability?id=<vupIdOrUuid>&quantity=<n>
 */
export const GET = createApiHandler(
  {
    GET: async (_request, context) => {
      const id = (context.searchParams?.get("id") ?? "").trim();
      if (!id) {
        throw ApiError.badRequest("Product variant ID is required");
      }

      const rawQty = Number(context.searchParams?.get("quantity") ?? "1");
      const quantity =
        Number.isFinite(rawQty) && rawQty > 0 ? Math.floor(rawQty) : 1;

      const availability = await bulkOrderService.checkAvailability(
        id,
        quantity
      );
      return apiSuccess(availability, "Availability checked successfully");
    },
  },
  {
    requireAuth: false,
    rateLimit: { limit: 180, windowMs: 60_000 },
  }
);
