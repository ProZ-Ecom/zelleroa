import { z } from "zod";
import { NAME_REGEX, NAME_INVALID_MESSAGE } from "@/lib/validations/name";
import { emailField } from "@/lib/validations/email";
import { indiaPhoneSchema, pincodeSchema } from "@/features/customers/validations/customer-address.schema";

export const ORDER_STATUS_ENUM = [
  "pending",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "returned",
] as const;

export const PAYMENT_STATUS_ENUM = [
  "pending",
  "paid",
  "failed",
  "refunded",
  "partial_refund",
] as const;

export const codBankDetailsSchema = z.object({
  accountHolder: z
    .string()
    .trim()
    .min(2, "Account holder name must be at least 2 characters")
    .max(150, "Account holder name cannot exceed 150 characters"),
  bankName: z
    .string()
    .trim()
    .min(2, "Bank name must be at least 2 characters")
    .max(150, "Bank name cannot exceed 150 characters"),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{9,18}$/, "Bank account number must be between 9 and 18 digits"),
  ifsc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Invalid IFSC code (e.g. SBIN0001234)"),
});

export type CodBankDetailsInput = z.infer<typeof codBankDetailsSchema>;

export const customerCreateOrderSchema = z
  .object({
    shippingAddressId: z.string().uuid("Invalid shippingAddressId UUID format"),
    billingAddressId: z.string().uuid("Invalid billingAddressId UUID format").optional(),
    notes: z.string().max(500, "Notes cannot exceed 500 characters").optional(),
    paymentMethod: z.enum(["CARD", "COD", "UPI"]).default("CARD").optional(),
    paymentDetails: z.record(z.string(), z.any()).optional(),
    bankDetails: codBankDetailsSchema.optional(),
    couponCode: z.string().trim().max(50).optional(),
    deliveryMethod: z.enum(["standard", "express"]).default("standard").optional(),
  })
  .strict();

export type CustomerCreateOrderInput = z.infer<typeof customerCreateOrderSchema>;

export const guestCreateOrderSchema = z
  .object({
    email: emailField,
    fullName: z
      .string()
      .trim()
      .min(1, "Full name is required")
      .max(150, "Full name cannot exceed 150 characters")
      .regex(NAME_REGEX, NAME_INVALID_MESSAGE),
    phone: indiaPhoneSchema,
    addressLine1: z
      .string()
      .trim()
      .min(1, "Address line 1 is required")
      .max(255, "Address line 1 cannot exceed 255 characters"),
    addressLine2: z.string().trim().max(255).optional(),
    landmark: z.string().trim().max(150).optional(),
    city: z.string().trim().min(1, "City is required").max(100),
    state: z.string().trim().min(1, "State is required").max(100),
    pincode: pincodeSchema,
    notes: z.string().max(500, "Notes cannot exceed 500 characters").optional(),
    paymentMethod: z.enum(["COD"]).default("COD").optional(),
    paymentDetails: z.record(z.string(), z.any()).optional(),
    bankDetails: codBankDetailsSchema.optional(),
    couponCode: z.string().trim().max(50).optional(),
    deliveryMethod: z.enum(["standard", "express"]).default("standard").optional(),
  })
  .strict();

export type GuestCreateOrderInput = z.infer<typeof guestCreateOrderSchema>;

export const customerOrdersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1, "page must be at least 1").default(1),
    pageSize: z.coerce
      .number()
      .int()
      .min(1, "pageSize must be at least 1")
      .max(100, "pageSize cannot exceed 100")
      .default(20),
    limit: z.coerce
      .number()
      .int()
      .min(1, "limit must be at least 1")
      .max(100, "limit cannot exceed 100")
      .optional(),
    search: z.string().trim().optional(),
    status: z.union([z.string(), z.array(z.string())]).optional(),
    statuses: z.array(z.string()).optional(),
    paymentStatus: z.union([z.string(), z.array(z.string())]).optional(),
    paymentStatuses: z.array(z.string()).optional(),
    filters: z.record(z.string(), z.any()).optional(),
    sortBy: z.string().default("createdAt"),
    sortOrder: z.string().default("desc"),
  })
  .passthrough();

export type CustomerOrdersQueryInput = z.infer<typeof customerOrdersQuerySchema>;

export const customerOrdersListSchema = z
  .object({
    page: z.coerce.number().int().min(1, "page must be at least 1").default(1).optional(),
    pageSize: z.coerce
      .number()
      .int()
      .min(1, "pageSize must be at least 1")
      .max(100, "pageSize cannot exceed 100")
      .default(20)
      .optional(),
    limit: z.coerce
      .number()
      .int()
      .min(1, "limit must be at least 1")
      .max(100, "limit cannot exceed 100")
      .optional(),
    search: z.string().trim().optional(),
    status: z.union([z.string(), z.array(z.string())]).optional(),
    statuses: z.array(z.string()).optional(),
    paymentStatus: z.union([z.string(), z.array(z.string())]).optional(),
    paymentStatuses: z.array(z.string()).optional(),
    filters: z.record(z.string(), z.any()).optional(),
    sortBy: z.string().default("createdAt").optional(),
    sortOrder: z.string().default("desc").optional(),
    shippingAddressId: z.string().optional(),
    billingAddressId: z.string().optional(),
    notes: z.string().optional(),
  })
  .passthrough();

