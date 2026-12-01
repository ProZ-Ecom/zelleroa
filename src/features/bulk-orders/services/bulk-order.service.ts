import { ApiError } from "@/lib/api/api-error";
import { emailService } from "@/lib/email/email.service";
import { userRepository } from "@/features/users/repositories/user.repository";
import {
  bulkOrderRepository,
  describeVupRow,
  type BulkOrderRecord,
} from "../repositories/bulk-order.repository";
import type {
  AdminBulkOrderListItem,
  AdminBulkOrderListParams,
  AdminBulkOrderListResponse,
  BulkOrderAvailabilityResponse,
  BulkOrderConvertedOrderSummary,
  BulkOrderEnquiryResponse,
  BulkOrderEnquiryStatus,
  BulkOrderLinkedProductInfo,
  BulkOrderProductOption,
} from "../types";
import type {
  AcceptBulkOrderInput,
  CreateBulkOrderInput,
} from "../validations/bulk-order.schema";

function formatProductInfo(row: BulkOrderRecord): BulkOrderLinkedProductInfo | null {
  const vup = row.variant_unit_price;
  if (!vup) return null;

  const desc = describeVupRow(vup);
  const quantityAvailable = Math.max(0, vup.inventories?.quantity_available ?? 0);

  return {
    id: desc.id,
    sku: desc.sku,
    productName: desc.productName,
    modelName: desc.modelName,
    colorName: desc.colorName,
    sizeName: desc.sizeName,
    label: desc.label,
    catalogUnitPrice: desc.catalogUnitPrice,
    imageUrl: desc.imageUrl,
    stock: {
      quantityAvailable,
      sellable: quantityAvailable,
    },
  };
}

function formatConvertedOrder(
  row: BulkOrderRecord
): BulkOrderConvertedOrderSummary | null {
  const order = row.order;
  if (!order) return null;

  return {
    id: order.uuid && order.uuid !== "UUID()" ? order.uuid : String(order.id),
    orderNumber: order.orderNumber,
    status: order.order_status,
    paymentStatus: order.payment_status,
    totalAmount: Number(order.totalAmount ?? 0),
  };
}

function formatBulkOrderResponse(
  row: BulkOrderRecord
): BulkOrderEnquiryResponse {
  const productInfo = formatProductInfo(row);

  return {
    id: row.uuid,
    name: row.name,
    email: row.email,
    phone: row.phone,
    companyName: row.company_name,
    productInterest: row.product_interest,
    variantUnitPriceId: productInfo?.id ?? null,
    quantity: row.quantity,
    approvedQuantity: row.approved_quantity ?? null,
    quotedUnitPrice:
      row.quoted_unit_price !== null && row.quoted_unit_price !== undefined
        ? Number(row.quoted_unit_price)
        : null,
    message: row.message,
    adminComment: row.admin_comment,
    status: row.status as BulkOrderEnquiryStatus,
    acceptedAt: row.accepted_at ?? null,
    productInfo,
    convertedOrder: formatConvertedOrder(row),
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.users_bulk_order_enquiries_created_byTousers?.uuid || null,
    updatedBy: row.users_bulk_order_enquiries_updated_byTousers?.uuid || null,
  };
}

