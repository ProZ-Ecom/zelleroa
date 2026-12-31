import crypto from "crypto";
import { db } from "@/lib/db/prisma";
import { Prisma } from "@/generated/prisma";
import { ApiError } from "@/lib/api/api-error";
import { mobileLookupVariants, normalizeIndianMobile } from "@/lib/phone";
import {
  formatMeasurementLabel,
  formatVariantMeasurement,
} from "@/features/variants/utils/measurement.util";
import { recordStockMovement } from "@/features/inventory/services/stock-ledger.service";
import { generateUniqueOrderNumber } from "@/features/orders/repositories/order.repository";
import type {
  AdminBulkOrderListParams,
  BulkOrderAvailabilityResponse,
  BulkOrderEnquiryStatus,
  BulkOrderProductOption,
} from "../types";
import type {
  AcceptBulkOrderInput,
  CreateBulkOrderInput,
} from "../validations/bulk-order.schema";

const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export const vupCatalogSelect = Prisma.validator<Prisma.VariantUnitPriceSelect>()({
  id: true,
  uuid: true,
  sku: true,
  base_price: true,
  cost_price: true,
  avg_cost: true,
  unit_value: true,
  isActive: true,
  deleted_at: true,
  product_units: {
    select: { id: true, uuid: true, name: true, code: true, type: true },
  },
  attribute_value: {
    select: { value: true, attribute: { select: { name: true } } },
  },
  vup_attribute_values: {
    orderBy: { id: "asc" },
    select: {
      product_attributes: { select: { name: true } },
      attribute_values: { select: { value: true } },
    },
  },
  inventories: {
    select: { quantity_available: true },
  },
  variant: {
    select: {
      id: true,
      variant_name: true,
      color_name: true,
      color_hex: true,
      isActive: true,
      deleted_at: true,
      product_variant_images: {
        where: { is_active: true },
        orderBy: [{ is_primary: "desc" }, { sort_order: "asc" }],
        take: 1,
        select: { image_url: true },
      },
      style: {
        select: {
          id: true,
          name: true,
          isActive: true,
          deleted_at: true,
          images: {
            where: { is_active: true },
            orderBy: [{ is_primary: "desc" }, { sort_order: "asc" }],
            take: 1,
            select: { image_url: true },
          },
          product: {
            select: {
              id: true,
              name: true,
              isActive: true,
              deleted_at: true,
              product_hsn_codes: {
                select: {
                  product_gst_rates: {
                    select: { cgst_percent: true, sgst_percent: true },
                  },
                },
              },
              images: {
                where: { is_active: true },
                orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
                take: 1,
                select: { image_url: true },
              },
            },
          },
        },
      },
    },
  },
});

export type VupCatalogRow = Prisma.VariantUnitPriceGetPayload<{
  select: typeof vupCatalogSelect;
}>;

