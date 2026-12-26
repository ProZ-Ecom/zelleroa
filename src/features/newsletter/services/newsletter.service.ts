import { db } from "@/lib/db/prisma";
import { ApiError } from "@/lib/api/api-error";
import { emailService } from "@/lib/email/email.service";
import type {
  CampaignOfferHighlight,
  CampaignStyleHighlight,
} from "@/lib/email/templates/newsletter-email.template";
import { newsletterRepository } from "../repositories/newsletter.repository";
import type {
  AdminCampaignsQueryInput,
  AdminSubscribersQueryInput,
  SendNewsletterCampaignInput,
  SubscribeNewsletterInput,
} from "../validations/newsletter.schema";
import type {
  AdminNewsletterCampaignItem,
  AdminNewsletterSubscriberItem,
  AdminNewsletterSubscriberStats,
  NewsletterCampaignType,
  SendNewsletterCampaignResult,
} from "../types";

const BATCH_SIZE = 5;
const BATCH_DELAY_MS = 150;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatOfferDiscountLabel(offer: {
  type: string;
  value: unknown;
  buy_quantity: number | null;
  get_quantity: number | null;
}): string {
  const numVal = Number(offer.value ?? 0);
  if (offer.type === "percentage") {
    return `${numVal}% OFF`;
  }
  if (offer.type === "flat") {
    return `₹${numVal.toLocaleString("en-IN")} OFF`;
  }
  if (offer.type === "special_price") {
    return `Special Price ₹${numVal.toLocaleString("en-IN")}`;
  }
  if (offer.type === "bxgy") {
    return `Buy ${offer.buy_quantity ?? 1} Get ${offer.get_quantity ?? 1}`;
  }
  return "Special Offer";
}

