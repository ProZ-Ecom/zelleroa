import crypto from "crypto";
import { encryptField } from "@/lib/security/field-crypto";
import { createCommissionsForOrder, syncCommissionsWithOrderStatus } from "@/features/agents/services/commission.service";
import { db } from "@/lib/db/prisma";
import { Prisma } from "@/generated/prisma";
import { ApiError } from "@/lib/api/api-error";
import { formatVariantMeasurement } from "@/features/variants/utils/measurement.util";
import { recordStockMovement } from "@/features/inventory/services/stock-ledger.service";
import { getReturnWindow } from "@/features/returns/lib/policy";
import {
  buildOrderTimeline,
  summarizeReplacementRequest,
  summarizeReturnRequest,
} from "@/features/returns/lib/summary";
import {
  replacementRequestInclude,
  returnRequestInclude,
} from "@/features/returns/lib/includes";
import { getCourierTrackingUrl } from "@/lib/shipping/couriers";
import { formatPrice } from "@/lib/utils";

/**
 * `payment_methods.code` of the row every recorded cash collection points at.
 * Created on first use, exactly like the RAZORPAY row.
 */
export const COD_PAYMENT_METHOD_CODE = "COD";
import type {
  OrderDetailResponse,
  OrderReferralDto,
  OrderPaymentDto,
  OrderListItemResponse,
  OrderItemResponse,
  OrderAddressResponse,
  OrderStatusHistoryResponse,
  OrderListResponse,
  AdminOrdersCountResponse,
} from "../types";
import type {
  CustomerOrdersQueryInput,
  CustomerOrdersListInput,
  AdminOrdersListInput,
} from "../validations/order.schema";

export const orderAddressInclude = Prisma.validator<Prisma.OrderAddressInclude>()({});

export const orderItemInclude = Prisma.validator<Prisma.OrderItemInclude>()({
  product: {
    select: {
      id: true,
      uuid: true,
      name: true,
      images: {
        where: { is_active: true },
        orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
        take: 1,
      },
    },
  },
  style: {
    select: {
      id: true,
      uuid: true,
      name: true,
      images: {
        where: { is_active: true },
        orderBy: [{ is_primary: "desc" }, { sort_order: "asc" }],
        take: 1,
      },
    },
  },
  // Direct variant link — variant_unit_price is nullable, so it can't be the
  // only path to the color's images.
  variant: {
    select: {
      id: true,
      uuid: true,
      variant_name: true,
      color_name: true,
      color_hex: true,
      product_variant_images: {
        where: { is_active: true },
        orderBy: [{ is_primary: "desc" }, { sort_order: "asc" }],
        take: 1,
      },
    },
  },
  variant_unit_price: {
    select: {
      id: true,
      uuid: true,
      sku: true,
      unit_value: true,
      attribute_value: { select: { value: true } },
      // Live sku/unit fallback for display; the authoritative values for an
      // already-placed order are the *_snapshot fields on OrderItem itself.
      product_units: {
        select: {
          id: true,
          uuid: true,
          name: true,
          code: true,
          type: true,
        },
      },
      variant: {
        select: {
          id: true,
          uuid: true,
          variant_name: true,
          color_name: true,
          product_variant_images: {
            where: { is_active: true },
            orderBy: [{ is_primary: "desc" }, { sort_order: "asc" }],
            take: 1,
          },
        },
      },
    },
  },
  reviews: {
    where: { is_active: true },
    select: {
      id: true,
      uuid: true,
      rating: true,
      title: true,
      comment: true,
      isApproved: true,
      createdAt: true,
    },
    take: 1,
  },
});

export const orderDetailInclude = Prisma.validator<Prisma.OrderInclude>()({
  ordered_by: {
    select: { name: true, agent_profile: { select: { agent_code: true } } },
  },
  user: {
    select: {
      id: true,
      uuid: true,
      cust_id: true,
      name: true,
      email: true,
      phone: true,
    },
  },
  address: {
    where: { is_active: true },
  },
  items: {
    where: { is_active: true },
    include: orderItemInclude,
  },
  order_status_history: {
    where: { is_active: true },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
  },
  return_requests: {
    where: { is_active: true },
    orderBy: { requested_at: "desc" },
    include: returnRequestInclude,
  },
  replacement_requests: {
    where: { is_active: true },
    orderBy: { requested_at: "desc" },
    include: replacementRequestInclude,
  },
  refunds: {
    where: { is_active: true },
    orderBy: { id: "asc" },
  },
  payments: {
    where: { status: "success" },
    orderBy: { id: "asc" },
    take: 1,
    select: { updatedAt: true },
  },
  shipments: {
    where: { is_active: true },
    orderBy: { id: "desc" },
    take: 1,
    include: {
      delivery_staff: {
        select: {
          id: true,
          uuid: true,
          name: true,
          email: true,
          phone: true,
        },
      },
      delivery_partners: true,
      shipment_tracking: {
        where: { is_active: true },
        orderBy: { id: "asc" },
      },
    },
  },
});

export function formatOrderAddress(
  address?: Prisma.OrderAddressGetPayload<typeof orderAddressInclude> | null
): OrderAddressResponse | null {
  if (!address) return null;
  const addressType = address.type === "billing" ? "billing" : "shipping";
  return {
    id: address.uuid || String(address.id),
    type: address.type,
    addressType,
    fullName: address.full_name,
    phone: address.phone,
    addressLine1: address.address_line1,
    addressLine2: address.address_line2 ?? null,
    landmark: address.landmark ?? null,
    city: address.city,
    state: address.state,
    pincode: address.pincode,
    country: address.country,
    latitude: address.latitude ? Number(address.latitude) : null,
    longitude: address.longitude ? Number(address.longitude) : null,
  };
}

export function formatOrderItem(
  item: Prisma.OrderItemGetPayload<{ include: typeof orderItemInclude }>
): OrderItemResponse {
  const unitPrice = item.variant_unit_price;
  const variant = unitPrice?.variant ?? item.variant;
  const measurement = formatVariantMeasurement(
    unitPrice?.product_units,
    unitPrice?.unit_value ?? 0
  );

  // Most specific first: color (variant) → Style gallery → product.
  const primaryImage =
    variant?.product_variant_images?.[0]?.image_url ||
    item.variant?.product_variant_images?.[0]?.image_url ||
    item.style?.images?.[0]?.image_url ||
    item.product?.images?.[0]?.image_url ||
    null;

  return {
    id: item.uuid || String(item.id),
    productId: item.product?.uuid || String(item.productId),
    itemId: item.style?.uuid || String(item.styleId),
    variantId: variant?.uuid || item.variant?.uuid || String(variant?.id ?? item.variantId ?? ""),
    variantUnitPriceId: unitPrice?.uuid || (item.variantUnitPriceId ? String(item.variantUnitPriceId) : ""),
    productName: item.product_name_snapshot,
    itemName: item.item_name_snapshot,
    variantName: item.variant_snapshot,
    sku: item.sku_snapshot,
    measurement,
    // Historical selection; orders placed before snapshots existed fall back to live data.
    attributes: Array.isArray(item.attributes_snapshot)
      ? (item.attributes_snapshot as unknown as Array<{ name: string; value: string }>)
      : [
          ...(variant?.color_name ? [{ name: "Color", value: variant.color_name }] : []),
          ...(unitPrice?.attribute_value?.value
            ? [{ name: "Size", value: unitPrice.attribute_value.value }]
            : Number(unitPrice?.unit_value ?? 0) > 0 && unitPrice?.product_units
              ? [
                  {
                    name: "Size",
                    value: `${Number(unitPrice.unit_value)} ${unitPrice.product_units.code || unitPrice.product_units.name}`,
                  },
                ]
              : []),
        ],
    primaryImage,
    colorName: item.variant?.color_name ?? variant?.color_name ?? null,
    colorHex: item.variant?.color_hex ?? null,
    quantity: item.quantity,
    unitPrice: Number(item.unit_price),
    discountAmount: Number(item.discount_amount ?? 0),
    taxAmount: Number(item.tax_amount),
    totalPrice: Number(item.total_price),
    isReviewed: Boolean(item.reviews && item.reviews.length > 0),
    review: item.reviews?.[0]
      ? {
          id: item.reviews[0].uuid || String(item.reviews[0].id),
          rating: item.reviews[0].rating,
          title: item.reviews[0].title ?? null,
          comment: item.reviews[0].comment ?? null,
          isApproved: item.reviews[0].isApproved,
          createdAt: item.reviews[0].createdAt,
        }
      : null,
  };
}

