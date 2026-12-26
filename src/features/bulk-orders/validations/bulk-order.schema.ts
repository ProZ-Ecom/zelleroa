import { z } from "zod";
import { NAME_REGEX, NAME_INVALID_MESSAGE } from "@/lib/validations/name";
import { emailField } from "@/lib/validations/email";
import { MOBILE_REGEX } from "@/lib/validations/mobile";

function extractBulkOrderNationalDigits(raw: string): {
  national: string;
  hasInvalidPrefix: boolean;
} {
  const compact = raw.trim().replace(/[\s\-().]/g, "");

  if (compact.startsWith("+")) {
    if (compact.startsWith("+91")) {
      return { national: compact.slice(3), hasInvalidPrefix: false };
    }
    return { national: "", hasInvalidPrefix: true };
  }

  // Strip country/trunk prefixes only when extra digits are present so 10-digit
  // Indian mobile numbers starting with "91" (e.g. 9123456789) remain valid.
  if (compact.length > 10 && compact.startsWith("91")) {
    return { national: compact.slice(2), hasInvalidPrefix: false };
  }
  if (compact.length > 10 && compact.startsWith("0")) {
    return { national: compact.slice(1), hasInvalidPrefix: false };
  }

  return { national: compact, hasInvalidPrefix: false };
}

export function validateBulkOrderPhone(raw: string): string | null {
  const val = (raw || "").trim();
  if (!val) {
    return "Mobile number is required";
  }

  const { national, hasInvalidPrefix } = extractBulkOrderNationalDigits(val);
  if (hasInvalidPrefix) {
    return "Mobile number must start with 6, 7, 8, or 9";
  }

  if (!national) {
    return "Please enter a 10-digit mobile number after +91";
  }
  if (!/^\d+$/.test(national)) {
    return "Phone number must contain numbers only";
  }
  if (!/^[6-9]/.test(national)) {
    return "Mobile number must start with 6, 7, 8, or 9";
  }
  if (national.length < 10) {
    return "Phone number must be 10 digits";
  }
  if (national.length > 10 || !MOBILE_REGEX.test(national)) {
    return "Phone number cannot exceed 10 digits";
  }

  return null;
}

export const bulkOrderPhoneSchema = z
  .string({ message: "Mobile number is required" })
  .trim()
  .superRefine((val, ctx) => {
    const message = validateBulkOrderPhone(val);
    if (message) ctx.addIssue({ code: "custom", message });
  })
  .transform((val) => {
    const { national } = extractBulkOrderNationalDigits(val);
    return `+91${national}`;
  });

export const createBulkOrderSchema = z
  .object({
    name: z
      .string({ message: "Name is required" })
      .trim()
      .min(1, "Name is required")
      .max(150, "Name cannot exceed 150 characters")
      .regex(NAME_REGEX, NAME_INVALID_MESSAGE),
    email: emailField,
    phone: bulkOrderPhoneSchema,
    companyName: z
      .string()
      .trim()
      .max(150, "Company name cannot exceed 150 characters")
      .optional()
      .or(z.literal("")),
    productInterest: z
      .string({
        message: "Please search and select a product, model, or variant",
      })
      .trim()
      .min(1, "Please search and select a product, model, or variant")
      .max(255, "Product interest cannot exceed 255 characters"),
    variantUnitPriceId: z
      .string()
      .trim()
      .max(255)
      .optional()
      .nullable()
      .or(z.literal("")),
    quantity: z
      .number({ message: "Quantity is required" })
      .int("Quantity must be a whole number")
      .min(1, "Quantity must be at least 1"),
    message: z
      .string()
      .trim()
      .max(2000, "Message cannot exceed 2000 characters")
      .optional()
      .or(z.literal("")),
  })
  .strict();

export type CreateBulkOrderInput = z.infer<typeof createBulkOrderSchema>;

