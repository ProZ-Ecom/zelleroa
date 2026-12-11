/**
 * Newsletter subscription & campaign email templates for Zellora.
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

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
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
          style="display: inline-block; padding: 12px 24px; background-color: #1C1917; color: #D4AF37; border: 1px solid rgba(212, 175, 55, 0.4); text-decoration: none; font-size: 14px; font-weight: 700; border-radius: 8px;"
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
            <td style="padding: 24px 28px; background-color: #1C1917; color: #D4AF37; text-align: center;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #D4AF37;">Zellora</h1>
              <p style="margin: 6px 0 0 0; font-size: 12px; color: #e5c96b; letter-spacing: 0.04em;">Fashion &amp; Lifestyle</p>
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
                <a href="mailto:support@zellora.in" style="color: #1C1917; font-weight: 600; text-decoration: none;">support@zellora.in</a>.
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

export interface CampaignOfferHighlight {
  name: string;
  discountLabel: string;
  code?: string | null;
  validityLabel?: string | null;
}

export interface CampaignStyleHighlight {
  name: string;
  slug: string;
  price: number;
  imageUrl?: string | null;
}

export interface NewsletterCampaignTemplateInput {
  type: "OFFER" | "NEW_ARRIVALS" | "CUSTOM";
  subject: string;
  headline: string;
  message: string;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  offer?: CampaignOfferHighlight | null;
  styles?: CampaignStyleHighlight[];
}

export function getNewsletterCampaignEmailTemplate(
  params: NewsletterCampaignTemplateInput
): {
  subject: string;
  html: string;
  text: string;
} {
  const storeUrl = resolveStoreUrl();
  const year = new Date().getFullYear();

  const badgeText =
    params.type === "OFFER"
      ? "Exclusive Offer"
      : params.type === "NEW_ARRIVALS"
        ? "New Arrivals"
        : "Zellora Update";

  const resolvedCtaUrl =
    params.ctaUrl?.trim() ||
    (storeUrl
      ? params.type === "OFFER"
        ? `${storeUrl}/products`
        : `${storeUrl}/products`
      : null);

  const ctaLabel =
    params.ctaLabel?.trim() ||
    (params.type === "OFFER" ? "Shop Offer Now" : "Explore New Arrivals");

  const safeParagraphs = params.message
    .trim()
    .split(/\n+/)
    .map(
      (line) =>
        `<p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.65; color: #3f3f46;">${escapeHtml(line)}</p>`
    )
    .join("");

  const offerHtml = params.offer
    ? `
      <div style="margin: 20px 0; padding: 18px 20px; background-color: #fcf7ee; border-radius: 10px; border: 1px solid #e5d5bc;">
        <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #9a5b13;">
          Limited-Time Offer
        </p>
        <p style="margin: 0 0 6px 0; font-size: 18px; font-weight: 700; color: #1C1917;">
          ${escapeHtml(params.offer.name)} — ${escapeHtml(params.offer.discountLabel)}
        </p>
        ${
          params.offer.code
            ? `<p style="margin: 8px 0 4px 0; font-size: 13px; color: #3f3f46;">Use code: <span style="display: inline-block; padding: 3px 10px; background-color: #ffffff; border: 1px dashed #1C1917; border-radius: 6px; font-family: monospace; font-weight: 700; color: #1C1917;">${escapeHtml(params.offer.code)}</span></p>`
            : ""
        }
        ${
          params.offer.validityLabel
            ? `<p style="margin: 6px 0 0 0; font-size: 12px; color: #6b7280;">${escapeHtml(params.offer.validityLabel)}</p>`
            : ""
        }
      </div>
    `
    : "";

  const stylesHtml =
    params.styles && params.styles.length > 0
      ? `
      <div style="margin: 20px 0;">
        <p style="margin: 0 0 10px 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #1C1917;">
          Featured Styles
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          ${params.styles
            .map((style) => {
              const itemUrl = storeUrl ? `${storeUrl}/products/${encodeURIComponent(style.slug)}` : null;
              const imgHtml = style.imageUrl
                ? `<img src="${escapeHtml(style.imageUrl)}" alt="${escapeHtml(style.name)}" width="72" height="72" style="width: 72px; height: 72px; object-fit: cover; border-radius: 8px; border: 1px solid #ebe0d0; display: block;" />`
                : `<div style="width: 72px; height: 72px; background-color: #f9f6f0; border-radius: 8px; border: 1px solid #ebe0d0; text-align: center; line-height: 72px; font-size: 11px; color: #9ca3af;">Zellora</div>`;
              return `
                <tr>
                  <td style="padding: 10px 0; border-bottom: 1px solid #f3eadc;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td width="84" valign="top">${imgHtml}</td>
                        <td valign="middle" style="padding-left: 8px;">
                          <p style="margin: 0 0 4px 0; font-size: 15px; font-weight: 700; color: #18181b;">${escapeHtml(style.name)}</p>
                          <p style="margin: 0 0 6px 0; font-size: 14px; font-weight: 600; color: #1C1917;">${escapeHtml(formatInr(style.price))}</p>
                          ${
                            itemUrl
                              ? `<a href="${escapeHtml(itemUrl)}" style="font-size: 12px; font-weight: 600; color: #1C1917; text-decoration: underline;">View Style &rarr;</a>`
                              : ""
                          }
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              `;
            })
            .join("")}
        </table>
      </div>
    `
      : "";

  const ctaButtonHtml = resolvedCtaUrl
    ? `
      <div style="margin: 24px 0 8px 0;">
        <a
          href="${escapeHtml(resolvedCtaUrl)}"
          style="display: inline-block; padding: 12px 26px; background-color: #1C1917; color: #D4AF37; border: 1px solid rgba(212, 175, 55, 0.4); text-decoration: none; font-size: 14px; font-weight: 700; border-radius: 8px;"
        >
          ${escapeHtml(ctaLabel)}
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
  <title>${escapeHtml(params.subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f9f6f0; font-family: Arial, Helvetica, sans-serif; color: #1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #ebe0d0;">
          <tr>
            <td style="padding: 24px 28px; background-color: #1C1917; color: #D4AF37; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #e5c96b;">${escapeHtml(badgeText)}</p>
              <h1 style="margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #D4AF37;">Zellora</h1>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px;">
              <h2 style="margin: 0 0 14px 0; font-size: 21px; color: #18181b;">${escapeHtml(params.headline)}</h2>
              ${safeParagraphs}
              ${offerHtml}
              ${stylesHtml}
              ${ctaButtonHtml}
              <p style="margin: 22px 0 0 0; font-size: 13px; line-height: 1.6; color: #6b7280;">
                Questions? Reach us anytime at
                <a href="mailto:support@zellora.in" style="color: #1C1917; font-weight: 600; text-decoration: none;">support@zellora.in</a>.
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

  const textLines = [
    `ZELLORA — ${badgeText}`,
    "",
    params.headline,
    "",
    params.message.trim(),
    params.offer
      ? `\nOffer: ${params.offer.name} (${params.offer.discountLabel})${params.offer.code ? ` | Code: ${params.offer.code}` : ""}${params.offer.validityLabel ? ` | ${params.offer.validityLabel}` : ""}`
      : "",
    params.styles && params.styles.length > 0
      ? `\nFeatured Styles:\n${params.styles
          .map(
            (s) =>
              `- ${s.name} (${formatInr(s.price)})${storeUrl ? ` - ${storeUrl}/products/${s.slug}` : ""}`
          )
          .join("\n")}`
      : "",
    resolvedCtaUrl ? `\n${ctaLabel}: ${resolvedCtaUrl}` : "",
    "",
    `© ${year} Zellora. All rights reserved.`,
  ];

  return {
    subject: params.subject,
    html,
    text: textLines.filter(Boolean).join("\n"),
  };
}
