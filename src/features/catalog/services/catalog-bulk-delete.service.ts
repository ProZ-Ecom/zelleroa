import { db } from "@/lib/db/prisma";
import { categoryService } from "@/features/categories/services/category.service";
import { brandService } from "@/features/brands/services/brand.service";
import { productService } from "@/features/products/services/product.service";
import { styleService } from "@/features/styles/services/style.service";
import { variantService } from "@/features/variants/services/variant.service";
import { attributeService } from "@/features/attributes/services/attribute.service";
import { unitService } from "@/features/units/services/unit.service";
import { tagService } from "@/features/tags/services/tag.service";
import { reviewService } from "@/features/reviews/services/review.service";

export type CatalogDeleteModule =
  | "categories"
  | "brands"
  | "products"
  | "styles"
  | "variants"
  | "attributes"
  | "units"
  | "tags"
  | "reviews";

export interface BulkDeleteExecutionResult {
  deletedCount: number;
  failed: Array<{ id: string; reason: string }>;
  message: string;
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : "Failed to delete";
}

async function runSequentialDeletes(
  ids: string[],
  deleteOne: (id: string) => Promise<unknown>
): Promise<BulkDeleteExecutionResult> {
  let deletedCount = 0;
  const failed: Array<{ id: string; reason: string }> = [];

  for (const id of ids) {
    try {
      await deleteOne(id);
      deletedCount += 1;
    } catch (err) {
      failed.push({ id, reason: errMsg(err) });
    }
  }

  const message =
    failed.length === 0
      ? `Deleted ${deletedCount} ${deletedCount === 1 ? "item" : "items"} successfully.`
      : `Deleted ${deletedCount}, ${failed.length} failed.`;

  return { deletedCount, failed, message };
}

export async function executeCatalogBulkDelete(
  module: CatalogDeleteModule,
  ids: string[],
  ctx: { adminEmail?: string; sessionUserId?: string }
): Promise<BulkDeleteExecutionResult> {
  switch (module) {
    case "categories":
      return runSequentialDeletes(ids, (uuid) =>
        categoryService.deleteAdminCategory(uuid, ctx.adminEmail)
      );
    case "brands":
      return runSequentialDeletes(ids, (uuid) =>
        brandService.deleteAdminBrand(uuid, ctx.adminEmail)
      );
    case "products":
      return runSequentialDeletes(ids, (uuid) =>
        productService.deleteAdminProduct(uuid, ctx.adminEmail)
      );
    case "styles":
      return runSequentialDeletes(ids, async (uuid) => {
        const style = await db.style.findFirst({
          where: { uuid },
          select: { product: { select: { uuid: true } } },
        });
        if (!style?.product?.uuid) throw new Error("Style not found");
        return styleService.deleteAdminStyle(style.product.uuid, uuid, ctx.adminEmail);
      });
    case "variants":
      return runSequentialDeletes(ids, (uuid) =>
        variantService.deleteVariantByUuid(uuid, ctx.adminEmail)
      );
    case "attributes":
      return runSequentialDeletes(ids, (uuid) =>
        attributeService.deleteAdminAttribute(uuid, ctx.adminEmail)
      );
    case "units":
      return runSequentialDeletes(ids, (uuid) =>
        unitService.deleteAdminUnit(uuid, ctx.adminEmail)
      );
    case "tags":
      return runSequentialDeletes(ids, (id) => tagService.deleteTag(id));
    case "reviews":
      return runSequentialDeletes(ids, (uuid) =>
        reviewService.deleteAdminReview(ctx.sessionUserId ?? "", uuid)
      );
  }
}
