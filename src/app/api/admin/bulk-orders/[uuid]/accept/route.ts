import { createApiHandler } from "@/lib/api/api-handler";
import { apiSuccess } from "@/lib/api/api-response";
import { ApiError } from "@/lib/api/api-error";
import { bulkOrderService } from "@/features/bulk-orders/services/bulk-order.service";
import {
  acceptBulkOrderSchema,
  bulkOrderUuidParamSchema,
  type AcceptBulkOrderInput,
} from "@/features/bulk-orders/validations/bulk-order.schema";

/**
 * Accept a bulk order enquiry, check live sellable inventory, deduct stock atomically,
 * and convert it into an Order (order_source = BULK_ORDER).
 * POST /api/admin/bulk-orders/:uuid/accept
 */
export const POST = createApiHandler(
  {
    POST: async (_request, context) => {
      const rawUuid = context.params?.uuid;
      const parsedParam = bulkOrderUuidParamSchema.safeParse({ uuid: rawUuid });
      if (!parsedParam.success) {
        throw ApiError.badRequest("Invalid Bulk Order Enquiry UUID format");
      }

      const body = context.body as AcceptBulkOrderInput;
      const adminEmail = context.session?.user?.email;

      const result = await bulkOrderService.acceptBulkOrder(
        parsedParam.data.uuid,
        body,
        adminEmail
      );

      return apiSuccess(
        result,
        "Bulk order accepted, inventory updated, and order created successfully.",
        200
      );
    },
  },
  {
    requireAuth: true,
    requiredRole: ["ADMIN", "STAFF"],
    requiredPermission: "BULK_ORDER_UPDATE",
    bodySchema: acceptBulkOrderSchema,
  }
);
