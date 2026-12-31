import { z } from "zod";
import { emailField } from "@/lib/validations/email";

export const subscribeNewsletterSchema = z
  .object({
    email: emailField,
  })
  .strict();

export type SubscribeNewsletterInput = z.infer<typeof subscribeNewsletterSchema>;

export const adminSubscribersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().optional(),
  status: z.enum(["all", "active", "unsubscribed"]).default("all"),
});

export type AdminSubscribersQueryInput = z.infer<typeof adminSubscribersQuerySchema>;

export const updateSubscriberStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export type UpdateSubscriberStatusInput = z.infer<typeof updateSubscriberStatusSchema>;

export const adminCampaignsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

export type AdminCampaignsQueryInput = z.infer<typeof adminCampaignsQuerySchema>;

export const sendNewsletterCampaignSchema = z
  .object({
    type: z.enum(["OFFER", "NEW_ARRIVALS", "CUSTOM"]),
    subject: z
      .string({ message: "Email subject is required" })
      .trim()
      .min(3, "Subject must be at least 3 characters")
      .max(200, "Subject cannot exceed 200 characters"),
    headline: z
      .string({ message: "Headline is required" })
      .trim()
      .min(3, "Headline must be at least 3 characters")
      .max(200, "Headline cannot exceed 200 characters"),
    message: z
      .string({ message: "Message is required" })
      .trim()
      .min(5, "Message must be at least 5 characters")
      .max(2000, "Message cannot exceed 2000 characters"),
    offerId: z.string().trim().uuid("Invalid Offer ID").optional(),
    styleIds: z
      .array(z.string().trim().uuid("Invalid Style ID"))
      .max(6, "Select up to 6 styles per campaign")
      .optional(),
    ctaLabel: z.string().trim().max(80).optional(),
    ctaUrl: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === "OFFER" && !data.offerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["offerId"],
        message: "Please select an offer to promote",
      });
    }
    if (data.type === "NEW_ARRIVALS" && (!data.styleIds || data.styleIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["styleIds"],
        message: "Select at least one style for New Arrivals",
      });
    }
  });

export type SendNewsletterCampaignInput = z.infer<typeof sendNewsletterCampaignSchema>;