export type CustomerOrdersListInput = z.infer<typeof customerOrdersListSchema>;


export const ORDER_SOURCE_ENUM = [
  "CUSTOMER_DIRECT",
  "AGENT_PLACED_FOR_CUSTOMER",
  "AGENT_OWN",
  "POS",
  "BULK_ORDER",
] as const;

export const adminOrdersListSchema = z
  .object({
    page: z.number().int().min(1, "page must be at least 1").default(1),
    pageSize: z
      .number()
      .int()
      .min(1, "pageSize must be at least 1")
      .max(100, "pageSize cannot exceed 100")
      .default(20),
    search: z.string().trim().optional(),
    customerId: z.string().uuid("Invalid customerId UUID format").optional(),
    status: z.enum(ORDER_STATUS_ENUM).optional(),
    paymentStatus: z.enum(PAYMENT_STATUS_ENUM).optional(),
    channel: z.enum(["all", "online", "pos"]).default("online").optional(),
    orderSource: z.enum(ORDER_SOURCE_ENUM).optional(),
    sortBy: z
      .enum([
        "orderNumber",
        "createdAt",
        "updatedAt",
        "placedAt",
        "totalAmount",
        "orderStatus",
        "paymentStatus",
      ])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export type AdminOrdersListInput = z.infer<typeof adminOrdersListSchema>;

/** Customer cancellation: a reason is mandatory, the comment is optional. */
export const cancelOrderSchema = z
  .object({
    reason: z
      .string({ error: "Cancellation reason is required" })
      .trim()
      .min(1, "Cancellation reason is required")
      .max(100, "Reason cannot exceed 100 characters"),
    comment: z
      .string()
      .trim()
      .max(500, "Comment cannot exceed 500 characters")
      .optional(),
  })
  .strict();

export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type CancelOrderSchemaInput = CancelOrderInput;

/** Admin cancellation keeps the reason optional (defaults to a generic one). */
export const adminCancelOrderSchema = z
  .object({
    reason: z.string().trim().max(100).optional(),
    comment: z.string().trim().max(500).optional(),
    note: z.string().max(255, "Note cannot exceed 255 characters").optional(),
  })
  .strict();

export type AdminCancelOrderInput = z.infer<typeof adminCancelOrderSchema>;

export const updateOrderStatusSchema = z
  .object({
    status: z.enum(ORDER_STATUS_ENUM),
    note: z.string().max(255, "Note cannot exceed 255 characters").optional(),
  })
  .strict();

export type UpdateOrderStatusSchemaInput = z.infer<typeof updateOrderStatusSchema>;

export const returnOrderSchema = z
  .object({
    note: z.string().max(255, "Note cannot exceed 255 characters").optional(),
  })
  .strict();

export type ReturnOrderInput = z.infer<typeof returnOrderSchema>;

export const orderStatusTransitionSchema = z
  .object({
    note: z
      .string()
      .trim()
      .min(1, "Note cannot be empty")
      .max(255, "Note cannot exceed 255 characters")
      .optional(),
  })
  .strict();

export type OrderStatusTransitionInput = z.infer<
  typeof orderStatusTransitionSchema
>;

export const getOrdersQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1).optional(),
    limit: z.coerce.number().int().positive().max(100).default(10).optional(),
    search: z.string().max(255).optional(),
    status: z.string().optional(),
  })
  .passthrough();

export type GetOrdersQueryInput = z.infer<typeof getOrdersQuerySchema>;

export const placeOrderSchema = z
  .object({
    addressId: z.union([z.number(), z.string()]).optional(),
    shippingAddressId: z.string().optional(),
    deliveryMethod: z.string().optional().default("STANDARD"),
    couponCode: z.string().trim().max(50).optional(),
    paymentMethod: z.string().optional(),
    notes: z.string().max(500).optional(),
    paymentDetails: z.record(z.string(), z.any()).optional(),
  })
  .passthrough();

export type PlaceOrderSchemaInput = z.infer<typeof placeOrderSchema>;

export const checkoutSummarySchema = z
  .object({
    deliveryMethod: z.string().optional().default("STANDARD"),
    couponCode: z.string().trim().max(50).optional(),
    shippingAddressId: z.string().optional(),
  })
  .passthrough();

export type CheckoutSummarySchemaInput = z.infer<typeof checkoutSummarySchema>;

/**
 * Admin records the cash collected on a Cash-on-Delivery order.
 * Amount is optional: left out, the whole order total is treated as collected.
 */
export const markOrderPaidSchema = z
  .object({
    amount: z.coerce
      .number()
      .positive("Collected amount must be greater than zero")
      .optional(),
    reference: z
      .string()
      .trim()
      .max(100, "Reference cannot exceed 100 characters")
      .optional(),
    note: z
      .string()
      .trim()
      .max(255, "Note cannot exceed 255 characters")
      .optional(),
  })
  .strict();

export type MarkOrderPaidInput = z.infer<typeof markOrderPaidSchema>;
