import { createApiHandler } from "@/lib/api/api-handler";
import { apiSuccess } from "@/lib/api/api-response";
import { newsletterService } from "@/features/newsletter/services/newsletter.service";
import {
  adminSubscribersQuerySchema,
  type AdminSubscribersQueryInput,
} from "@/features/newsletter/validations/newsletter.schema";

export const GET = createApiHandler(
  {
    GET: async (_request, context) => {
      const query = (context.query ?? {
        page: 1,
        pageSize: 10,
        status: "all",
      }) as AdminSubscribersQueryInput;

      const result = await newsletterService.listAdminSubscribers(query);
      return apiSuccess(
        { items: result.data, stats: result.stats },
        "Subscribers fetched successfully",
        200,
        result.meta
      );
    },
  },
  {
    requireAuth: true,
    requiredRole: ["ADMIN"],
    querySchema: adminSubscribersQuerySchema,
  }
);
