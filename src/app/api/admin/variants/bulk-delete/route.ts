import { createCatalogBulkDeleteRoute } from "@/features/catalog/api/create-bulk-delete-route";

export const POST = createCatalogBulkDeleteRoute("variants", ["ADMIN"]);