export const adminBulkOrderListSchema = z
  .object({
    page: z.number().int().min(1, "page must be at least 1").default(1),
    pageSize: z
      .number()
      .int()
      .min(1, "pageSize must be at least 1")
      .max(100, "pageSize cannot exceed 100")
      .default(20),
    limit: z.number().int().min(1).max(100).optional(),
    search: z.string().trim().optional(),
    status: z.enum(["new", "contacted", "accepted", "closed"]).optional(),
    sortBy: z
      .enum(["name", "email", "quantity", "status", "createdAt", "updatedAt"])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export type AdminBulkOrderListInput = z.infer<typeof adminBulkOrderListSchema>;

export const updateBulkOrderStatusSchema = z
  .object({
    status: z.enum(["new", "contacted", "accepted", "closed"], {
      message: "Status must be 'new', 'contacted', 'accepted', or 'closed'",
    }),
    comment: z
      .string()
      .trim()
      .max(2000, "Comment cannot exceed 2000 characters")
      .optional()
      .or(z.literal("")),
  })
  .strict();

export type UpdateBulkOrderStatusInput = z.infer<typeof updateBulkOrderStatusSchema>;

export const acceptBulkOrderShippingAddressSchema = z.object({
  fullName: z
    .string({ message: "Recipient name is required" })
    .trim()
    .min(1, "Recipient name is required")
    .max(150, "Recipient name cannot exceed 150 characters")
    .regex(NAME_REGEX, NAME_INVALID_MESSAGE),
  phone: bulkOrderPhoneSchema,
  addressLine1: z
    .string({ message: "Address Line 1 is required" })
    .trim()
    .min(3, "Please enter a complete delivery address")
    .max(255, "Address Line 1 cannot exceed 255 characters"),
  addressLine2: z
    .string()
    .trim()
    .max(255, "Address Line 2 cannot exceed 255 characters")
    .optional()
    .or(z.literal("")),
  city: z
    .string({ message: "City is required" })
    .trim()
    .min(1, "City is required")
    .max(100, "City cannot exceed 100 characters"),
  state: z
    .string({ message: "State is required" })
    .trim()
    .min(1, "State is required")
    .max(100, "State cannot exceed 100 characters"),
  pincode: z
    .string({ message: "PIN code is required" })
    .trim()
    .regex(/^\d{6}$/, "Please enter a valid 6-digit PIN code"),
});

export const acceptBulkOrderSchema = z
  .object({
    variantUnitPriceId: z
      .string()
      .trim()
      .max(255)
      .optional()
      .nullable()
      .or(z.literal("")),
    approvedQuantity: z
      .number({ message: "Approved quantity is required" })
      .int("Approved quantity must be a whole number")
      .min(1, "Approved quantity must be at least 1"),
    unitPrice: z
      .number({ message: "Unit price is required" })
      .min(0, "Unit price cannot be negative"),
    discountAmount: z
      .number({ message: "Discount amount must be a number" })
      .min(0, "Discount amount cannot be negative")
      .optional()
      .default(0),
    shippingCharge: z
      .number({ message: "Shipping charge must be a number" })
      .min(0, "Shipping charge cannot be negative")
      .optional()
      .default(0),
    paymentStatus: z.enum(["pending", "paid"]).default("pending"),
    paymentReference: z
      .string()
      .trim()
      .max(150, "Payment reference cannot exceed 150 characters")
      .optional()
      .or(z.literal("")),
    comment: z
      .string()
      .trim()
      .max(2000, "Comment cannot exceed 2000 characters")
      .optional()
      .or(z.literal("")),
    shippingAddress: acceptBulkOrderShippingAddressSchema,
  })
  .strict();

export type AcceptBulkOrderInput = z.infer<typeof acceptBulkOrderSchema>;

export const bulkOrderUuidParamSchema = z.object({
  uuid: z.string().uuid("Invalid Bulk Order Enquiry UUID format"),
});

export type BulkOrderUuidParamInput = z.infer<typeof bulkOrderUuidParamSchema>;
