import { db } from "@/lib/db/prisma";
import { Prisma } from "@/generated/prisma";
import { retireUniqueValue } from "@/lib/utils/retire-unique-value";
import type { GetAdminStylesParams } from "../types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ParsedIdentifier =
  | { kind: "uuid"; uuid: string }
  | { kind: "id"; id: bigint }
  | null;

function parseUuidOrNumericId(raw: string): ParsedIdentifier {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (UUID_REGEX.test(trimmed)) return { kind: "uuid", uuid: trimmed };
  if (/^\d+$/.test(trimmed)) return { kind: "id", id: BigInt(trimmed) };
  return null;
}

/** Resolves a category UUID or numeric id plus its descendant category ids. */
async function resolveCategoryTreeIds(categoryParam: string): Promise<bigint[] | null> {
  const parsed = parseUuidOrNumericId(categoryParam);
  if (!parsed) return null;

  const allCategories = await db.productCategory.findMany({
    where: { deleted_at: null },
    select: { id: true, uuid: true, parentId: true },
  });

  const target = allCategories.find((c) =>
    parsed.kind === "uuid" ? c.uuid === parsed.uuid : c.id === parsed.id
  );
  if (!target) return null;

  const ids = new Set<bigint>([target.id]);
  const queue: bigint[] = [target.id];
  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const cat of allCategories) {
      if (cat.parentId === currentId && !ids.has(cat.id)) {
        ids.add(cat.id);
        queue.push(cat.id);
      }
    }
  }
  return Array.from(ids);
}

export const styleInclude = Prisma.validator<Prisma.StyleInclude>()({
  product: {
    select: {
      id: true,
      uuid: true,
      name: true,
      slug: true,
      isActive: true,
      deleted_at: true,
      categoryId: true,
      brand: { select: { uuid: true, name: true } },
    },
  },
  brand: {
    select: { uuid: true, name: true },
  },
  images: {
    where: { is_active: true },
    select: {
      uuid: true,
      image_url: true,
      is_primary: true,
      sort_order: true,
    },
    orderBy: [{ is_primary: "desc" }, { sort_order: "asc" }],
  },
  _count: {
    select: { variants: { where: { deleted_at: null } } },
  },
  variants: {
    where: { deleted_at: null },
    select: {
      id: true,
      color_name: true,
      variant_name: true,
      variant_unit_prices: {
        where: { deleted_at: null },
        select: {
          id: true,
          inventories: {
            select: {
              quantity_available: true,
            },
          },
        },
      },
    },
  },
});

export const styleRepository = {
  async findByUuid(uuid: string) {
    return db.style.findFirst({
      where: { uuid, deleted_at: null },
      include: styleInclude,
    });
  },

  async findById(id: number | bigint) {
    return db.style.findFirst({
      where: { id: BigInt(id), deleted_at: null },
      include: styleInclude,
    });
  },

  async findBySlug(slug: string, excludeUuid?: string) {
    return db.style.findFirst({
      where: {
        slug,
        deleted_at: null,
        ...(excludeUuid ? { uuid: { not: excludeUuid } } : {}),
      },
    });
  },

  async findAllByProductId(productId: bigint, params: GetAdminStylesParams = {}) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;

    const where: Prisma.StyleWhereInput = {
      productId,
      deleted_at: null,
    };

    if (typeof params.isActive === "boolean") {
      where.isActive = params.isActive;
    }

    if (params.search) {
      where.name = { contains: params.search };
    }

    const [data, total] = await Promise.all([
      db.style.findMany({
        where,
        include: styleInclude,
        orderBy: [{ is_default: "desc" }, { createdAt: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.style.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit: pageSize,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  },

  async findAdminList(params: GetAdminStylesParams = {}) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const emptyPage = () => ({
      data: [] as Prisma.StyleGetPayload<{ include: typeof styleInclude }>[],
      meta: {
        page,
        limit: pageSize,
        pageSize,
        total: 0,
        totalPages: 0,
      },
    });

    let productFilter: Prisma.ProductWhereInput | undefined;
    if (params.productId) {
      const parsedProduct = parseUuidOrNumericId(params.productId);
      if (!parsedProduct) return emptyPage();
      productFilter =
        parsedProduct.kind === "uuid"
          ? { uuid: parsedProduct.uuid }
          : { id: parsedProduct.id };
    }

    let resolvedCategoryIds: bigint[] | undefined;
    if (params.categoryId) {
      const ids = await resolveCategoryTreeIds(params.categoryId);
      if (!ids || ids.length === 0) return emptyPage();
      resolvedCategoryIds = ids;
    }

    const where: Prisma.StyleWhereInput = {
      deleted_at: null,
      product: {
        deleted_at: null,
        ...productFilter,
        ...(resolvedCategoryIds ? { categoryId: { in: resolvedCategoryIds } } : {}),
      },
    };

    if (typeof params.isActive === "boolean") {
      where.isActive = params.isActive;
    }

    const term = params.search?.trim();
    if (term) {
      where.OR = [
        { name: { contains: term } },
        { slug: { contains: term } },
        { sku: { contains: term } },
      ];
    }

    const [data, total] = await Promise.all([
      db.style.findMany({
        where,
        include: styleInclude,
        orderBy: [{ createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.style.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit: pageSize,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  },

  async create(data: Prisma.StyleUncheckedCreateInput) {
    return db.style.create({
      data,
      include: styleInclude,
    });
  },

  async updateByUuid(uuid: string, data: Prisma.StyleUncheckedUpdateInput) {
    const existing = await db.style.findFirst({ where: { uuid, deleted_at: null } });
    if (!existing) return null;

    return db.style.update({
      where: { id: existing.id },
      data,
      include: styleInclude,
    });
  },

  async softDeleteByUuid(uuid: string, adminId?: bigint | null) {
    const existing = await this.findByUuid(uuid);
    if (!existing) return null;

    // Soft-delete and retire every Color variant under this Style so their
    // unique slugs are freed for a future Style that reuses the same names.
    const variants = await db.productVariant.findMany({
      where: { styleId: existing.id, deleted_at: null },
      select: { id: true, slug: true },
    });
    for (const variant of variants) {
      await db.productVariant.update({
        where: { id: variant.id },
        data: {
          isActive: false,
          deleted_at: new Date(),
          ...(variant.slug
            ? { slug: retireUniqueValue(variant.slug, variant.id, 255) }
            : {}),
          ...(adminId ? { updated_by: adminId } : {}),
        },
      });
    }

    return db.style.update({
      where: { id: existing.id },
      data: {
        isActive: false,
        deleted_at: new Date(),
        // Free the unique slug/sku so a new style can reuse them; the archived
        // row keeps namespaced values instead of blocking the insert.
        slug: retireUniqueValue(existing.slug, existing.id, 220),
        ...(existing.sku
          ? { sku: retireUniqueValue(existing.sku, existing.id, 100) }
          : {}),
        ...(adminId ? { updated_by: adminId } : {}),
      },
    });
  },

  async countActiveByProductId(productId: bigint): Promise<number> {
    return db.style.count({ where: { productId, deleted_at: null } });
  },
};
