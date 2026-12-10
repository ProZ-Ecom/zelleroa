/**
 * Newsletter subscription confirmation email template for Zellora.
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveStoreUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return null;
  return raw.startsWith("http://") || raw.startsWith("https://")
    ? raw.replace(/\/+$/, "")
    : null;
}

export function getNewsletterSubscriptionEmailTemplate(params: {
  email: string;
}): {
  subject: string;
  html: string;
  text: string;
} {
  const safeEmail = escapeHtml(params.email.trim());
  const storeUrl = resolveStoreUrl();
  const year = new Date().getFullYear();

  const subject = "Welcome to Zellora — You're Subscribed!";

  const exploreButtonHtml = storeUrl
    ? `
      <div style="margin: 24px 0 8px 0;">
        <a
          href="${escapeHtml(storeUrl)}/products"
          style="display: inline-block; padding: 12px 24px; background-color: #5C1512; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; border-radius: 8px;"
        >
          Explore Collections
        </a>
      </div>
    `
    : "";

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f9f6f0; font-family: Arial, Helvetica, sans-serif; color: #1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 580px; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #ebe0d0;">
          <tr>
            <td style="padding: 24px 28px; background-color: #5C1512; color: #ffffff; text-align: center;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;">Zellora</h1>
              <p style="margin: 6px 0 0 0; font-size: 12px; color: #f6e7cb; letter-spacing: 0.04em;">Fashion &amp; Lifestyle</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px;">
              <h2 style="margin: 0 0 12px 0; font-size: 20px; color: #18181b;">Thanks for subscribing!</h2>
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #3f3f46;">
                Your email (<strong style="color: #18181b;">${safeEmail}</strong>) is now on the Zellora list.
              </p>
              <div style="margin: 18px 0; padding: 16px; background-color: #fcf7ee; border-radius: 8px; border: 1px solid #ebe0d0;">
                <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #3f3f46;">
                  You&apos;ll be the first to know about new arrivals, curated collections, seasonal drops, and exclusive member offers.
                </p>
              </div>
              ${exploreButtonHtml}
              <p style="margin: 22px 0 0 0; font-size: 13px; line-height: 1.6; color: #6b7280;">
                Have any general questions? Write to us anytime at
                <a href="mailto:support@zellora.in" style="color: #5C1512; font-weight: 600; text-decoration: none;">support@zellora.in</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 16px 28px; border-top: 1px solid #f0e6d6; text-align: center; font-size: 12px; color: #9ca3af;">
              &copy; ${year} Zellora. All rights reserved.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  const text = [
    "Welcome to Zellora!",
    "",
    `Your email (${params.email.trim()}) has been subscribed to the Zellora newsletter.`,
    "",
    "You'll get to know about new arrivals, curated collections, seasonal drops, and exclusive member offers.",
    storeUrl ? `\nExplore collections: ${storeUrl}/products` : "",
    "",
    "For general enquiries, reach us at support@zellora.in.",
    "",
    `© ${year} Zellora. All rights reserved.`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}
