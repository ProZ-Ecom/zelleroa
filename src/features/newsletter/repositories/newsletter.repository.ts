import crypto from "node:crypto";
import { Prisma } from "@/generated/prisma";
import { db } from "@/lib/db/prisma";
import type { NewsletterSubscriberStatusFilter } from "../types";

function isMissingTableError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2021"
  );
}

export const newsletterRepository = {
  /** Re-subscribing an email that previously unsubscribed reactivates the same row. */
  async upsertByEmail(email: string) {
    const now = new Date();
    return db.newsletter_subscribers.upsert({
      where: { email },
      create: { email, is_active: true },
      update: { is_active: true, subscribed_at: now, updated_at: now },
    });
  },

  async findSubscribers(params: {
    page: number;
    pageSize: number;
    search?: string;
    status: NewsletterSubscriberStatusFilter;
  }) {
    const { page, pageSize, search, status } = params;
    const where: Prisma.newsletter_subscribersWhereInput = {
      ...(search ? { email: { contains: search } } : {}),
      ...(status === "active"
        ? { is_active: true }
        : status === "unsubscribed"
          ? { is_active: false }
          : {}),
    };

    const [items, total, allCount, activeCount] = await Promise.all([
      db.newsletter_subscribers.findMany({
        where,
        orderBy: { subscribed_at: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.newsletter_subscribers.count({ where }),
      db.newsletter_subscribers.count(),
      db.newsletter_subscribers.count({ where: { is_active: true } }),
    ]);

    return {
      items,
      total,
      stats: {
        total: allCount,
        active: activeCount,
        unsubscribed: Math.max(0, allCount - activeCount),
      },
    };
  },

  async findSubscriberById(id: bigint) {
    return db.newsletter_subscribers.findUnique({ where: { id } });
  },

  async updateSubscriberStatus(id: bigint, isActive: boolean, adminId?: bigint | null) {
    const now = new Date();
    return db.newsletter_subscribers.update({
      where: { id },
      data: {
        is_active: isActive,
        ...(isActive ? { subscribed_at: now } : {}),
        updated_at: now,
        ...(adminId ? { updated_by: adminId } : {}),
      },
    });
  },

  async findActiveSubscriberEmails(): Promise<string[]> {
    const rows = await db.newsletter_subscribers.findMany({
      where: { is_active: true },
      select: { email: true },
      orderBy: { subscribed_at: "desc" },
    });
    return rows.map((r) => r.email);
  },

  async createCampaign(data: {
    type: string;
    subject: string;
    headline: string;
    message: string;
    ctaLabel?: string | null;
    ctaUrl?: string | null;
    referencePayload?: Prisma.InputJsonValue | null;
    recipientCount: number;
    sentCount: number;
    failedCount: number;
    status: "SENT" | "PARTIAL" | "FAILED";
    sentBy?: bigint | null;
  }): Promise<{ id: string } | null> {
    try {
      const created = await db.newsletter_campaigns.create({
        data: {
          uuid: crypto.randomUUID(),
          type: data.type,
          subject: data.subject,
          headline: data.headline,
          message: data.message,
          cta_label: data.ctaLabel ?? null,
          cta_url: data.ctaUrl ?? null,
          reference_payload: data.referencePayload ?? Prisma.JsonNull,
          recipient_count: data.recipientCount,
          sent_count: data.sentCount,
          failed_count: data.failedCount,
          status: data.status,
          sent_by: data.sentBy ?? null,
        },
        select: { uuid: true },
      });
      return { id: created.uuid };
    } catch (error) {
      if (isMissingTableError(error)) {
        return null;
      }
      throw error;
    }
  },

  async findCampaigns(params: { page: number; pageSize: number }) {
    const { page, pageSize } = params;
    try {
      const [items, total] = await Promise.all([
        db.newsletter_campaigns.findMany({
          orderBy: { sent_at: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        db.newsletter_campaigns.count(),
      ]);
      return { items, total, migrationPending: false };
    } catch (error) {
      if (isMissingTableError(error)) {
        return { items: [], total: 0, migrationPending: true };
      }
      throw error;
    }
  },
};