export function formatOrderStatusHistory(
  history: Prisma.order_status_historyGetPayload<{}>
): OrderStatusHistoryResponse {
  return {
    id: String(history.id),
    status: history.status,
    note: history.note ?? null,
    createdAt: history.created_at,
  };
}

export function formatOrderDelivery(
  shipments?: Array<{
    id: bigint;
    uuid: string | null;
    assignment_status: string | null;
    created_at: Date;
    accepted_at: Date | null;
    delivered_at: Date | null;
    delivery_staff?: {
      id: bigint;
      uuid: string | null;
      name: string;
      email?: string | null;
      phone: string | null;
    } | null;
  }> | null
) {
  if (!shipments || shipments.length === 0) {
    return {
      isAssigned: false,
      assignmentStatus: null,
      deliveryId: null,
      staff: null,
      assignedAt: null,
    };
  }

  const latest = shipments[0];
  const staff = latest.delivery_staff;

  const isAssigned = latest.assignment_status !== null;

  return {
    isAssigned,
    assignmentStatus: latest.assignment_status || null,
    deliveryId: latest.uuid || String(latest.id),
    staff: staff
      ? {
          id: staff.uuid || String(staff.id),
          name: staff.name,
          email: staff.email ?? null,
          phone: staff.phone ?? null,
        }
      : null,
    assignedAt: latest.created_at ? latest.created_at.toISOString() : null,
  };
}

export function formatCourierShipment(
  shipments?: Array<{
    uuid: string | null;
    id: bigint;
    status: string;
    tracking_number: string | null;
    delivery_partners?: { name: string; code: string } | null;
    shipment_tracking?: Array<{
      status: string;
      location: string | null;
      note: string | null;
      tracked_at: Date;
    }>;
  }> | null
) {
  const shipment = shipments?.find((s) => s.delivery_partners && s.tracking_number);
  if (!shipment || !shipment.delivery_partners || !shipment.tracking_number) return null;

  return {
    id: shipment.uuid || String(shipment.id),
    carrier: shipment.delivery_partners.name,
    trackingNumber: shipment.tracking_number,
    trackingUrl: getCourierTrackingUrl(shipment.delivery_partners.code, shipment.tracking_number),
    status: shipment.status,
    timeline: (shipment.shipment_tracking || []).map((t) => ({
      status: t.status,
      location: t.location,
      note: t.note,
      trackedAt: t.tracked_at,
    })),
  };
}

/** An agent-keyed order for a non-registered buyer shows the buyer's own details, not the agent's. */
function formatOrderCustomer(order: {
  userId: bigint;
  is_manual_customer: boolean;
  manual_customer_name: string | null;
  manual_customer_phone: string | null;
  manual_customer_email: string | null;
  user?: { uuid: string | null; cust_id: string | null; name: string; email: string | null; phone: string | null } | null;
}) {
  if (order.is_manual_customer) {
    return {
      id: `manual-${order.userId}`,
      customerId: null,
      name: order.manual_customer_name || "Walk-in customer",
      email: order.manual_customer_email,
      phone: order.manual_customer_phone,
    };
  }
  return {
    id: order.user?.uuid || String(order.userId),
    customerId: order.user?.cust_id ?? null,
    name: order.user?.name || "",
    email: order.user?.email ?? null,
    phone: order.user?.phone ?? null,
  };
}

export function formatOrderDetail(
  order: Prisma.OrderGetPayload<{ include: typeof orderDetailInclude }>
): OrderDetailResponse {
  const customer = formatOrderCustomer(order);

  const items = (order.items || []).map(formatOrderItem);
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

  const shippingRaw = (order.address || []).find((a) => a.type === "shipping");
  const billingRaw = (order.address || []).find((a) => a.type === "billing");

  const shippingAddress = formatOrderAddress(shippingRaw);
  const billingAddress = formatOrderAddress(billingRaw || shippingRaw);

  const statusHistory = (order.order_status_history || []).map(
    formatOrderStatusHistory
  );

  const returnRequests = (order.return_requests || []).map(summarizeReturnRequest);
  const replacementRequests = (order.replacement_requests || []).map(
    summarizeReplacementRequest
  );
  const deliveredAt = resolveDeliveredAt(order);
  const { deliveredAt: windowDelivered, ...windowRest } = getReturnWindow(
    order.order_status,
    deliveredAt
  );

  return {
    id: order.uuid || String(order.id),
    orderNumber: order.orderNumber,
    customer,
    status: order.order_status,
    paymentStatus: order.payment_status,
    paymentMethod: inferOrderPaymentMethod(order),
    orderSource: (order as any).order_source ?? null,
    subtotal: Number(order.subtotal),
    discountAmount: Number(order.discountAmount),
    taxAmount: Number(order.taxAmount),
    shippingCharge: Number(order.shipping_charge),
    totalAmount: Number(order.totalAmount),
    totalItems,
    delivery: formatOrderDelivery((order as any).shipments),
    courierShipment: formatCourierShipment((order as any).shipments),
    notes: order.notes ?? null,
    invoiceNumber: (order as any).invoice_number ?? null,
    bankDetails: order.bank_account_holder
      ? {
          accountHolder: order.bank_account_holder,
          bankName: order.bank_name,
          accountNumberLast4: order.bank_account_last4,
          ifsc: order.bank_ifsc,
        }
      : null,
    placedByAgent:
      order.order_source === "AGENT_PLACED_FOR_CUSTOMER" && order.ordered_by
        ? {
            name: order.ordered_by.name,
            agentCode: order.ordered_by.agent_profile?.agent_code ?? null,
          }
        : null,
    placedAt: order.placed_at ?? null,
    deliveredAt,
    cancellation: formatCancellation(order),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items,
    shippingAddress,
    billingAddress,
    statusHistory,
    returnWindow: { ...windowRest, deliveredAt: windowDelivered },
    refunds: (order.refunds || []).map((r) => ({
      id: String(r.id),
      amount: Number(r.amount),
      status: r.status,
      processedAt: r.processed_at ?? null,
      createdAt: r.created_at,
    })),
    returnRequests,
    replacementRequests,
    timeline: buildOrderTimeline({
      orderStatus: order.order_status,
      placedAt: order.placed_at ?? order.createdAt,
      paymentStatus: order.payment_status,
      paymentConfirmedAt: order.payments?.[0]?.updatedAt ?? null,
      statusHistory: order.order_status_history || [],
      requests: [...returnRequests, ...replacementRequests],
    }),
  };
}

