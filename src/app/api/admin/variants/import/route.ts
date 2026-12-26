import { createApiHandler } from "@/lib/api/api-handler";
import { apiCreated } from "@/lib/api/api-response";
import { variantService } from "@/features/variants/services/variant.service";
import {
  importVariantRowSchema,
  type ImportVariantRowInput,
} from "@/features/variants/validations/admin-variant.schema";

export const POST = createApiHandler(
  {
    POST: async (_request, context) => {
      const body = context.body as ImportVariantRowInput;
      const adminEmail = context.session?.user?.email ?? undefined;

      const result = await variantService.importVariantRow(body, adminEmail);

      return apiCreated(
        result,
        result.created > 0
          ? `Successfully imported ${result.created} variant${result.created === 1 ? "" : "s"}.`
          : "Selected variants already exist."
      );
    },
  },
  {
    method: "POST",
    requireAuth: true,
    requiredRole: ["ADMIN"],
    bodySchema: importVariantRowSchema,
    // Up to 100 rows can be submitted sequentially from ExcelImportDialog.
    rateLimit: { limit: 120, windowMs: 60_000 },
  }
);

