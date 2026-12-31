import { createApiHandler } from "@/lib/api/api-handler";
import { apiSuccess } from "@/lib/api/api-response";
import { ApiError } from "@/lib/api/api-error";
import { cartService } from "@/features/cart/services/cart.service";

export const POST = createApiHandler(
  {
    POST: async (_request, context) => {
      const sessionUserId = context.session?.user?.id;
      if (!sessionUserId) {
        throw ApiError.unauthorized("Please login to manage your wishlist");
      }

      const variantUuid = context.params?.variantUuid;
      if (!variantUuid || typeof variantUuid !== "string") {
        throw ApiError.badRequest("Invalid variant UUID");
      }

      const result = await cartService.moveItemToWishlist(
        sessionUserId,
        variantUuid
      );
      return apiSuccess(result, "Item moved to wishlist successfully", 200);
    },
  },
  {
    requireAuth: true,
    requiredRole: ["CUSTOMER", "AGENT"],
  }
);