/** `delivered_at` is authoritative; older rows fall back to the delivery history entry. */
export function resolveDeliveredAt(order: {
  order_status: string;
  delivered_at?: Date | null;
  updatedAt: Date;
  order_status_history?: Array<{ status: string; created_at: Date }>;
}): Date | null {
  if (order.delivered_at) return order.delivered_at;
  if (order.order_status !== "delivered" && order.order_status !== "returned") return null;
  const row = (order.order_status_history || [])
    .filter((h) => h.status === "delivered")
    .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())[0];
  return row?.created_at ?? order.updatedAt;
}

function formatCancellation(order: {
  order_status: string;
  cancelled_at?: Date | null;
  cancellation_reason?: string | null;
  cancellation_comment?: string | null;
  cancelled_by?: string | null;
}) {
  if (order.order_status !== "cancelled") return null;
  return {
    cancelledAt: order.cancelled_at ?? null,
    reason: order.cancellation_reason ?? null,
    comment: order.cancellation_comment ?? null,
    cancelledBy: order.cancelled_by ?? null,
  };
}

/**
 * Which way an order was paid. The Order row has no payment-method column, so
 * this reads it back off the traces the checkout left: the COD bank details,
 * the COD wording in the notes or status history, and the absence of any
 * gateway payment on an order that was confirmed while still unpaid.
 *
 * Both list and detail rows go through here so the admin never sees one view
 * call an order COD and the other call it CARD. Lists pass no history, which
 * only loses a clue - it never turns a COD order into a CARD one.
 */
export function inferOrderPaymentMethod(order: {
  bank_account_holder?: string | null;
  notes?: string | null;
  order_status?: string | null;
  payment_status?: string | null;
  order_source?: string | null;
  order_status_history?: Array<{ note?: string | null }> | null;
  payments?: Array<unknown> | null;
}): "COD" | "CARD" {
  // 1. Any order placed through the Sales Partner (Agent) portal is Cash on Delivery (COD)
  if (
    order.order_source === "AGENT_PLACED_FOR_CUSTOMER" ||
    order.order_source === "AGENT_OWN"
  ) {
    return "COD";
  }

  // 2. An order where a cash payment was recorded
  const hasCashPayment = (order.payments || []).some((p: any) =>
    p?.payment_methods?.code === "COD" ||
    p?.gatewayResponse?.source === "COD_CASH_COLLECTED"
  );
  if (hasCashPayment) return "COD";

  const mentionsCod = (text?: string | null) => {
    const upper = (text || "").toUpperCase();
    return upper.includes("COD") || upper.includes("CASH ON DELIVERY");
  };

  // 3. Clues from bank account, notes, or status history
  if (
    Boolean(order.bank_account_holder) ||
    mentionsCod(order.notes) ||
    (order.order_status_history || []).some((h) => mentionsCod(h.note))
  ) {
    return "COD";
  }

  // 4. Live order that has progressed without an online payment
  const hasOnlinePayments = (order.payments || []).some(
    (p: any) => p?.status === "success" && p?.payment_methods?.code !== "COD"
  );
  const isPendingCod =
    order.payment_status === "pending" &&
    !hasOnlinePayments &&
    order.order_status !== "cancelled" &&
    order.order_status !== "pending";

  if (isPendingCod) return "COD";

  return "CARD";
}