function formatAdminBulkOrderListItem(
  row: BulkOrderRecord
): AdminBulkOrderListItem {
  const productInfo = formatProductInfo(row);

  return {
    id: row.uuid,
    name: row.name,
    email: row.email,
    phone: row.phone,
    companyName: row.company_name,
    productInterest: row.product_interest,
    variantUnitPriceId: productInfo?.id ?? null,
    quantity: row.quantity,
    approvedQuantity: row.approved_quantity ?? null,
    quotedUnitPrice:
      row.quoted_unit_price !== null && row.quoted_unit_price !== undefined
        ? Number(row.quoted_unit_price)
        : null,
    message: row.message,
    adminComment: row.admin_comment,
    status: row.status as BulkOrderEnquiryStatus,
    acceptedAt: row.accepted_at ?? null,
    productInfo,
    convertedOrder: formatConvertedOrder(row),
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function resolveAdminActorId(
  adminEmail?: string | null
): Promise<bigint | null> {
  if (!adminEmail) return null;
  const admin = await userRepository.findByEmail(adminEmail);
  return admin?.internalId ? BigInt(admin.internalId) : null;
}

export const bulkOrderService = {
  async searchProducts(search?: string): Promise<BulkOrderProductOption[]> {
    return bulkOrderRepository.searchProducts(search);
  },

  async checkAvailability(
    variantUnitPriceId: string,
    quantity: number
  ): Promise<BulkOrderAvailabilityResponse> {
    return bulkOrderRepository.checkAvailability(variantUnitPriceId, quantity);
  },

  async submitBulkOrderEnquiry(
    input: CreateBulkOrderInput
  ): Promise<BulkOrderEnquiryResponse> {
    const created = await bulkOrderRepository.create(input);

    emailService
      .sendBulkOrderAcknowledgementEmail(created.email, created.name, {
        companyName: created.company_name,
        productInterest: created.product_interest,
        quantity: created.quantity,
      })
      .catch((error) => {
        console.error(
          "[BULK ORDER SERVICE] Failed to send acknowledgement email:",
          error
        );
      });

    return formatBulkOrderResponse(created);
  },

  async getAdminBulkOrders(
    params: AdminBulkOrderListParams = {}
  ): Promise<AdminBulkOrderListResponse> {
    const result = await bulkOrderRepository.findAdminAll(params);

    return {
      data: result.data.map((row) => formatAdminBulkOrderListItem(row)),
      meta: {
        page: result.page,
        limit: result.pageSize,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: Math.ceil(result.total / result.pageSize) || 1,
      },
    };
  },

  async getAdminBulkOrderByUuid(uuid: string): Promise<BulkOrderEnquiryResponse> {
    const row = await bulkOrderRepository.findByUuid(uuid);
    if (!row) {
      throw ApiError.notFound("Bulk order enquiry not found");
    }

    return formatBulkOrderResponse(row);
  },

  async updateBulkOrderStatus(
    uuid: string,
    status: BulkOrderEnquiryStatus,
    adminEmail?: string | null,
    comment?: string | null
  ): Promise<BulkOrderEnquiryResponse> {
    if (status === "accepted") {
      throw ApiError.badRequest(
        "Use Accept & Convert to Order to accept an enquiry and deduct inventory stock."
      );
    }

    const existing = await bulkOrderRepository.findByUuid(uuid);
    if (!existing) {
      throw ApiError.notFound("Bulk order enquiry not found");
    }

    if (existing.status === "accepted" || existing.order_id !== null) {
      throw ApiError.badRequest(
        "This enquiry has already been accepted and converted into an order. Manage fulfillment in Sales -> Orders."
      );
    }

    const adminId = await resolveAdminActorId(adminEmail);

    const updated = await bulkOrderRepository.updateStatusByUuid(
      uuid,
      status,
      adminId,
      comment
    );
    if (!updated) {
      throw ApiError.notFound("Bulk order enquiry not found");
    }

    return formatBulkOrderResponse(updated);
  },

  async acceptBulkOrder(
    uuid: string,
    input: AcceptBulkOrderInput,
    adminEmail?: string | null
  ): Promise<BulkOrderEnquiryResponse> {
    const adminId = await resolveAdminActorId(adminEmail);
    if (!adminId) {
      throw ApiError.unauthorized("Session expired. Please sign in again.");
    }

    const accepted = await bulkOrderRepository.acceptAndConvertToOrder({
      uuid,
      adminId,
      input,
    });

    const formatted = formatBulkOrderResponse(accepted);

    if (formatted.convertedOrder) {
      emailService
        .sendBulkOrderAcceptedEmail(formatted.email, {
          name: formatted.name,
          orderNumber: formatted.convertedOrder.orderNumber,
          productLabel:
            formatted.productInfo?.label ||
            formatted.productInterest ||
            "Bulk Order Item",
          approvedQuantity: formatted.approvedQuantity ?? formatted.quantity,
          unitPrice: formatted.quotedUnitPrice ?? input.unitPrice,
          totalAmount: formatted.convertedOrder.totalAmount,
          paymentStatus: formatted.convertedOrder.paymentStatus,
        })
        .catch((error) => {
          console.error(
            "[BULK ORDER SERVICE] Failed to send acceptance email:",
            error
          );
        });
    }

    return formatted;
  },
};
