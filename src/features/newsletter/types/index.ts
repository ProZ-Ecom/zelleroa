export type NewsletterSubscriberStatusFilter = "all" | "active" | "unsubscribed";

export type NewsletterCampaignType = "OFFER" | "NEW_ARRIVALS" | "CUSTOM";

export interface AdminNewsletterSubscriberItem {
  id: string;
  email: string;
  isActive: boolean;
  subscribedAt: string;
  updatedAt: string;
}

export interface AdminNewsletterSubscriberStats {
  total: number;
  active: number;
  unsubscribed: number;
}

export interface AdminNewsletterCampaignItem {
  id: string;
  type: NewsletterCampaignType;
  subject: string;
  headline: string;
  message: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  status: "SENT" | "PARTIAL" | "FAILED";
  sentAt: string;
}

export interface SendNewsletterCampaignResult {
  campaignId: string | null;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  status: "SENT" | "PARTIAL" | "FAILED";
  historySaved: boolean;
}
