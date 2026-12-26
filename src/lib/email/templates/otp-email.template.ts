export function getRegistrationOtpEmailTemplate(otp: string): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `${otp} is your verification code for Zellora`;

  const text = `Welcome to Zellora! Your email verification code is: ${otp}. This code is valid for 5 minutes. If you did not request this verification code, please ignore this email.`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f9f6f0; margin: 0; padding: 20px; color: #1f2937; }
          .container { max-width: 500px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #ebe0d0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.08); }
          .header { background-color: #1C1917; color: #D4AF37; padding: 24px 28px; text-align: center; }
          .logo { font-size: 22px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #D4AF37; margin: 0; }
          .subtitle { margin: 6px 0 0 0; font-size: 12px; color: #e5c96b; letter-spacing: 0.04em; }
          .content { padding: 28px 32px; }
          .code-box { background-color: #f3f4f6; border-radius: 8px; padding: 16px; text-align: center; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #111827; margin: 24px 0; }
          .info { font-size: 14px; color: #6b7280; line-height: 1.5; text-align: center; margin-bottom: 0; }
          .footer { border-top: 1px solid #f0e6d6; padding: 16px 28px; font-size: 12px; color: #9ca3af; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 class="logo">Zellora</h1>
            <p class="subtitle">Account Verification</p>
          </div>
          <div class="content">
            <h2 style="margin: 0 0 12px 0; color: #18181b;">Verify Your Email Address</h2>
            <p>Welcome to Zellora! Use the verification code below to verify your email address and complete your registration:</p>
            <div class="code-box">${otp}</div>
            <p class="info">This code expires in <strong>5 minutes</strong>.<br>If you did not request this verification code, please ignore this email.</p>
          </div>
          <div class="footer">&copy; ${new Date().getFullYear()} Zellora. All rights reserved.</div>
        </div>
      </body>
    </html>
  `;

  return { subject, html, text };
}

export function getForgotPasswordOtpEmailTemplate(otp: string): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `${otp} is your password reset code for Zellora`;

  const text = `Your password reset verification code is: ${otp}. This code is valid for 5 minutes. If you did not request a password reset, please ignore this email.`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f9f6f0; margin: 0; padding: 20px; color: #1f2937; }
          .container { max-width: 500px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #ebe0d0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.08); }
          .header { background-color: #1C1917; color: #D4AF37; padding: 24px 28px; text-align: center; }
          .logo { font-size: 22px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #D4AF37; margin: 0; }
          .subtitle { margin: 6px 0 0 0; font-size: 12px; color: #e5c96b; letter-spacing: 0.04em; }
          .content { padding: 28px 32px; }
          .code-box { background-color: #f3f4f6; border-radius: 8px; padding: 16px; text-align: center; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #111827; margin: 24px 0; }
          .info { font-size: 14px; color: #6b7280; line-height: 1.5; text-align: center; margin-bottom: 0; }
          .footer { border-top: 1px solid #f0e6d6; padding: 16px 28px; font-size: 12px; color: #9ca3af; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 class="logo">Zellora</h1>
            <p class="subtitle">Password Reset</p>
          </div>
          <div class="content">
            <h2 style="margin: 0 0 12px 0; color: #18181b;">Password Reset Request</h2>
            <p>We received a request to reset your password. Use the verification code below to complete the reset process:</p>
            <div class="code-box">${otp}</div>
            <p class="info">This code expires in <strong>5 minutes</strong>.<br>If you did not request a password reset, please ignore this email.</p>
          </div>
          <div class="footer">&copy; ${new Date().getFullYear()} Zellora. All rights reserved.</div>
        </div>
      </body>
    </html>
  `;

  return { subject, html, text };
}

// Backward-compatible alias
export const getOtpEmailTemplate = getForgotPasswordOtpEmailTemplate;
