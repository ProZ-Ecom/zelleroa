import { apiClient } from "@/lib/api/api-client";
import type { SubscribeNewsletterInput } from "../validations/newsletter.schema";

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
