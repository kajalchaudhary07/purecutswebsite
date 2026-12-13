import "server-only";

import nodemailer from "nodemailer";

export interface SendOtpEmailResult {
  sent: boolean;
  provider: "resend" | "smtp" | "dev_fallback";
  devOtp?: string;
}

export function isEmailProviderConfigured(): boolean {
  const hasResend = Boolean((process.env.RESEND_API_KEY || "").trim());
  const hasSmtp = Boolean(
    (process.env.SMTP_USER || "").trim() &&
      (process.env.SMTP_PASS || "").trim(),
  );
  return hasResend || hasSmtp;
}

function buildOtpHtml(name: string, otp: string): string {
  const safeName = name || "Customer";
  return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f8f7fc;border-radius:16px;">
      <div style="background:#ffffff;border-radius:14px;padding:28px;border:1px solid #e9e4f7;">
        <h2 style="margin:0 0 8px;color:#795BCB;font-size:22px;">PureCuts Email Verification</h2>
        <p style="margin:0 0 18px;color:#334155;font-size:14px;line-height:1.6;">
          Hi ${safeName},<br/>
          Use this 6-digit verification code to complete your PureCuts account sign up:
        </p>
        <div style="background:#f3f0fc;border:1px dashed #795BCB;border-radius:12px;padding:16px;text-align:center;margin:18px 0;">
          <span style="font-size:30px;font-weight:800;letter-spacing:8px;color:#1e293b;">${otp}</span>
        </div>
        <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5;">
          This code expires in 10 minutes. If you did not request this, please ignore this email.
        </p>
      </div>
    </div>
  `;
}

export async function sendVerificationOtpEmail(input: {
  to: string;
  name: string;
  otp: string;
}): Promise<SendOtpEmailResult> {
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const smtpPass = (process.env.SMTP_PASS || "").trim();
  const smtpHost = (process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const smtpPort = Number(process.env.SMTP_PORT || "465");
  const fromAddress = (
    process.env.SMTP_FROM ||
    process.env.RESEND_FROM ||
    (smtpUser ? `PureCuts <${smtpUser}>` : "PureCuts <no-reply@purecuts.in>")
  ).trim();

  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [input.to],
        subject: `${input.otp} is your PureCuts verification code`,
        html: buildOtpHtml(input.name, input.otp),
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Email service error (${res.status}): ${text || "Failed to send email"}`);
    }

    return { sent: true, provider: "resend" };
  }

  if (smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: fromAddress,
      to: input.to,
      subject: `${input.otp} is your PureCuts verification code`,
      text: `Hi ${input.name || "Customer"}, your PureCuts verification OTP is ${input.otp}. It expires in 10 minutes.`,
      html: buildOtpHtml(input.name, input.otp),
    });

    return { sent: true, provider: "smtp" };
  }

  // Only allow local development fallback when no email provider is set yet
  if (process.env.NODE_ENV !== "production") {
    console.info(
      `[PureCuts Email OTP - DEV MODE] Email: ${input.to} | OTP: ${input.otp}`,
    );
    return { sent: false, provider: "dev_fallback", devOtp: input.otp };
  }

  throw new Error(
    "Email sending is not configured on the server. Add SMTP_USER & SMTP_PASS (or RESEND_API_KEY) to your environment variables.",
  );
}
