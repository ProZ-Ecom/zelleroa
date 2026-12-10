import { emailService } from "@/lib/email/email.service";
import { newsletterRepository } from "../repositories/newsletter.repository";
import type { SubscribeNewsletterInput } from "../validations/newsletter.schema";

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
};
