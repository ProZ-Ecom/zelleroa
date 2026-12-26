export function getContactAcknowledgementEmailTemplate(params: {
  name: string;
  subject?: string | null;
}): {
  subject: string;
  html: string;
  text: string;
} {
  const { name, subject: contactSubject } = params;
  const emailSubject = contactSubject
    ? `We have received your message: ${contactSubject} - Zellora`
    : `We have received your message - Zellora`;

  const text = `Hi ${name},\n\nThank you for contacting us. We have received your message and our team will get back to you as soon as possible.\n\nRegards,\nZellora Team`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f9f6f0; margin: 0; padding: 20px; color: #1f2937; }
          .container { max-width: 550px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #ebe0d0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.08); }
          .header { background-color: #1C1917; color: #D4AF37; padding: 24px 28px; text-align: center; }
          .logo { font-size: 22px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #D4AF37; margin: 0; }
          .subtitle { margin: 6px 0 0 0; font-size: 12px; color: #e5c96b; letter-spacing: 0.04em; }
          .content { padding: 28px 32px; }
          .message-box { background-color: #f8fafc; border-radius: 8px; padding: 20px; margin: 24px 0; border: 1px solid #e2e8f0; border-left: 4px solid #1C1917; }
          .footer { border-top: 1px solid #f0e6d6; padding: 16px 28px; font-size: 12px; color: #9ca3af; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 class="logo">Zellora</h1>
            <p class="subtitle">Customer Support</p>
          </div>
          <div class="content">
            <h2 style="margin: 0 0 12px 0; color: #18181b;">Thank You for Reaching Out!</h2>
            <p>Hi <strong>${name}</strong>,</p>
            <div class="message-box">
              <p style="margin: 0; font-size: 15px; color: #374151;">
                Thank you for contacting us. We have received your message and our team will get back to you as soon as possible.
              </p>
            </div>
            <p style="color: #6b7280; font-size: 14px; margin-bottom: 0;">
              If your inquiry is urgent, please feel free to reach us via our official support channels.
            </p>
          </div>
          <div class="footer">&copy; ${new Date().getFullYear()} Zellora. All rights reserved.</div>
        </div>
      </body>
    </html>
  `;

  return { subject: emailSubject, html, text };
}

export function getContactReplyEmailTemplate(params: {
  name: string;
  originalSubject?: string | null;
  replyMessage: string;
}): {
  subject: string;
  html: string;
  text: string;
} {
  const { name, originalSubject, replyMessage } = params;
  const emailSubject = originalSubject
    ? `Re: ${originalSubject}`
    : `Response from Zellora`;

  const text = `Hi ${name},\n\n${replyMessage}\n\nRegards,\nZellora Team`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f9f6f0; margin: 0; padding: 20px; color: #1f2937; }
          .container { max-width: 550px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #ebe0d0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.08); }
          .header { background-color: #1C1917; color: #D4AF37; padding: 24px 28px; text-align: center; }
          .logo { font-size: 22px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #D4AF37; margin: 0; }
          .subtitle { margin: 6px 0 0 0; font-size: 12px; color: #e5c96b; letter-spacing: 0.04em; }
          .content { padding: 28px 32px; }
          .reply-box { background-color: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0; border: 1px solid #e2e8f0; font-size: 15px; line-height: 1.6; color: #1e293b; white-space: pre-wrap; }
          .footer { border-top: 1px solid #f0e6d6; padding: 16px 28px; font-size: 12px; color: #9ca3af; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 class="logo">Zellora</h1>
            <p class="subtitle">Customer Support</p>
          </div>
          <div class="content">
            <p style="margin-top: 0;">Hi <strong>${name}</strong>,</p>
            <div class="reply-box">${replyMessage.replace(/\n/g, "<br>")}</div>
            <p style="margin-top: 24px; margin-bottom: 0;">Regards,<br><strong>Zellora Team</strong></p>
          </div>
          <div class="footer">&copy; ${new Date().getFullYear()} Zellora. All rights reserved.</div>
        </div>
      </body>
    </html>
  `;

  return { subject: emailSubject, html, text };
}
