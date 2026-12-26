import { createApiHandler } from "@/lib/api/api-handler";
import { apiSuccess } from "@/lib/api/api-response";
import { bulkDeleteSchema, type BulkDeleteInput } from "@/lib/validations/bulk-delete";
import {
  executeCatalogBulkDelete,
  type CatalogDeleteModule,
} from "../services/catalog-bulk-delete.service";

export function createCatalogBulkDeleteRoute(
  module: CatalogDeleteModule,
  requiredRole: string[] = ["ADMIN"]
) {
  return createApiHandler(
    {
      POST: async (_request, context) => {
        const { ids } = context.body as BulkDeleteInput;
        const result = await executeCatalogBulkDelete(module, ids, {
          adminEmail: context.session?.user?.email ?? undefined,
          sessionUserId: context.session?.user?.id ?? undefined,
        });
        return apiSuccess(result, result.message);
      },
    },
    {
      method: "POST",
      requireAuth: true,
      requiredRole,
      bodySchema: bulkDeleteSchema,
    }
  );
}
