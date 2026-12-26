/**
 * Bulk order enquiry acknowledgement email template for Zellora.
 */

export interface BulkOrderAcknowledgementTemplateInput {
  name: string;
  companyName?: string | null;
  productInterest?: string | null;
  quantity?: number | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getBulkOrderAcknowledgementEmailTemplate(
  input: BulkOrderAcknowledgementTemplateInput
): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = escapeHtml(input.name.trim() || "Customer");
  const details: Array<{ label: string; value: string }> = [];

  if (input.companyName?.trim()) {
    details.push({ label: "Company", value: input.companyName.trim() });
  }
  if (input.productInterest?.trim()) {
    details.push({ label: "Product Interest", value: input.productInterest.trim() });
  }
  if (typeof input.quantity === "number" && Number.isFinite(input.quantity)) {
    details.push({ label: "Estimated Quantity", value: String(input.quantity) });
  }

  const detailsHtml = details.length
    ? `
      <div style="margin: 20px 0; padding: 16px; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
        <p style="margin: 0 0 10px 0; font-size: 13px; font-weight: 600; color: #334155; text-transform: uppercase; letter-spacing: 0.04em;">
          Enquiry Summary
        </p>
        ${details
          .map(
            (item) =>
              `<p style="margin: 4px 0; font-size: 14px; color: #1e293b;"><strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.value)}</p>`
          )
          .join("")}
      </div>
    `
    : "";

  const detailsText = details.length
    ? `\nEnquiry Summary:\n${details.map((item) => `- ${item.label}: ${item.value}`).join("\n")}\n`
    : "";

  const subject = "Bulk Order Enquiry Received — Zellora";

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5; font-family: Arial, Helvetica, sans-serif; color: #18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e4e4e7;">
          <tr>
            <td style="padding: 24px 28px; background-color: #1C1917; color: #D4AF37; text-align: center;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #D4AF37;">Zellora</h1>
              <p style="margin: 6px 0 0 0; font-size: 12px; color: #e5c96b; letter-spacing: 0.04em;">Bulk &amp; Wholesale Enquiries</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px;">
              <h2 style="margin: 0 0 14px 0; font-size: 18px; color: #18181b;">Hi ${safeName},</h2>
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #3f3f46;">
                Thank you for submitting a bulk order enquiry with Zellora. Our team has received your request and will review your requirements shortly.
              </p>
              ${detailsHtml}
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #3f3f46;">
                A representative from our wholesale team will contact you soon with pricing, availability, and next steps.
              </p>
              <p style="margin: 24px 0 0 0; font-size: 14px; color: #52525b;">
                Best regards,<br />
                <strong>Zellora Team</strong>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  const text = [
    `Hi ${input.name.trim() || "Customer"},`,
    "",
    "Thank you for submitting a bulk order enquiry with Zellora. Our team has received your request and will review your requirements shortly.",
    detailsText,
    "A representative from our wholesale team will contact you soon with pricing, availability, and next steps.",
    "",
    "Best regards,",
    "Zellora Team",
  ]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

  return { subject, html, text };
}

export interface BulkOrderAcceptedTemplateInput {
  name: string;
  orderNumber: string;
  productLabel: string;
  approvedQuantity: number;
  unitPrice: number;
  totalAmount: number;
  paymentStatus: string;
}

export function getBulkOrderAcceptedEmailTemplate(
  input: BulkOrderAcceptedTemplateInput
): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = escapeHtml(input.name.trim() || "Customer");
  const safeOrderNumber = escapeHtml(input.orderNumber);
  const safeProduct = escapeHtml(input.productLabel);
  const safePaymentStatus =
    input.paymentStatus === "paid" ? "Paid" : "Payment Pending";
  const formatInr = (val: number) => `INR ${val.toFixed(2)}`;

  const subject = `Bulk Order Confirmed (${input.orderNumber}) — Zellora`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5; font-family: Arial, Helvetica, sans-serif; color: #18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e4e4e7;">
          <tr>
            <td style="padding: 24px 28px; background-color: #1C1917; color: #D4AF37; text-align: center;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #D4AF37;">Zellora</h1>
              <p style="margin: 6px 0 0 0; font-size: 12px; color: #e5c96b; letter-spacing: 0.04em;">Bulk Order Confirmation</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px;">
              <h2 style="margin: 0 0 14px 0; font-size: 18px; color: #18181b;">Hi ${safeName},</h2>
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #3f3f46;">
                Great news! Your bulk order enquiry has been accepted and confirmed as order <strong>${safeOrderNumber}</strong>.
              </p>
              <div style="margin: 20px 0; padding: 16px; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
                <p style="margin: 0 0 10px 0; font-size: 13px; font-weight: 600; color: #334155; text-transform: uppercase; letter-spacing: 0.04em;">
                  Order Summary
                </p>
                <p style="margin: 4px 0; font-size: 14px; color: #1e293b;"><strong>Order Number:</strong> ${safeOrderNumber}</p>
                <p style="margin: 4px 0; font-size: 14px; color: #1e293b;"><strong>Item:</strong> ${safeProduct}</p>
                <p style="margin: 4px 0; font-size: 14px; color: #1e293b;"><strong>Approved Quantity:</strong> ${input.approvedQuantity} units</p>
                <p style="margin: 4px 0; font-size: 14px; color: #1e293b;"><strong>Unit Price:</strong> ${formatInr(input.unitPrice)}</p>
                <p style="margin: 4px 0; font-size: 14px; color: #1e293b;"><strong>Total Amount:</strong> ${formatInr(input.totalAmount)}</p>
                <p style="margin: 4px 0; font-size: 14px; color: #1e293b;"><strong>Payment Status:</strong> ${safePaymentStatus}</p>
              </div>
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.6; color: #3f3f46;">
                Our team will share dispatch and settlement details with you shortly.
              </p>
              <p style="margin: 24px 0 0 0; font-size: 14px; color: #52525b;">
                Best regards,<br />
                <strong>Zellora Team</strong>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  const text = [
    `Hi ${input.name.trim() || "Customer"},`,
    "",
    `Your bulk order enquiry has been accepted and confirmed as order ${input.orderNumber}.`,
    "",
    `Order Number: ${input.orderNumber}`,
    `Item: ${input.productLabel}`,
    `Approved Quantity: ${input.approvedQuantity} units`,
    `Unit Price: ${formatInr(input.unitPrice)}`,
    `Total Amount: ${formatInr(input.totalAmount)}`,
    `Payment Status: ${safePaymentStatus}`,
    "",
    "Our team will share dispatch and settlement details with you shortly.",
    "",
    "Best regards,",
    "Zellora Team",
  ].join("\n");

  return { subject, html, text };
}
