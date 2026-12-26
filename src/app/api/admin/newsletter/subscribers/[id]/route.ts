import { createApiHandler } from "@/lib/api/api-handler";
import { apiSuccess } from "@/lib/api/api-response";
import { ApiError } from "@/lib/api/api-error";
import { newsletterService } from "@/features/newsletter/services/newsletter.service";
import {
  updateSubscriberStatusSchema,
  type UpdateSubscriberStatusInput,
} from "@/features/newsletter/validations/newsletter.schema";

export const PATCH = createApiHandler(
  {
    PATCH: async (_request, context) => {
      const id = context.params?.id;
      if (!id) {
        throw ApiError.badRequest("Subscriber ID is required");
      }
      const body = context.body as UpdateSubscriberStatusInput;
      const adminEmail = context.session?.user?.email ?? null;
      const updated = await newsletterService.updateAdminSubscriberStatus(
        id,
        body.isActive,
        adminEmail
      );
      return apiSuccess(updated, "Subscriber status updated", 200);
    },
  },
  {
    requireAuth: true,
    requiredRole: ["ADMIN"],
    bodySchema: updateSubscriberStatusSchema,
  }
);