export function formatOrderListItem(
  order: Prisma.OrderGetPayload<{
    include: {
      user: {
        select: {
          id: true;
          uuid: true;
          cust_id: true;
          name: true;
          email: true;
          phone: true;
        };
      };
      items: {
        where: { is_active: true };
        select: { quantity: true };
      };
    };
  }>
): OrderListItemResponse {
  const customer = formatOrderCustomer(order);

  const totalItems = (order.items || []).reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  return {
    id: order.uuid || String(order.id),
    orderNumber: order.orderNumber,
    customer,
    status: order.order_status,
    paymentStatus: order.payment_status,
    paymentMethod: inferOrderPaymentMethod(order),
    orderSource: (order as any).order_source ?? null,
    subtotal: Number(order.subtotal),
    discountAmount: Number(order.discountAmount),
    taxAmount: Number(order.taxAmount),
    shippingCharge: Number(order.shipping_charge),
    totalAmount: Number(order.totalAmount),
    totalItems,
    delivery: formatOrderDelivery((order as any).shipments),
    courierShipment: formatCourierShipment((order as any).shipments),
    notes: order.notes ?? null,
    invoiceNumber: (order as any).invoice_number ?? null,
    placedAt: order.placed_at ?? null,
    deliveredAt: order.delivered_at ?? null,
    cancellation: formatCancellation(order),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export async function generateUniqueOrderNumber(
  prismaClient: Prisma.TransactionClient | typeof db = db
): Promise<string> {
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10).replace(/-/g, "");

  for (let i = 0; i < 10; i++) {
    const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
    const orderNumber = `ORD-${dateStr}-${randomHex}`;

    const existing = await prismaClient.order.findUnique({
      where: { orderNumber },
      select: { id: true },
    });

    if (!existing) {
      return orderNumber;
    }
  }

  // Fallback with timestamp
  return `ORD-${dateStr}-${Date.now().toString().slice(-6)}`;
}

export const orderRepository = {
  /** Payment attempts of one order with their method and gateway references (admin view). */
  async findOrderPayments(orderUuid: string): Promise<OrderPaymentDto[]> {
    const payments = await db.payment.findMany({
      where: { order: { uuid: orderUuid } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        gateway: true,
        gateway_order_id: true,
        gateway_payment_id: true,
        createdAt: true,
        payment_methods: { select: { name: true, code: true } },
      },
    });
    return payments.map((p) => ({
      id: p.id.toString(),
      methodName: p.payment_methods.name,
      methodCode: p.payment_methods.code,
      amount: Number(p.amount),
      currency: p.currency,
      status: p.status,
      gateway: p.gateway,
      gatewayOrderId: p.gateway_order_id,
      gatewayPaymentId: p.gateway_payment_id,
      createdAt: p.createdAt,
    }));
  },

  /** Referral/commission summary of one order (admin view). Null when the order has no agent. */
  async findOrderReferral(orderUuid: string): Promise<OrderReferralDto | null> {
    const order = await db.order.findFirst({
      where: { uuid: orderUuid },
      select: {
        referral_code: true,
        commission_percentage: true,
        commission_amount: true,
        order_source: true,
        is_manual_customer: true,
        manual_customer_name: true,
        manual_customer_phone: true,
        ordered_by: { select: { name: true } },
        agent: { select: { name: true, agent_profile: { select: { agent_code: true } } } },
        commissions: { select: { status: true, commission_amount: true, product_amount: true } },
      },
    });
    if (!order?.agent) return null;

    const activeCommissions = order.commissions.filter(
      (c) => !["cancelled", "reversed"].includes(c.status)
    );
    const statuses = new Set(order.commissions.map((c) => c.status));
    const activeStatuses = new Set(activeCommissions.map((c) => c.status));
    const total = activeCommissions.reduce((sum, c) => sum + Number(c.commission_amount), 0);
    const base = activeCommissions.reduce((sum, c) => sum + Number(c.product_amount), 0);
    return {
      orderSource: order.order_source,
      orderedByName: order.ordered_by?.name ?? null,
      manualCustomer: order.is_manual_customer
        ? { name: order.manual_customer_name ?? "", phone: order.manual_customer_phone ?? null }
        : null,
      referralCode: order.referral_code,
      agentName: order.agent.name,
      agentCode: order.agent.agent_profile?.agent_code ?? null,
      commissionPercentage:
        order.commission_percentage != null
          ? Number(order.commission_percentage)
          : base > 0
            ? Math.round((total * 10000) / base) / 100
            : 0,
      commissionAmount:
        order.commission_amount != null
          ? Number(order.commission_amount)
          : Math.round(total * 100) / 100,
      commissionStatus:
        activeCommissions.length === 0
          ? statuses.size === 1
            ? [...statuses][0]
            : statuses.size === 0
              ? "none"
              : "mixed"
          : activeStatuses.size === 1
            ? [...activeStatuses][0]
            : "mixed",
    };
  },

  async createCustomerOrderTransaction(params: {
    userId: bigint;
    agentId?: bigint | null;
    referralCode?: string | null;
    orderSource?: "CUSTOMER_DIRECT" | "AGENT_PLACED_FOR_CUSTOMER" | "AGENT_OWN";
    /** Who physically placed the order (agent for agent-placed/own orders). Defaults to the customer. */
    orderedById?: bigint | null;
    /** Agent-placed order for a buyer with no account: `userId` is then the agent, details below the customer. */
    manualCustomer?: { name: string; phone: string; email?: string | null } | null;
    /** Absent for agent-placed orders, which are built from explicit lines instead of a cart. */
    cartId?: bigint | null;
    subtotal: number;
    discountAmount?: number;
    shippingCharge?: number;
    totalAmount: number;
    notes?: string;
    bankDetails?: {
      accountHolder: string;
      bankName: string;
      accountNumber: string;
      ifsc: string;
    };
    orderStatus?: "pending" | "confirmed";
    paymentStatus?: "pending" | "paid";
    paymentMethod?: string;
    coupon?: { id: bigint; discountAmount: number };
    shippingAddress: {
      fullName: string;
      phone: string;
      addressLine1: string;
      addressLine2?: string | null;
      landmark?: string | null;
      city: string;
      state: string;
      pincode?: string | null;
      country?: string | null;
      latitude?: number | null;
      longitude?: number | null;
    };
    billingAddress: {
      fullName: string;
      phone: string;
      addressLine1: string;
      addressLine2?: string | null;
      landmark?: string | null;
      city: string;
      state: string;
      pincode?: string | null;
      country?: string | null;
      latitude?: number | null;
      longitude?: number | null;
    };
    items: Array<{
      productId: bigint;
      styleId: bigint;
      variantId: bigint;
      variantUnitPriceId: bigint;
      productName: string;
      itemName: string;
      attributes?: Array<{ name: string; value: string }>;
      variantName: string;
      sku: string;
      quantity: number;
      unitPrice: number;
      discountAmount: number;
      taxAmount: number;
      totalPrice: number;
    }>;
  }): Promise<OrderDetailResponse> {
    return db.$transaction(async (tx) => {
      const now = new Date();
      const actorId = params.orderedById ?? params.userId;

      // 0. Claim the cart atomically. Two concurrent submits (double-click, two
      // tabs, retry) both read the same active cart; only the one that flips it
      // to "converted" may go on to create an order. The loser updates 0 rows.
      if (params.cartId) {
        const claimedCart = await tx.cart.updateMany({
          where: { id: params.cartId, status: "active" },
          data: {
            status: "converted",
            last_activity_at: now,
            updatedAt: now,
            updated_by: params.userId,
          },
        });
        if (claimedCart.count !== 1) {
          throw ApiError.conflict(
            "This order has already been placed or your cart changed. Please check your orders."
          );
        }
      }

      const orderNumber = await generateUniqueOrderNumber(tx);

      // 1. Create Order
      const createdOrder = await tx.order.create({
        data: {
          uuid: crypto.randomUUID(),
          orderNumber,
          userId: params.userId,
          agent_id: params.agentId ?? null,
          referral_code: params.agentId ? (params.referralCode ?? null) : null,
          order_source: params.orderSource ?? "CUSTOMER_DIRECT",
          ordered_by_id: actorId,
          is_manual_customer: Boolean(params.manualCustomer),
          manual_customer_name: params.manualCustomer?.name ?? null,
          manual_customer_phone: params.manualCustomer?.phone ?? null,
          manual_customer_email: params.manualCustomer?.email ?? null,
          cart_id: params.cartId ?? null,
          couponId: params.coupon?.id ?? null,
          order_status: (params.orderStatus ?? "pending") as any,
          payment_status: (params.paymentStatus ?? "pending") as any,
          subtotal: params.subtotal,
          discountAmount: params.discountAmount ?? 0,
          taxAmount: 0,
          shipping_charge: params.shippingCharge ?? 0,
          totalAmount: params.totalAmount,
          notes: params.notes ?? (params.paymentMethod === "COD" ? "Cash on Delivery (COD)" : null),
          bank_account_holder: params.bankDetails?.accountHolder?.trim() || null,
          bank_name: params.bankDetails?.bankName?.trim() || null,
          bank_account_number_enc: params.bankDetails?.accountNumber?.trim()
            ? encryptField(params.bankDetails.accountNumber.trim())
            : null,
          bank_account_last4: params.bankDetails?.accountNumber?.trim()
            ? params.bankDetails.accountNumber.trim().slice(-4)
            : null,
          bank_ifsc: params.bankDetails?.ifsc?.trim()?.toUpperCase() || null,
          placed_at: now,
          is_active: true,
          created_by: actorId,
          updated_by: actorId,
        },
      });

      // Update customer profile with bank details for future orders and refunds
      if (params.bankDetails?.accountNumber?.trim() && params.userId) {
        try {
          const rawAcc = params.bankDetails.accountNumber.trim();
          await tx.customer_profiles.upsert({
            where: { user_id: BigInt(params.userId) },
            update: {
              bank_account_holder: params.bankDetails.accountHolder.trim(),
              bank_name: params.bankDetails.bankName.trim(),
              bank_account_number_enc: encryptField(rawAcc),
              bank_account_last4: rawAcc.slice(-4),
              bank_ifsc: params.bankDetails.ifsc.trim().toUpperCase(),
              updated_at: now,
            },
            create: {
              uuid: crypto.randomUUID(),
              user_id: BigInt(params.userId),
              bank_account_holder: params.bankDetails.accountHolder.trim(),
              bank_name: params.bankDetails.bankName.trim(),
              bank_account_number_enc: encryptField(rawAcc),
              bank_account_last4: rawAcc.slice(-4),
              bank_ifsc: params.bankDetails.ifsc.trim().toUpperCase(),
              is_active: true,
              status: true,
            },
          });
        } catch (profileErr) {
          console.warn("[order] could not update customer profile with bank details:", profileErr);
        }
      }

      if (params.coupon) {
        await tx.coupon_usage.create({
          data: {
            coupon_id: params.coupon.id,
            user_id: params.userId,
            order_id: createdOrder.id,
            discount_amount: params.coupon.discountAmount,
          },
        });
      }

      // 2. Create Addresses (Shipping & Billing)
      await tx.orderAddress.createMany({
        data: [
          {
            uuid: crypto.randomUUID(),
            orderId: createdOrder.id,
            type: "shipping",
            full_name: params.shippingAddress.fullName,
            phone: params.shippingAddress.phone,
            address_line1: params.shippingAddress.addressLine1,
            address_line2: params.shippingAddress.addressLine2 ?? null,
            landmark: params.shippingAddress.landmark ?? null,
            city: params.shippingAddress.city,
            state: params.shippingAddress.state,
            pincode: params.shippingAddress.pincode || "",
            country: params.shippingAddress.country || "India",
            latitude: params.shippingAddress.latitude ?? null,
            longitude: params.shippingAddress.longitude ?? null,
            is_active: true,
            created_by: params.userId,
            updated_by: params.userId,
          },
          {
            uuid: crypto.randomUUID(),
            orderId: createdOrder.id,
            type: "billing",
            full_name: params.billingAddress.fullName,
            phone: params.billingAddress.phone,
            address_line1: params.billingAddress.addressLine1,
            address_line2: params.billingAddress.addressLine2 ?? null,
            landmark: params.billingAddress.landmark ?? null,
            city: params.billingAddress.city,
            state: params.billingAddress.state,
            pincode: params.billingAddress.pincode || "",
            country: params.billingAddress.country || "India",
            latitude: params.billingAddress.latitude ?? null,
            longitude: params.billingAddress.longitude ?? null,
            is_active: true,
            created_by: params.userId,
            updated_by: params.userId,
          },
        ],
      });

      // 3. Create Order Items
      // What each SKU costs right now, frozen onto the line: margin on a past
      // sale has to use the cost of the day, not whatever we pay for it later.
      const costRows = await tx.variantUnitPrice.findMany({
        where: { id: { in: params.items.map((i) => i.variantUnitPriceId) } },
        select: { id: true, avg_cost: true, cost_price: true },
      });
      const costBySku = new Map(
        costRows.map((r) => [String(r.id), r.avg_cost ?? r.cost_price ?? null])
      );

      await tx.orderItem.createMany({
        data: params.items.map((item) => ({
          uuid: crypto.randomUUID(),
          orderId: createdOrder.id,
          productId: item.productId,
          styleId: item.styleId,
          variantId: item.variantId,
          variantUnitPriceId: item.variantUnitPriceId,
          product_name_snapshot: item.productName,
          item_name_snapshot: item.itemName,
          variant_snapshot: item.variantName,
          attributes_snapshot: item.attributes ?? [],
          sku_snapshot: item.sku,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          unit_cost: costBySku.get(String(item.variantUnitPriceId)) ?? null,
          discount_amount: item.discountAmount,
          tax_amount: item.taxAmount,
          total_price: item.totalPrice,
          is_active: true,
          created_by: params.userId,
          updated_by: params.userId,
        })),
      });

      // 3.4. Agent commission rows (one per item) when the order is attributed to an agent.
      await createCommissionsForOrder(tx, createdOrder.id);

      // 3.5. Decrement stock for the exact variant+unit purchased, and log it.
      // A conditional updateMany (quantity_available >= requested) makes this
      // race-safe: if another order beat us to the last units, count is 0 and
      // we throw, rolling back the whole order transaction.
      for (const item of params.items) {
        await recordStockMovement(tx, {
          variantUnitPriceId: item.variantUnitPriceId,
          movementType: "SALE",
          direction: "out",
          quantity: item.quantity,
          referenceType: "order",
          referenceId: createdOrder.id,
          referenceNumber: orderNumber,
          reason: `Order ${orderNumber}`,
          actorId: params.userId,
          itemLabel: `${item.variantName} (SKU: ${item.sku})`,
        });
      }

      // 4. Create Status History
      await tx.order_status_history.create({
        data: {
          order_id: createdOrder.id,
          status: (params.orderStatus ?? "pending") as any,
          note:
            params.orderSource === "AGENT_PLACED_FOR_CUSTOMER"
              ? `Order placed by Sales Partner on behalf of the customer (COD)${params.notes ? `: ${params.notes}` : ""}`
              : params.orderSource === "AGENT_OWN"
                ? `Order placed by Sales Partner for themselves (COD)${params.notes ? `: ${params.notes}` : ""}`
                : params.paymentStatus === "paid"
                  ? `Order confirmed with payment via ${params.paymentMethod ?? "CARD"}${params.notes ? `: ${params.notes}` : ""}`
                  : params.paymentMethod === "COD"
                    ? `Order placed via Cash on Delivery (COD)${params.notes ? `: ${params.notes}` : ""}`
                    : (params.notes || "Order placed by customer"),
          changed_by: actorId,
          is_active: true,
          created_by: actorId,
          updated_by: actorId,
        },
      });

      // 5. Deactivate cart items (the cart itself was claimed in step 0)
      if (params.cartId) {
        await tx.cartItem.updateMany({
          where: {
            cartId: params.cartId,
            is_active: true,
          },
          data: {
            is_active: false,
            updatedAt: now,
            updated_by: params.userId,
          },
        });
      }

      // 6. Fetch created full order
      const fullOrder = await tx.order.findUniqueOrThrow({
        where: { id: createdOrder.id },
        include: orderDetailInclude,
      });

      return formatOrderDetail(fullOrder);
    });
  },

  async findCustomerOrders(
    userId: bigint,
    params: CustomerOrdersListInput | CustomerOrdersQueryInput = {}
  ): Promise<OrderListResponse<OrderDetailResponse>> {
    const page = Number(params.page ?? 1) || 1;
    const limit =
      Number((params as any).limit ?? params.pageSize ?? 20) || 20;

    // Orders an agent keyed in for someone with no account sit under the agent's userId but are not theirs.
    const where: Prisma.OrderWhereInput = {
      userId,
      is_active: true,
      is_manual_customer: false,
    };

    // 1. Resolve requested status(es) flexibly (single string, array, or nested filters)
    const rawStatuses: string[] = [];
    const collectStatus = (val: unknown) => {
      if (!val) return;
      if (Array.isArray(val)) {
        val.forEach((v) => typeof v === "string" && rawStatuses.push(v));
      } else if (typeof val === "string") {
        rawStatuses.push(val);
      }
    };

    collectStatus(params.status);
    collectStatus((params as any).statuses);
    collectStatus((params as any).filters?.status);
    collectStatus((params as any).filters?.statuses);

    const validStatuses: any[] = [];
    for (const raw of rawStatuses) {
      const normalized = raw.trim().toLowerCase().replace(/\s+/g, "_");
      if (
        normalized === "order_placed" ||
        normalized === "orderplaced" ||
        normalized === "placed"
      ) {
        validStatuses.push("pending", "confirmed");
      } else if (
        normalized === "out_of_delivery" ||
        normalized === "out_for_delivery" ||
        normalized === "outfordelivery" ||
        normalized === "outdelivery"
      ) {
        validStatuses.push("out_for_delivery");
      } else if (
        [
          "pending",
          "confirmed",
          "processing",
          "packed",
          "shipped",
          "out_for_delivery",
          "delivered",
          "cancelled",
          "returned",
        ].includes(normalized)
      ) {
        validStatuses.push(normalized);
      }
    }

    if (validStatuses.length === 1) {
      where.order_status = validStatuses[0];
    } else if (validStatuses.length > 1) {
      where.order_status = { in: Array.from(new Set(validStatuses)) };
    }

    // 2. Resolve requested payment status(es)
    const rawPaymentStatuses: string[] = [];
    const collectPaymentStatus = (val: unknown) => {
      if (!val) return;
      if (Array.isArray(val)) {
        val.forEach((v) => typeof v === "string" && rawPaymentStatuses.push(v));
      } else if (typeof val === "string") {
        rawPaymentStatuses.push(val);
      }
    };

    collectPaymentStatus((params as any).paymentStatus);
    collectPaymentStatus((params as any).paymentStatuses);
    collectPaymentStatus((params as any).filters?.paymentStatus);
    collectPaymentStatus((params as any).filters?.paymentStatuses);

    const validPayments = rawPaymentStatuses
      .map((s) => s.trim().toLowerCase())
      .filter((s): s is any =>
        ["pending", "paid", "failed", "refunded", "partial_refund"].includes(s)
      );

    if (validPayments.length === 1) {
      where.payment_status = validPayments[0];
    } else if (validPayments.length > 1) {
      where.payment_status = { in: Array.from(new Set(validPayments)) };
    }

    if (params.search && params.search.trim()) {
      const cleanTerm = params.search.trim();
      const strippedNumber = cleanTerm.replace(/^#/, "");
      where.OR = [
        { orderNumber: { contains: cleanTerm } },
        ...(strippedNumber !== cleanTerm ? [{ orderNumber: { contains: strippedNumber } }] : []),
        {
          items: {
            some: {
              is_active: true,
              product_name_snapshot: { contains: cleanTerm },
            },
          },
        },
      ];
    }

    const sortOrder =
      String(params.sortOrder || "desc").toLowerCase() === "asc" ? "asc" : "desc";
    let orderBy: Prisma.OrderOrderByWithRelationInput = { createdAt: sortOrder };

    if (params.sortBy === "orderNumber") {
      orderBy = { orderNumber: sortOrder };
    } else if (params.sortBy === "createdAt") {
      orderBy = { createdAt: sortOrder };
    } else if (params.sortBy === "updatedAt") {
      orderBy = { updatedAt: sortOrder };
    } else if (params.sortBy === "placedAt") {
      orderBy = { placed_at: sortOrder };
    } else if (params.sortBy === "totalAmount") {
      orderBy = { totalAmount: sortOrder };
    }

    const [orders, total] = await Promise.all([
      db.order.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: orderDetailInclude,
      }),
      db.order.count({ where }),
    ]);

    return {
      data: orders.map(formatOrderDetail),
      meta: {
        page,
        limit,
        pageSize: limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async findCustomerOrderByUuid(
    userId: bigint,
    uuid: string
  ): Promise<OrderDetailResponse | null> {
    if (!uuid || uuid === "undefined" || uuid === "null") {
      return null;
    }

    const isNumeric = /^\d+$/.test(uuid);
    const order = await db.order.findFirst({
      where: {
        userId,
        is_active: true,
        is_manual_customer: false,
        OR: [
          { uuid },
          { orderNumber: uuid },
          ...(isNumeric ? [{ id: BigInt(uuid) }] : []),
        ],
      },
      include: orderDetailInclude,
    });

    return order ? formatOrderDetail(order) : null;
  },

  buildAdminOrdersWhere(params: AdminOrdersListInput): Prisma.OrderWhereInput {
    const where: Prisma.OrderWhereInput = {
      is_active: true,
    };

    if (params.orderSource) {
      where.order_source = params.orderSource;
    } else if (params.channel === "pos") {
      where.order_source = "POS";
    } else if (params.channel === "online" || !params.channel) {
      where.order_source = { not: "POS" };
    }

    if (params.customerId) {
      where.user = { uuid: params.customerId };
    }

    if (params.status) {
      where.order_status = params.status;
    }

    if (params.paymentStatus) {
      where.payment_status = params.paymentStatus;
    }

    if (params.search) {
      const s = params.search;
      where.OR = [
        { orderNumber: { contains: s } },
        { user: { name: { contains: s } } },
        { user: { email: { contains: s } } },
        { user: { phone: { contains: s } } },
        { user: { cust_id: { contains: s } } },
        { manual_customer_name: { contains: s } },
        { manual_customer_phone: { contains: s } },
        { manual_customer_email: { contains: s } },
      ];
    }

    return where;
  },

  async countAdminOrders(
    params: AdminOrdersListInput
  ): Promise<AdminOrdersCountResponse> {
    const baseWhere: Prisma.OrderWhereInput = {
      is_active: true,
    };

    if (params.orderSource) {
      baseWhere.order_source = params.orderSource;
    } else if (params.channel === "pos") {
      baseWhere.order_source = "POS";
    } else if (params.channel === "online" || !params.channel) {
      baseWhere.order_source = { not: "POS" };
    }

    if (params.customerId) {
      baseWhere.user = { uuid: params.customerId };
    }

    if (params.paymentStatus) {
      baseWhere.payment_status = params.paymentStatus;
    }

    if (params.search) {
      const s = params.search;
      baseWhere.OR = [
        { orderNumber: { contains: s } },
        { user: { name: { contains: s } } },
        { user: { email: { contains: s } } },
        { user: { phone: { contains: s } } },
        { user: { cust_id: { contains: s } } },
        { manual_customer_name: { contains: s } },
        { manual_customer_phone: { contains: s } },
        { manual_customer_email: { contains: s } },
      ];
    }

    const whereToUse = params.status
      ? { ...baseWhere, order_status: params.status }
      : baseWhere;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [grouped, returnRequestsCount, replacementRequestsCount, channelGrouped, todayCount, revenueAgg] = await Promise.all([
      db.order.groupBy({
        by: ["order_status"],
        where: whereToUse,
        _count: {
          id: true,
        },
      }),
      // Only the ones waiting on us, so the tab badge means "needs action".
      db.return_requests.count({
        where: {
          is_active: true,
          status: {
            in: ["return_requested", "under_review", "shipped_by_customer", "received", "refund_pending"],
          },
        },
      }),
      db.replacement_requests.count({
        where: { is_active: true },
      }),
      db.order.groupBy({
        by: ["order_source"],
        where: { is_active: true },
        _count: { id: true },
      }),
      db.order.count({
        where: {
          ...whereToUse,
          createdAt: { gte: startOfToday },
        },
      }),
      db.order.aggregate({
        where: {
          ...whereToUse,
          payment_status: "paid",
        },
        _sum: {
          totalAmount: true,
        },
      }),
    ]);

    let onlineCount = 0;
    let posCount = 0;
    let bulkOrdersCount = 0;
    for (const cg of channelGrouped) {
      if (cg.order_source === "POS") {
        posCount += cg._count.id;
      } else {
        onlineCount += cg._count.id;
        if (cg.order_source === "BULK_ORDER") {
          bulkOrdersCount += cg._count.id;
        }
      }
    }

    const statusCounts: AdminOrdersCountResponse = {
      pending: 0,
      confirmed: 0,
      processing: 0,
      packed: 0,
      shipped: 0,
      out_for_delivery: 0,
      delivered: 0,
      cancelled: 0,
      returned: 0,
      total: 0,
      return_requests: returnRequestsCount,
      replacement_requests: replacementRequestsCount,
      bulk_orders: bulkOrdersCount,
      todayOrders: todayCount,
      totalRevenue: Number(revenueAgg._sum.totalAmount ?? 0),
      channelCounts: {
        online: onlineCount,
        pos: posCount,
        total: onlineCount + posCount,
      },
    };

    for (const g of grouped) {
      const status = g.order_status as keyof AdminOrdersCountResponse;
      if (
        status &&
        status in statusCounts &&
        status !== "total" &&
        status !== "return_requests" &&
        status !== "replacement_requests" &&
        status !== "bulk_orders" &&
        status !== "todayOrders" &&
        status !== "totalRevenue" &&
        status !== "channelCounts"
      ) {
        statusCounts[status] = g._count.id;
        statusCounts.total += g._count.id;
      }
    }

    return statusCounts;
  },

  async findAdminOrders(
    params: AdminOrdersListInput
  ): Promise<OrderListResponse<OrderListItemResponse>> {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;

    const where = this.buildAdminOrdersWhere(params);

    const sortOrder = params.sortOrder ?? "desc";
    let orderBy: Prisma.OrderOrderByWithRelationInput = { createdAt: sortOrder };

    if (params.sortBy === "orderNumber") {
      orderBy = { orderNumber: sortOrder };
    } else if (params.sortBy === "createdAt") {
      orderBy = { createdAt: sortOrder };
    } else if (params.sortBy === "updatedAt") {
      orderBy = { updatedAt: sortOrder };
    } else if (params.sortBy === "placedAt") {
      orderBy = { placed_at: sortOrder };
    } else if (params.sortBy === "totalAmount") {
      orderBy = { totalAmount: sortOrder };
    } else if (params.sortBy === "orderStatus") {
      orderBy = { order_status: sortOrder };
    } else if (params.sortBy === "paymentStatus") {
      orderBy = { payment_status: sortOrder };
    }

    const [orders, total] = await Promise.all([
      db.order.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: {
            select: {
              id: true,
              uuid: true,
              cust_id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
          items: {
            where: { is_active: true },
            select: { quantity: true },
          },
          payments: {
            where: { is_active: true },
            select: {
              id: true,
              status: true,
              payment_methods: { select: { code: true } },
            },
          },
          shipments: {
            where: { is_active: true },
            orderBy: { id: "desc" },
            take: 1,
            include: {
              delivery_staff: {
                select: {
                  id: true,
                  uuid: true,
                  name: true,
                  email: true,
                  phone: true,
                },
              },
            },
          },
        },
      }),
      db.order.count({ where }),
    ]);

    return {
      data: orders.map(formatOrderListItem),
      meta: {
        page,
        limit: pageSize,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  },

  async findAdminOrderByUuid(uuid: string): Promise<OrderDetailResponse | null> {
    const order = await db.order.findFirst({
      where: {
        uuid,
        is_active: true,
      },
      include: orderDetailInclude,
    });

    return order ? formatOrderDetail(order) : null;
  },

  async cancelOrderTransaction(params: {
    orderId: bigint;
    note?: string;
    reason: string;
    comment?: string | null;
    cancelledBy: "USER" | "ADMIN" | "SYSTEM";
    changedBy: bigint;
    /** Statuses the order may still be in; guards against concurrent transitions. */
    allowedStatuses: string[];
  }): Promise<OrderDetailResponse> {
    return db.$transaction(async (tx) => {
      const now = new Date();

      // Conditional update = atomic claim: a second concurrent cancel (or a
      // ship/deliver that raced us) updates 0 rows and aborts before restocking.
      const claimed = await tx.order.updateMany({
        where: {
          id: params.orderId,
          order_status: { in: params.allowedStatuses as any[] },
        },
        data: {
          order_status: "cancelled",
          cancelled_at: now,
          cancellation_reason: params.reason.slice(0, 100),
          cancellation_comment: params.comment?.trim() ? params.comment.trim().slice(0, 500) : null,
          cancelled_by: params.cancelledBy,
          cancelled_by_user_id: params.changedBy,
          updatedAt: now,
          updated_by: params.changedBy,
        },
      });
      if (claimed.count !== 1) {
        throw ApiError.conflict("This order can no longer be cancelled.");
      }

      const items = await tx.orderItem.findMany({
        where: { orderId: params.orderId, is_active: true, variantUnitPriceId: { not: null } },
        select: { variantUnitPriceId: true, quantity: true },
      });

      const cancelledOrder = await tx.order.findUnique({
        where: { id: params.orderId },
        select: { orderNumber: true },
      });
      for (const item of items) {
        await recordStockMovement(tx, {
          variantUnitPriceId: item.variantUnitPriceId!,
          movementType: "RETURN",
          direction: "in",
          quantity: item.quantity,
          referenceType: "order_cancel",
          referenceId: params.orderId,
          referenceNumber: cancelledOrder?.orderNumber,
          reason: params.note || "Order cancelled",
          actorId: params.changedBy,
        });
      }

      await syncCommissionsWithOrderStatus(tx, params.orderId, "cancelled", { id: params.changedBy, role: "USER" });

      // Money already collected online is owed back: track it as a refund
      // (settled through the gateway by the admin, like return refunds).
      const order = await tx.order.findUniqueOrThrow({
        where: { id: params.orderId },
        select: { payment_status: true, totalAmount: true },
      });
      if (order.payment_status === "paid") {
        const payment = await tx.payment.findFirst({
          where: { orderId: params.orderId, status: "success", gateway: { not: null } },
          orderBy: { id: "asc" },
        });
        const existingRefund = payment
          ? await tx.refunds.findFirst({ where: { order_id: params.orderId, payment_id: payment.id } })
          : null;
        if (payment && !existingRefund) {
          await tx.refunds.create({
            data: {
              payment_id: payment.id,
              order_id: params.orderId,
              amount: payment.amount,
              reason: "Order cancelled",
              status: "initiated",
              created_by: params.changedBy,
              updated_by: params.changedBy,
            },
          });
        }
      }

      await tx.order_status_history.create({
        data: {
          order_id: params.orderId,
          status: "cancelled",
          note: (
            params.note ||
            [params.reason, params.comment?.trim()].filter(Boolean).join(" - ") ||
            "Order cancelled"
          ).slice(0, 255),
          changed_by: params.changedBy,
          is_active: true,
          created_by: params.changedBy,
          updated_by: params.changedBy,
        },
      });

      const updated = await tx.order.findUniqueOrThrow({
        where: { id: params.orderId },
        include: orderDetailInclude,
      });

      return formatOrderDetail(updated);
    });
  },

  async returnOrderTransaction(params: {
    orderId: bigint;
    note?: string;
    changedBy: bigint;
  }): Promise<OrderDetailResponse> {
    return db.$transaction(async (tx) => {
      const now = new Date();

      const orderItems = await tx.orderItem.findMany({
        where: { orderId: params.orderId, is_active: true, variantUnitPriceId: { not: null } },
        select: { id: true, variantUnitPriceId: true, quantity: true },
      });
      // Units already put back on the shelf through an item-level return request
      // must not be restocked a second time.
      const alreadyBack = await tx.return_items.groupBy({
        by: ["order_item_id"],
        where: {
          is_active: true,
          order_item_id: { in: orderItems.map((i) => i.id) },
          return_requests: {
            is_active: true,
            rejected_at: null,
            status: { in: ["received", "refund_pending", "refunded", "closed"] },
          },
        },
        _sum: { quantity: true },
      });
      const backByItem = new Map(alreadyBack.map((r) => [String(r.order_item_id), r._sum.quantity ?? 0]));
      const items = orderItems
        .map((i) => ({
          variantUnitPriceId: i.variantUnitPriceId,
          quantity: i.quantity - (backByItem.get(String(i.id)) ?? 0),
        }))
        .filter((i) => i.quantity > 0);

      const returnedOrder = await tx.order.findUnique({
        where: { id: params.orderId },
        select: { orderNumber: true },
      });
      for (const item of items) {
        await recordStockMovement(tx, {
          variantUnitPriceId: item.variantUnitPriceId!,
          movementType: "RETURN",
          direction: "in",
          quantity: item.quantity,
          referenceType: "order_return",
          referenceId: params.orderId,
          referenceNumber: returnedOrder?.orderNumber,
          reason: params.note || "Order returned",
          actorId: params.changedBy,
        });
      }

      await tx.order.update({
        where: { id: params.orderId },
        data: {
          order_status: "returned",
          updatedAt: now,
          updated_by: params.changedBy,
        },
      });
      await syncCommissionsWithOrderStatus(tx, params.orderId, "returned", { id: params.changedBy, role: "USER" });

      await tx.order_status_history.create({
        data: {
          order_id: params.orderId,
          status: "returned",
          note: params.note || "Order returned",
          changed_by: params.changedBy,
          is_active: true,
          created_by: params.changedBy,
          updated_by: params.changedBy,
        },
      });

      const updated = await tx.order.findUniqueOrThrow({
        where: { id: params.orderId },
        include: orderDetailInclude,
      });

      return formatOrderDetail(updated);
    });
  },

  async updateOrderStatusWithHistory(params: {
    orderId: bigint;
    status: string;
    note?: string;
    changedBy: bigint;
    /** When set, the update only applies if the order is still in this status. */
    expectedStatus?: string;
  }): Promise<OrderDetailResponse> {
    return db.$transaction(async (tx) => {
      const now = new Date();

      // Conditional update = atomic claim: a concurrent transition that got
      // there first updates 0 rows here, before any history/commission write.
      const claimed = await tx.order.updateMany({
        where: {
          id: params.orderId,
          ...(params.expectedStatus
            ? { order_status: params.expectedStatus as any }
            : {}),
        },
        data: {
          order_status: params.status as any,
          ...(params.status === "delivered" ? { delivered_at: now } : {}),
          updatedAt: now,
          updated_by: params.changedBy,
        },
      });
      if (claimed.count !== 1) {
        throw ApiError.conflict(
          "Order status has changed. Please refresh and try again."
        );
      }
      await syncCommissionsWithOrderStatus(tx, params.orderId, params.status, { id: params.changedBy, role: "USER" });

      await tx.order_status_history.create({
        data: {
          order_id: params.orderId,
          status: params.status,
          note: params.note || null,
          changed_by: params.changedBy,
          is_active: true,
          created_by: params.changedBy,
          updated_by: params.changedBy,
        },
      });

      const updated = await tx.order.findUniqueOrThrow({
        where: { id: params.orderId },
        include: orderDetailInclude,
      });

      return formatOrderDetail(updated);
    });
  },

  async updateOrderInvoiceNumber(uuid: string, invoiceNumber: string | null) {
    const existing = await db.order.findFirst({
      where: { uuid },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound("Order not found");
    }

    if (invoiceNumber) {
      const duplicate = await db.order.findFirst({
        where: {
          invoice_number: invoiceNumber,
          id: { not: existing.id },
        },
        select: { orderNumber: true },
      });
      if (duplicate) {
        throw ApiError.conflict(
          `Invoice number "${invoiceNumber}" is already used by order ${duplicate.orderNumber}`
        );
      }
    }

    try {
      return await db.order.update({
        where: { id: existing.id },
        data: { invoice_number: invoiceNumber },
      });
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      if ((error as { code?: string })?.code === "P2002") {
        throw ApiError.conflict(
          `Invoice number "${invoiceNumber}" is already used by another order`
        );
      }
      await db.$executeRawUnsafe(
        "UPDATE orders SET invoice_number = ? WHERE id = ?",
        invoiceNumber,
        existing.id
      );
      return existing as any;
    }
  },

  /**
   * Record the cash collected on a Cash-on-Delivery order: one successful
   * `Payment` row with its charge transaction, the order flipped to `paid`, and
   * a history line naming the admin who took the money.
   *
   * The conditional `updateMany` is the lock: two admins clicking at the same
   * moment both read a pending order, but only one flips it, so one cash
   * payment can never be written twice.
   */
  async recordCashPaymentReceived(params: {
    orderId: bigint;
    amount: number;
    actorId: bigint;
    reference?: string | null;
    note?: string | null;
  }): Promise<{ orderNumber: string; amount: number }> {
    const reference = params.reference?.trim() || null;
    const note = params.note?.trim() || null;

    return db.$transaction(async (tx) => {
      const now = new Date();

      const claim: Prisma.OrderUncheckedUpdateManyInput = {
        payment_status: "paid",
        updatedAt: now,
        updated_by: params.actorId,
      };
      const claimed = await tx.order.updateMany({
        where: {
          id: params.orderId,
          payment_status: { in: ["pending", "failed"] },
        },
        data: claim,
      });
      if (claimed.count !== 1) {
        throw ApiError.conflict(
          "This order's payment has already been recorded."
        );
      }

      // Upsert, not find-then-create: `code` is unique, so two first-ever cash
      // entries racing each other would otherwise collide on P2002.
      const method = await tx.payment_methods.upsert({
        where: { code: COD_PAYMENT_METHOD_CODE },
        update: {},
        create: {
          name: "Cash on Delivery",
          code: COD_PAYMENT_METHOD_CODE,
          is_active: true,
          created_by: params.actorId,
          updated_by: params.actorId,
        },
      });

      const payment = await tx.payment.create({
        data: {
          orderId: params.orderId,
          payment_method_id: method.id,
          amount: params.amount,
          currency: "INR",
          status: "success",
          // No gateway took this money; the reference is the admin's own
          // receipt/remittance number when they have one.
          gateway: null,
          gateway_payment_id: reference,
          is_active: true,
          created_by: params.actorId,
          updated_by: params.actorId,
        },
      });

      await tx.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          transaction_type: "charge",
          amount: params.amount,
          status: "captured",
          gatewayResponse: {
            source: "COD_CASH_COLLECTED",
            collectedBy: params.actorId.toString(),
            reference,
            note,
            recordedAt: now.toISOString(),
          } as Prisma.InputJsonValue,
          created_by: params.actorId,
          updated_by: params.actorId,
        },
      });

      const order = await tx.order.findUniqueOrThrow({
        where: { id: params.orderId },
        select: { orderNumber: true, order_status: true },
      });

      await tx.order_status_history.create({
        data: {
          order_id: params.orderId,
          status: order.order_status,
          note:
            `COD cash received: ${formatPrice(params.amount)}` +
            (reference ? ` · Ref: ${reference}` : "") +
            (note ? ` · ${note}` : ""),
          changed_by: params.actorId,
          is_active: true,
          created_by: params.actorId,
          updated_by: params.actorId,
        },
      });

      return { orderNumber: order.orderNumber, amount: params.amount };
    });
  },
};