function formatDateLabel(date: Date | null): string | null {
  if (!date) return null;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

async function resolveAdminUserId(adminEmail?: string | null): Promise<bigint | null> {
  if (!adminEmail) return null;
  const user = await db.user.findUnique({
    where: { email: adminEmail },
    select: { id: true },
  });
  return user?.id ?? null;
}

export const newsletterService = {
  async subscribe(
    input: SubscribeNewsletterInput
  ): Promise<{ email: string; emailSent: boolean }> {
    const subscriber = await newsletterRepository.upsertByEmail(input.email);

    let emailSent = false;
    try {
      emailSent = await emailService.sendNewsletterSubscriptionEmail(
        subscriber.email
      );
    } catch (error) {
      console.error(
        "[NEWSLETTER SERVICE] Failed to send subscription confirmation email:",
        error
      );
    }

    return { email: subscriber.email, emailSent };
  },

  async listAdminSubscribers(query: AdminSubscribersQueryInput): Promise<{
    data: AdminNewsletterSubscriberItem[];
    stats: AdminNewsletterSubscriberStats;
    meta: { page: number; limit: number; pageSize: number; total: number; totalPages: number };
  }> {
    const { items, total, stats } = await newsletterRepository.findSubscribers({
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
      status: query.status,
    });

    return {
      data: items.map((s) => ({
        id: s.id.toString(),
        email: s.email,
        isActive: s.is_active,
        subscribedAt: s.subscribed_at.toISOString(),
        updatedAt: s.updated_at.toISOString(),
      })),
      stats,
      meta: {
        page: query.page,
        limit: query.pageSize,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  },

  async updateAdminSubscriberStatus(
    subscriberId: string,
    isActive: boolean,
    adminEmail?: string | null
  ): Promise<AdminNewsletterSubscriberItem> {
    let parsedId: bigint;
    try {
      parsedId = BigInt(subscriberId);
    } catch {
      throw ApiError.badRequest("Invalid subscriber ID");
    }

    const existing = await newsletterRepository.findSubscriberById(parsedId);
    if (!existing) {
      throw ApiError.notFound("Subscriber not found");
    }

    const adminId = await resolveAdminUserId(adminEmail);
    const updated = await newsletterRepository.updateSubscriberStatus(
      parsedId,
      isActive,
      adminId
    );

    return {
      id: updated.id.toString(),
      email: updated.email,
      isActive: updated.is_active,
      subscribedAt: updated.subscribed_at.toISOString(),
      updatedAt: updated.updated_at.toISOString(),
    };
  },

  async listAdminCampaigns(query: AdminCampaignsQueryInput): Promise<{
    data: AdminNewsletterCampaignItem[];
    migrationPending: boolean;
    meta: { page: number; limit: number; pageSize: number; total: number; totalPages: number };
  }> {
    const { items, total, migrationPending } =
      await newsletterRepository.findCampaigns({
        page: query.page,
        pageSize: query.pageSize,
      });

    return {
      data: items.map((c) => ({
        id: c.uuid,
        type: c.type as NewsletterCampaignType,
        subject: c.subject,
        headline: c.headline,
        message: c.message,
        ctaLabel: c.cta_label,
        ctaUrl: c.cta_url,
        recipientCount: c.recipient_count,
        sentCount: c.sent_count,
        failedCount: c.failed_count,
        status: c.status as "SENT" | "PARTIAL" | "FAILED",
        sentAt: c.sent_at.toISOString(),
      })),
      migrationPending,
      meta: {
        page: query.page,
        limit: query.pageSize,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  },

  async sendAdminCampaign(
    input: SendNewsletterCampaignInput,
    adminEmail?: string | null
  ): Promise<SendNewsletterCampaignResult> {
    const activeEmails = await newsletterRepository.findActiveSubscriberEmails();
    if (activeEmails.length === 0) {
      throw ApiError.badRequest("There are no active subscribers to notify");
    }

    let offerHighlight: CampaignOfferHighlight | null = null;
    let styleHighlights: CampaignStyleHighlight[] = [];

    if (input.type === "OFFER" && input.offerId) {
      const offer = await db.offer.findFirst({
        where: { uuid: input.offerId, deleted_at: null },
      });
      if (!offer) {
        throw ApiError.notFound("Selected offer not found");
      }

      const startLabel = formatDateLabel(offer.startsAt);
      const endLabel = formatDateLabel(offer.ends_at);
      const validityLabel =
        startLabel && endLabel
          ? `Valid ${startLabel} – ${endLabel}`
          : endLabel
            ? `Valid until ${endLabel}`
            : startLabel
              ? `Starts ${startLabel}`
              : null;

      offerHighlight = {
        name: offer.name,
        discountLabel: formatOfferDiscountLabel(offer),
        code: offer.code,
        validityLabel,
      };
    }

    if (input.type === "NEW_ARRIVALS" && input.styleIds && input.styleIds.length > 0) {
      const styles = await db.style.findMany({
        where: {
          uuid: { in: input.styleIds },
          deleted_at: null,
        },
        include: {
          images: {
            orderBy: [{ is_primary: "desc" }, { sort_order: "asc" }],
            take: 1,
          },
        },
      });

      if (styles.length === 0) {
        throw ApiError.notFound("Selected styles were not found");
      }

      const byUuid = new Map(styles.map((s) => [s.uuid, s]));
      styleHighlights = input.styleIds
        .map((id) => byUuid.get(id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .map((s) => ({
          name: s.name,
          slug: s.slug,
          price: Number(s.base_price ?? 0),
          imageUrl: s.images[0]?.image_url ?? null,
        }));
    }

    let sentCount = 0;
    let failedCount = 0;

    for (let i = 0; i < activeEmails.length; i += BATCH_SIZE) {
      const batch = activeEmails.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(
        batch.map((email) =>
          emailService
            .sendNewsletterCampaignEmail(email, {
              type: input.type,
              subject: input.subject,
              headline: input.headline,
              message: input.message,
              ctaLabel: input.ctaLabel,
              ctaUrl: input.ctaUrl,
              offer: offerHighlight,
              styles: styleHighlights,
            })
            .catch(() => false)
        )
      );

      for (const ok of results) {
        if (ok) sentCount += 1;
        else failedCount += 1;
      }

      if (i + BATCH_SIZE < activeEmails.length) {
        await sleep(BATCH_DELAY_MS);
      }
    }

    const status: "SENT" | "PARTIAL" | "FAILED" =
      sentCount === 0 ? "FAILED" : failedCount > 0 ? "PARTIAL" : "SENT";

    const adminId = await resolveAdminUserId(adminEmail);
    const saved = await newsletterRepository.createCampaign({
      type: input.type,
      subject: input.subject,
      headline: input.headline,
      message: input.message,
      ctaLabel: input.ctaLabel ?? null,
      ctaUrl: input.ctaUrl ?? null,
      referencePayload: offerHighlight
        ? ({ offer: offerHighlight } as never)
        : styleHighlights.length > 0
          ? ({ styles: styleHighlights } as never)
          : null,
      recipientCount: activeEmails.length,
      sentCount,
      failedCount,
      status,
      sentBy: adminId,
    });

    return {
      campaignId: saved?.id ?? null,
      recipientCount: activeEmails.length,
      sentCount,
      failedCount,
      status,
      historySaved: Boolean(saved),
    };
  },
};
