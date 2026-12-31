import { apiClient } from "@/lib/api/api-client";
import type { PaginationMeta } from "@/lib/api/api-response";
import type {
  SendNewsletterCampaignInput,
  SubscribeNewsletterInput,
} from "../validations/newsletter.schema";
import type {
  AdminNewsletterCampaignItem,
  AdminNewsletterSubscriberItem,
  AdminNewsletterSubscriberStats,
  NewsletterSubscriberStatusFilter,
  SendNewsletterCampaignResult,
} from "../types";

export interface SubscribeNewsletterResponse {
  email: string;
  emailSent: boolean;
}

/**
 * Subscribe an email to the newsletter
 * Postman: POST /api/newsletter/subscribe
 */
export async function subscribeToNewsletter(
  data: SubscribeNewsletterInput
): Promise<SubscribeNewsletterResponse> {
  const response = await apiClient.post<SubscribeNewsletterResponse>(
    "/api/newsletter/subscribe",
    data
  );
  return response.data!;
}

export async function getAdminSubscribers(params: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: NewsletterSubscriberStatusFilter;
}): Promise<{
  data: { items: AdminNewsletterSubscriberItem[]; stats: AdminNewsletterSubscriberStats };
  meta?: PaginationMeta;
}> {
  const response = await apiClient.get<{
    items: AdminNewsletterSubscriberItem[];
    stats: AdminNewsletterSubscriberStats;
  }>("/api/admin/newsletter/subscribers", { params });

  return {
    data: response.data ?? {
      items: [],
      stats: { total: 0, active: 0, unsubscribed: 0 },
    },
    meta: response.meta,
  };
}

export async function updateAdminSubscriberStatus(
  id: string,
  isActive: boolean
): Promise<AdminNewsletterSubscriberItem> {
  const response = await apiClient.patch<AdminNewsletterSubscriberItem>(
    `/api/admin/newsletter/subscribers/${encodeURIComponent(id)}`,
    { isActive }
  );
  return response.data!;
}

export async function getAdminNewsletterCampaigns(params?: {
  page?: number;
  pageSize?: number;
}): Promise<{
  data: { items: AdminNewsletterCampaignItem[]; migrationPending: boolean };
  meta?: PaginationMeta;
}> {
  const response = await apiClient.get<{
    items: AdminNewsletterCampaignItem[];
    migrationPending: boolean;
  }>("/api/admin/newsletter/campaigns", { params });

  return {
    data: response.data ?? { items: [], migrationPending: false },
    meta: response.meta,
  };
}

export async function sendAdminNewsletterCampaign(
  payload: SendNewsletterCampaignInput
): Promise<SendNewsletterCampaignResult> {
  const response = await apiClient.post<SendNewsletterCampaignResult>(
    "/api/admin/newsletter/campaigns",
    payload
  );
  return response.data!;
}
