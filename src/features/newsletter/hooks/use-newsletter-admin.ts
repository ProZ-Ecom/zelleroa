"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getAdminNewsletterCampaigns,
  getAdminSubscribers,
  sendAdminNewsletterCampaign,
  updateAdminSubscriberStatus,
} from "../api/newsletter.api";
import type { NewsletterSubscriberStatusFilter } from "../types";
import type { SendNewsletterCampaignInput } from "../validations/newsletter.schema";

export const newsletterKeys = {
  all: ["admin", "newsletter"] as const,
  subscribers: (params: Record<string, unknown>) =>
    [...newsletterKeys.all, "subscribers", params] as const,
  campaigns: (params: Record<string, unknown>) =>
    [...newsletterKeys.all, "campaigns", params] as const,
};

export function useAdminSubscribers(params: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: NewsletterSubscriberStatusFilter;
}) {
  return useQuery({
    queryKey: newsletterKeys.subscribers(params),
    queryFn: () => getAdminSubscribers(params),
    placeholderData: keepPreviousData,
  });
}

export function useToggleSubscriberStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateAdminSubscriberStatus(id, isActive),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: newsletterKeys.all });
    },
  });
}

export function useAdminNewsletterCampaigns(params: {
  page?: number;
  pageSize?: number;
}) {
  return useQuery({
    queryKey: newsletterKeys.campaigns(params),
    queryFn: () => getAdminNewsletterCampaigns(params),
    placeholderData: keepPreviousData,
  });
}

export function useSendNewsletterCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SendNewsletterCampaignInput) =>
      sendAdminNewsletterCampaign(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: newsletterKeys.all });
    },
  });
}
