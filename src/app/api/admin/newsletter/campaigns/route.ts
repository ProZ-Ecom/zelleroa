import { createApiHandler } from "@/lib/api/api-handler";
import { apiSuccess } from "@/lib/api/api-response";
import { newsletterService } from "@/features/newsletter/services/newsletter.service";
import {
  adminCampaignsQuerySchema,
  sendNewsletterCampaignSchema,
  type AdminCampaignsQueryInput,
  type SendNewsletterCampaignInput,
} from "@/features/newsletter/validations/newsletter.schema";

export const GET = createApiHandler(
  {
    GET: async (_request, context) => {
      const query = (context.query ?? {
        page: 1,
        pageSize: 10,
      }) as AdminCampaignsQueryInput;

      const result = await newsletterService.listAdminCampaigns(query);
      return apiSuccess(
        { items: result.data, migrationPending: result.migrationPending },
        "Campaigns fetched successfully",
        200,
        result.meta
      );
    },
  },
  {
    requireAuth: true,
    requiredRole: ["ADMIN"],
    querySchema: adminCampaignsQuerySchema,
  }
);

export const POST = createApiHandler(
  {
    POST: async (_request, context) => {
      const body = context.body as SendNewsletterCampaignInput;
      const adminEmail = context.session?.user?.email ?? null;
      const result = await newsletterService.sendAdminCampaign(body, adminEmail);
      return apiSuccess(result, "Campaign processed", 201);
    },
  },
  {
    requireAuth: true,
    requiredRole: ["ADMIN"],
    bodySchema: sendNewsletterCampaignSchema,
  }
);