export function describeVupRow(row: VupCatalogRow) {
  const variant = row.variant ?? null;
  const style = variant?.style ?? null;
  const product = style?.product ?? null;

  const productName =
    product?.name?.trim() || style?.name?.trim() || "Unknown product";
  const modelName = style?.name?.trim() || null;
  const colorName =
    variant?.color_name?.trim() || variant?.variant_name?.trim() || null;

  const attrValues: string[] = [];
  const snapshotAttributes: Array<{ name: string; value: string }> = [];
  if (colorName) {
    snapshotAttributes.push({ name: "Color", value: colorName });
  }

  for (const av of row.vup_attribute_values ?? []) {
    const val = av.attribute_values?.value?.trim();
    const attrName = av.product_attributes?.name?.trim() || "Option";
    if (
      val &&
      !attrValues.some((existing) => existing.toLowerCase() === val.toLowerCase())
    ) {
      attrValues.push(val);
    }
    if (
      val &&
      !snapshotAttributes.some(
        (existing) => existing.name === attrName && existing.value === val
      )
    ) {
      snapshotAttributes.push({ name: attrName, value: val });
    }
  }

  let sizeName: string | null = null;
  if (attrValues.length > 0) {
    sizeName = attrValues.join(" / ");
  } else if (row.attribute_value?.value?.trim()) {
    sizeName = row.attribute_value.value.trim();
    const attrName = row.attribute_value.attribute?.name?.trim() || "Size";
    if (!snapshotAttributes.some((a) => a.name === attrName && a.value === sizeName)) {
      snapshotAttributes.push({ name: attrName, value: sizeName });
    }
  } else if (row.product_units) {
    const formattedMeasurement = formatMeasurementLabel(
      formatVariantMeasurement(row.product_units, row.unit_value ?? 0)
    );
    if (formattedMeasurement && formattedMeasurement !== "Standard") {
      sizeName = formattedMeasurement;
      snapshotAttributes.push({ name: "Size", value: formattedMeasurement });
    }
  }

  const labelParts: string[] = [];
  for (const part of [productName, modelName, colorName, sizeName]) {
    const trimmed = part?.trim();
    if (
      trimmed &&
      !labelParts.some(
        (existing) => existing.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      labelParts.push(trimmed);
    }
  }

  const imageUrl =
    variant?.product_variant_images?.[0]?.image_url ??
    style?.images?.[0]?.image_url ??
    product?.images?.[0]?.image_url ??
    null;

  const id = row.uuid && row.uuid !== "UUID()" ? row.uuid : String(row.id);
  const label = labelParts.join(" · ");
  const slab = product?.product_hsn_codes?.product_gst_rates;
  const gstPercent = slab
    ? Number(slab.cgst_percent) + Number(slab.sgst_percent)
    : 0;

  return {
    id,
    productName,
    modelName,
    colorName,
    colorHex: variant?.color_hex ?? null,
    sizeName,
    sku: row.sku,
    label,
    imageUrl,
    catalogUnitPrice: Number(row.base_price ?? 0),
    gstPercent,
    attributes: snapshotAttributes,
  };
}

export function formatProductInterestLabel(
  desc: ReturnType<typeof describeVupRow>
): string {
  const skuSuffix = desc.sku ? ` (${desc.sku})` : "";
  const maxBaseLen = Math.max(0, 255 - skuSuffix.length);
  const base =
    desc.label.length > maxBaseLen
      ? `${desc.label.slice(0, Math.max(0, maxBaseLen - 3)).trimEnd()}...`
      : desc.label;
  return `${base}${skuSuffix}`.slice(0, 255);
}

function buildVupLookupWhere(idOrUuid: string): Prisma.VariantUnitPriceWhereInput {
  const raw = idOrUuid.trim();
  if (/^\d+$/.test(raw)) {
    return { OR: [{ uuid: raw }, { id: BigInt(raw) }] };
  }
  return { uuid: raw };
}

const activeCatalogHierarchyWhere: Prisma.VariantUnitPriceWhereInput = {
  isActive: true,
  deleted_at: null,
  variant: {
    isActive: true,
    deleted_at: null,
    style: {
      isActive: true,
      deleted_at: null,
      product: {
        isActive: true,
        deleted_at: null,
      },
    },
  },
};

export const bulkOrderInclude = Prisma.validator<Prisma.bulk_order_enquiriesInclude>()({
  variant_unit_price: {
    select: vupCatalogSelect,
  },
  order: {
    select: {
      id: true,
      uuid: true,
      orderNumber: true,
      order_status: true,
      payment_status: true,
      totalAmount: true,
    },
  },
  users_bulk_order_enquiries_created_byTousers: {
    select: {
      uuid: true,
      name: true,
      email: true,
    },
  },
  users_bulk_order_enquiries_updated_byTousers: {
    select: {
      uuid: true,
      name: true,
      email: true,
    },
  },
});

export type BulkOrderRecord = Prisma.bulk_order_enquiriesGetPayload<{
  include: typeof bulkOrderInclude;
}>;

export const bulkOrderRepository = {
  async create(data: CreateBulkOrderInput) {
    const uuid = crypto.randomUUID();

    let resolvedVupId: bigint | null = null;
    if (data.variantUnitPriceId?.trim()) {
      const vup = await db.variantUnitPrice.findFirst({
        where: {
          ...buildVupLookupWhere(data.variantUnitPriceId),
          ...activeCatalogHierarchyWhere,
        },
        select: { id: true },
      });
      if (!vup) {
        throw ApiError.badRequest(
          "Selected product variant is unavailable or inactive"
        );
      }
      resolvedVupId = vup.id;
    }

    return db.bulk_order_enquiries.create({
      data: {
        uuid,
        name: data.name,
        email: data.email,
        phone: data.phone,
        company_name: data.companyName || null,
        product_interest: data.productInterest || null,
        variant_unit_price_id: resolvedVupId,
        quantity: data.quantity,
        message: data.message || null,
        status: "new",
        is_active: true,
      },
      include: bulkOrderInclude,
    });
  },

  async checkAvailability(
    idOrUuid: string,
    quantity: number
  ): Promise<BulkOrderAvailabilityResponse> {
    const vup = await db.variantUnitPrice.findFirst({
      where: {
        ...buildVupLookupWhere(idOrUuid),
        ...activeCatalogHierarchyWhere,
      },
      select: {
        id: true,
        inventories: { select: { quantity_available: true } },
      },
    });

    if (!vup) {
      throw ApiError.notFound("Selected product variant was not found");
    }

    const available = Math.max(0, vup.inventories?.quantity_available ?? 0);

    if (available <= 0) {
      return {
        status: "OUT_OF_STOCK",
        exceedsAvailable: true,
        message:
          "Currently out of ready stock — you can still submit this enquiry and our team will confirm restock availability and delivery timeline.",
      };
    }

    if (quantity > available) {
      return {
        status: "LOW_STOCK",
        exceedsAvailable: true,
        message:
          "Requested quantity is more than our currently ready stock — you can still submit this enquiry and our team will confirm stock arrangement and delivery timeline.",
      };
    }

    return {
      status: "IN_STOCK",
      exceedsAvailable: false,
      message: "In stock — ready for bulk fulfillment.",
    };
  },

  async searchProducts(search?: string): Promise<BulkOrderProductOption[]> {
    const tokens = (search ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 6);

    const rows = await db.variantUnitPrice.findMany({
      where: {
        ...activeCatalogHierarchyWhere,
        ...(tokens.length > 0
          ? {
              AND: tokens.map((token) => ({
                OR: [
                  { sku: { contains: token } },
                  { attribute_value: { value: { contains: token } } },
                  {
                    vup_attribute_values: {
                      some: {
                        attribute_values: { value: { contains: token } },
                      },
                    },
                  },
                  { product_units: { name: { contains: token } } },
                  { product_units: { code: { contains: token } } },
                  { variant: { color_name: { contains: token } } },
                  { variant: { variant_name: { contains: token } } },
                  { variant: { style: { name: { contains: token } } } },
                  { variant: { style: { sku: { contains: token } } } },
                  {
                    variant: {
                      style: { product: { name: { contains: token } } },
                    },
                  },
                ],
              })),
            }
          : {}),
      },
      select: vupCatalogSelect,
      orderBy: { id: "desc" },
      take: 25,
    });

    return rows.map((row) => {
      const desc = describeVupRow(row);
      return {
        id: desc.id,
        productName: desc.productName,
        modelName: desc.modelName,
        colorName: desc.colorName,
        colorHex: desc.colorHex,
        sizeName: desc.sizeName,
        sku: desc.sku,
        label: desc.label,
        imageUrl: desc.imageUrl,
      };
    });
  },

  async findByUuid(uuid: string): Promise<BulkOrderRecord | null> {
    return db.bulk_order_enquiries.findFirst({
      where: {
        uuid,
        is_active: true,
      },
      include: bulkOrderInclude,
    });
  },

  buildAdminWhere(
    params: AdminBulkOrderListParams
  ): Prisma.bulk_order_enquiriesWhereInput {
    const where: Prisma.bulk_order_enquiriesWhereInput = {
      is_active: true,
    };

    if (params.status) {
      where.status = params.status;
    }

    if (params.search) {
      const s = params.search.trim();
      where.OR = [
        { name: { contains: s } },
        { email: { contains: s } },
        { phone: { contains: s } },
        { company_name: { contains: s } },
        { product_interest: { contains: s } },
        { order: { orderNumber: { contains: s } } },
      ];
    }

    return where;
  },

  async findAdminAll(params: AdminBulkOrderListParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? params.limit ?? 20;
    const skip = (page - 1) * pageSize;

    const where = this.buildAdminWhere(params);

    const sortOrder = params.sortOrder ?? "desc";
    let orderBy: Prisma.bulk_order_enquiriesOrderByWithRelationInput = {
      created_at: sortOrder,
    };

    if (params.sortBy === "name") {
      orderBy = { name: sortOrder };
    } else if (params.sortBy === "email") {
      orderBy = { email: sortOrder };
    } else if (params.sortBy === "quantity") {
      orderBy = { quantity: sortOrder };
    } else if (params.sortBy === "status") {
      orderBy = { status: sortOrder };
    } else if (params.sortBy === "updatedAt") {
      orderBy = { updated_at: sortOrder };
    } else {
      orderBy = { created_at: sortOrder };
    }

    const [data, total] = await Promise.all([
      db.bulk_order_enquiries.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: bulkOrderInclude,
      }),
      db.bulk_order_enquiries.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      pageSize,
    };
  },

  async updateStatusByUuid(
    uuid: string,
    status: BulkOrderEnquiryStatus,
    adminId?: bigint | null,
    comment?: string | null
  ): Promise<BulkOrderRecord | null> {
    const existing = await this.findByUuid(uuid);
    if (!existing) return null;

    return db.bulk_order_enquiries.update({
      where: { id: existing.id },
      data: {
        status,
        ...(comment !== undefined ? { admin_comment: comment || null } : {}),
        ...(adminId ? { updated_by: adminId } : {}),
      },
      include: bulkOrderInclude,
    });
  },

  async acceptAndConvertToOrder(params: {
    uuid: string;
    adminId: bigint;
    input: AcceptBulkOrderInput;
  }): Promise<BulkOrderRecord> {
    const { uuid, adminId, input } = params;

    return db.$transaction(async (tx) => {
      const now = new Date();

      const lockedRows = await tx.$queryRaw<
        Array<{
          id: bigint;
          status: string;
          order_id: bigint | null;
          variant_unit_price_id: bigint | null;
          name: string;
          email: string;
          phone: string;
          company_name: string | null;
          product_interest: string | null;
          admin_comment: string | null;
        }>
      >`
        SELECT id, status, order_id, variant_unit_price_id, name, email, phone, company_name, product_interest, admin_comment
        FROM bulk_order_enquiries
        WHERE uuid = ${uuid} AND is_active = 1
        FOR UPDATE
      `;

      const existing = lockedRows[0];
      if (!existing) {
        throw ApiError.notFound("Bulk order enquiry not found");
      }

      if (existing.status === "accepted" || existing.order_id !== null) {
        throw ApiError.conflict(
          "This bulk order enquiry has already been accepted and converted into an order."
        );
      }

      if (existing.status === "closed") {
        throw ApiError.badRequest(
          "Closed bulk order enquiries cannot be converted into an order."
        );
      }

      const vup = await tx.variantUnitPrice.findFirst({
        where: {
          ...(input.variantUnitPriceId?.trim()
            ? buildVupLookupWhere(input.variantUnitPriceId)
            : existing.variant_unit_price_id
              ? { id: existing.variant_unit_price_id }
              : { id: BigInt(-1) }),
          ...activeCatalogHierarchyWhere,
        },
        select: vupCatalogSelect,
      });

      if (!vup || !vup.variant?.style?.product) {
        throw ApiError.badRequest(
          "Please link an active product, model, and variant before accepting this bulk order."
        );
      }

      const vupDesc = describeVupRow(vup);

      const invRows = await tx.$queryRaw<{ quantity_available: number }[]>`
        SELECT quantity_available FROM inventories
        WHERE variant_unit_price_id = ${vup.id} FOR UPDATE
      `;
      const availableOnHand =
        invRows.length > 0 ? Number(invRows[0].quantity_available) : 0;

      if (input.approvedQuantity > availableOnHand) {
        throw ApiError.badRequest(
          `Insufficient available stock for "${vupDesc.label} (${vup.sku})". Available: ${availableOnHand}, required: ${input.approvedQuantity}.`
        );
      }

      const normalizedEnquiryPhone = normalizeIndianMobile(existing.phone);
      const phoneLookup = normalizedEnquiryPhone
        ? mobileLookupVariants(normalizedEnquiryPhone)
        : [existing.phone];

      const matchedCustomer = await tx.user.findFirst({
        where: {
          is_active: true,
          deleted_at: null,
          OR: [{ email: existing.email }, { phone: { in: phoneLookup } }],
        },
        select: { id: true },
      });

      const isManualCustomer = !matchedCustomer;
      const buyerUserId = matchedCustomer ? matchedCustomer.id : adminId;

      const grossSubtotal = round2(input.approvedQuantity * input.unitPrice);
      const discountAmount = round2(
        Math.min(input.discountAmount ?? 0, grossSubtotal)
      );
      const netItemTotal = round2(Math.max(0, grossSubtotal - discountAmount));
      const shippingCharge = round2(input.shippingCharge ?? 0);
      const taxable =
        vupDesc.gstPercent > 0
          ? round2(netItemTotal / (1 + vupDesc.gstPercent / 100))
          : netItemTotal;
      const taxAmount = round2(netItemTotal - taxable);
      const totalAmount = round2(netItemTotal + shippingCharge);

      const orderNumber = await generateUniqueOrderNumber(tx);
      const companyNote = existing.company_name
        ? ` (${existing.company_name})`
        : "";
      const commentNote = input.comment?.trim()
        ? ` — ${input.comment.trim()}`
        : "";
      const orderNotes = `Bulk order enquiry for ${existing.name}${companyNote}${commentNote}`.slice(
        0,
        500
      );

      const createdOrder = await tx.order.create({
        data: {
          uuid: crypto.randomUUID(),
          orderNumber,
          userId: buyerUserId,
          order_source: "BULK_ORDER",
          ordered_by_id: adminId,
          is_manual_customer: isManualCustomer,
          manual_customer_name: isManualCustomer ? existing.name : null,
          manual_customer_phone: isManualCustomer ? existing.phone : null,
          manual_customer_email: isManualCustomer ? existing.email : null,
          order_status: "confirmed",
          payment_status: input.paymentStatus,
          subtotal: grossSubtotal,
          discountAmount,
          taxAmount,
          shipping_charge: shippingCharge,
          totalAmount,
          notes: orderNotes,
          placed_at: now,
          is_active: true,
          created_by: adminId,
          updated_by: adminId,
        },
      });

      const addr = input.shippingAddress;
      await tx.orderAddress.createMany({
        data: [
          {
            uuid: crypto.randomUUID(),
            orderId: createdOrder.id,
            type: "shipping",
            full_name: addr.fullName,
            phone: addr.phone,
            address_line1: addr.addressLine1,
            address_line2: addr.addressLine2?.trim() || null,
            city: addr.city,
            state: addr.state,
            pincode: addr.pincode,
            country: "India",
            is_active: true,
            created_by: adminId,
            updated_by: adminId,
          },
          {
            uuid: crypto.randomUUID(),
            orderId: createdOrder.id,
            type: "billing",
            full_name: addr.fullName,
            phone: addr.phone,
            address_line1: addr.addressLine1,
            address_line2: addr.addressLine2?.trim() || null,
            city: addr.city,
            state: addr.state,
            pincode: addr.pincode,
            country: "India",
            is_active: true,
            created_by: adminId,
            updated_by: adminId,
          },
        ],
      });

      const unitCost = vup.avg_cost ?? vup.cost_price ?? null;
      await tx.orderItem.create({
        data: {
          uuid: crypto.randomUUID(),
          orderId: createdOrder.id,
          productId: vup.variant.style.product.id,
          styleId: vup.variant.style.id,
          variantId: vup.variant.id,
          variantUnitPriceId: vup.id,
          product_name_snapshot: vupDesc.productName,
          item_name_snapshot: vupDesc.modelName || vupDesc.productName,
          variant_snapshot:
            vupDesc.colorName ||
            vup.variant.variant_name ||
            vupDesc.sizeName ||
            "Standard",
          attributes_snapshot: vupDesc.attributes,
          sku_snapshot: vup.sku,
          quantity: input.approvedQuantity,
          unit_price: input.unitPrice,
          unit_cost: unitCost,
          discount_amount: discountAmount,
          tax_amount: taxAmount,
          total_price: netItemTotal,
          is_active: true,
          created_by: adminId,
          updated_by: adminId,
        },
      });

      await recordStockMovement(tx, {
        variantUnitPriceId: vup.id,
        movementType: "SALE",
        direction: "out",
        quantity: input.approvedQuantity,
        referenceType: "bulk_order",
        referenceId: createdOrder.id,
        referenceNumber: orderNumber,
        reason: `Bulk order ${orderNumber}`,
        actorId: adminId,
        itemLabel: `${vupDesc.label} (SKU: ${vup.sku})`,
      });

      await tx.order_status_history.create({
        data: {
          order_id: createdOrder.id,
          status: "confirmed",
          note: `Bulk order accepted from enquiry (${uuid.slice(0, 8)})${commentNote}`,
          changed_by: adminId,
          is_active: true,
          created_by: adminId,
          updated_by: adminId,
        },
      });

      if (input.paymentStatus === "paid") {
        const paymentMethod = await tx.payment_methods.upsert({
          where: { code: "BULK_OFFLINE" },
          update: {},
          create: {
            name: "Bulk Order Settlement",
            code: "BULK_OFFLINE",
            is_active: true,
            created_by: adminId,
            updated_by: adminId,
          },
        });

        const payment = await tx.payment.create({
          data: {
            orderId: createdOrder.id,
            payment_method_id: paymentMethod.id,
            amount: totalAmount,
            currency: "INR",
            status: "success",
            gateway: null,
            gateway_payment_id: input.paymentReference?.trim() || null,
            is_active: true,
            created_by: adminId,
            updated_by: adminId,
          },
        });

        await tx.paymentTransaction.create({
          data: {
            paymentId: payment.id,
            transaction_type: "charge",
            amount: totalAmount,
            status: "captured",
            gatewayResponse: {
              source: "BULK_ORDER",
              reference: input.paymentReference?.trim() || null,
            },
            is_active: true,
            created_by: adminId,
            updated_by: adminId,
          },
        });
      }

      const resolvedInterest = formatProductInterestLabel(vupDesc);
      return tx.bulk_order_enquiries.update({
        where: { id: existing.id },
        data: {
          status: "accepted",
          variant_unit_price_id: vup.id,
          product_interest:
            !existing.product_interest ||
            existing.variant_unit_price_id !== vup.id
              ? resolvedInterest
              : existing.product_interest,
          approved_quantity: input.approvedQuantity,
          quoted_unit_price: input.unitPrice,
          order_id: createdOrder.id,
          accepted_at: now,
          ...(input.comment !== undefined
            ? { admin_comment: input.comment.trim() || null }
            : {}),
          updated_by: adminId,
        },
        include: bulkOrderInclude,
      });
    });
  },
};
