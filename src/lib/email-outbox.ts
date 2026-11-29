import { Resend } from "resend";
import { prisma } from "./prisma";
import { EVENT_DETAILS, EMAIL_QUOTA } from "./constants";

export function getResendClient(): Resend | null {
  if (process.env.MOCK_EMAIL_DELIVERY === "true") {
    return null;
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new Resend(apiKey);
}

export function getSenderEmail(): string {
  return (
    process.env.EMAIL_FROM ||
    "HyperLearningTech <registrations@mail.hyperlearningtech.in>"
  );
}

export function getReplyToEmail(): string | undefined {
  return process.env.EMAIL_REPLY_TO || "admin@hyperlearningtech.in";
}

export function getOrganizerEmails(): string[] {
  const configured =
    process.env.ORGANIZER_EMAIL ||
    process.env.ADMIN_ORGANIZER_EMAIL ||
    "admin@hyperlearningtech.in";

  const valid = configured
    .split(/[;,]/)
    .map((addr) => addr.trim().toLowerCase())
    .filter(
      (addr) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr) &&
        addr !== "hyperlearningtech@gmail.com"
    );

  const primary = valid[0] || "admin@hyperlearningtech.in";
  return [primary];
}

export function getOwnerEmail(): string {
  return getOrganizerEmails()[0] || "admin@hyperlearningtech.in";
}

export function getEmailQuotaLimits(): {
  dailyLimit: number;
  monthlyLimit: number;
  participantReserve: number;
} {
  const envDaily = Number(process.env.EMAIL_DAILY_LIMIT);
  const envMonthly = Number(process.env.EMAIL_MONTHLY_LIMIT);
  const dailyLimit =
    Number.isFinite(envDaily) && envDaily > 0
      ? Math.min(Math.floor(envDaily), EMAIL_QUOTA.DAILY_LIMIT)
      : EMAIL_QUOTA.DAILY_LIMIT;
  const monthlyLimit =
    Number.isFinite(envMonthly) && envMonthly > 0
      ? Math.min(Math.floor(envMonthly), EMAIL_QUOTA.MONTHLY_LIMIT)
      : EMAIL_QUOTA.MONTHLY_LIMIT;

  return {
    dailyLimit,
    monthlyLimit,
    participantReserve: Math.min(
      EMAIL_QUOTA.PARTICIPANT_RESERVE,
      Math.max(0, dailyLimit - 1)
    ),
  };
}

function escapeHtml(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Email A: Participant Acknowledgement Template
 */
export function renderParticipantAckHtml(payload: {
  registrationNumber: string;
  type: string;
  teamName?: string | null;
  leaderName: string;
  feeFormatted: string;
  originalFeeFormatted?: string | null;
  discountFormatted?: string | null;
  couponCode?: string | null;
  referralCode?: string | null;
  transactionReference?: string | null;
}): { subject: string; html: string; text: string } {
  const safeRegNumber = escapeHtml(payload.registrationNumber);
  const safeType = escapeHtml(payload.type);
  const safeTeamName = escapeHtml(payload.teamName);
  const safeLeaderName = escapeHtml(payload.leaderName);
  const safeFeeFormatted = escapeHtml(payload.feeFormatted);
  const safeOriginalFeeFormatted = escapeHtml(payload.originalFeeFormatted);
  const safeDiscountFormatted = escapeHtml(payload.discountFormatted);
  const safeCouponCode = escapeHtml(payload.couponCode);
  const safeReferralCode = escapeHtml(payload.referralCode);
  const safeTxRef = escapeHtml(payload.transactionReference);
  const discountLabelHtml = payload.couponCode
    ? `Coupon (${safeCouponCode})`
    : payload.referralCode
      ? `Referral Discount (${safeReferralCode})`
      : "Discount";
  const discountLabelText = payload.couponCode
    ? `Coupon (${payload.couponCode})`
    : payload.referralCode
      ? `Referral Discount (${payload.referralCode})`
      : "Discount";
  const subject = `HyperLearningTech Winter Hackathon '26 — Registration Successfully Initiated [${payload.registrationNumber}]`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0c0907; color: #f0eae1; margin: 0; padding: 24px; }
          .card { background-color: #140e0a; border: 1px solid #c89f6d33; border-radius: 12px; max-width: 600px; margin: 0 auto; padding: 32px; }
          .header { text-align: center; border-bottom: 1px solid #c89f6d22; padding-bottom: 20px; }
          .title { font-size: 24px; font-weight: 600; color: #f0eae1; margin: 8px 0; }
          .subtitle { color: #c89f6d; font-size: 14px; text-transform: uppercase; letter-spacing: 0.15em; font-family: monospace; }
          .badge { display: inline-block; background-color: #2b1f15; color: #dfc4a2; padding: 6px 12px; border-radius: 6px; font-family: monospace; font-size: 14px; margin: 16px 0; border: 1px solid #c89f6d44; }
          .details { margin: 24px 0; background-color: #1a120d; border-radius: 8px; padding: 16px; font-size: 14px; line-height: 1.8; }
          .notice { background-color: #261a10; border-left: 4px solid #c89f6d; padding: 14px; margin: 20px 0; font-size: 13px; color: #dfc4a2; line-height: 1.6; }
          .footer { font-size: 12px; color: #8e7a68; text-align: center; margin-top: 32px; border-top: 1px solid #c89f6d22; padding-top: 20px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <div class="subtitle">Official Notice · 1st Edition</div>
            <div class="title">Registration Successfully Initiated</div>
          </div>
          <p>Hello <strong>${safeLeaderName}</strong>,</p>
          <p>Your registration application for <strong>${escapeHtml(EVENT_DETAILS.name)}</strong> has been logged in our system.</p>

          <div style="text-align: center;">
            <div class="badge">Registration ID: ${safeRegNumber}</div>
          </div>

          <div class="details">
            <div><strong>Format:</strong> ${safeType} Entry</div>
            ${safeTeamName ? `<div><strong>Team Name:</strong> ${safeTeamName}</div>` : ""}
            ${safeOriginalFeeFormatted && safeDiscountFormatted ? `<div><strong>Original Fee:</strong> ${safeOriginalFeeFormatted}</div><div><strong>${discountLabelHtml}:</strong> -${safeDiscountFormatted}</div>` : ""}
            <div><strong>Payable Fee:</strong> ${safeFeeFormatted}</div>
            ${safeReferralCode ? `<div><strong>Referral Code:</strong> ${safeReferralCode}</div>` : ""}
            ${safeTxRef ? `<div><strong>Payment Reference:</strong> ${safeTxRef}</div>` : ""}
            <div><strong>Competition Dates:</strong> ${escapeHtml(EVENT_DETAILS.dates)} (24 Hours)</div>
          </div>

          <div class="notice">
            <strong>Important Status Note:</strong> Your manual UPI payment is currently <strong>awaiting verification</strong> by the organising team. Your participation spot is officially confirmed once the payment reference is cross-verified against official banking statements.
          </div>

          <p>Please preserve this Registration ID for all future correspondence.</p>

          <div class="footer">
            HyperLearningTech Winter Hackathon '26<br/>
            Support: registrations@mail.hyperlearningtech.in · https://hackathon.hyperlearningtech.in
          </div>
        </div>
      </body>
    </html>
  `;

  const text = `
HyperLearningTech Winter Hackathon '26 — Registration Initiated
Registration ID: ${payload.registrationNumber}

Hello ${payload.leaderName},

Your registration application has been successfully logged.
Format: ${payload.type} Entry
${payload.teamName ? `Team Name: ${payload.teamName}\n` : ""}${payload.originalFeeFormatted && payload.discountFormatted ? `Original Fee: ${payload.originalFeeFormatted}\n${discountLabelText}: -${payload.discountFormatted}\n` : ""}Payable Fee: ${payload.feeFormatted}
${payload.referralCode ? `Referral Code: ${payload.referralCode}\n` : ""}${payload.transactionReference ? `Payment Ref: ${payload.transactionReference}\n` : ""}Event Dates: ${EVENT_DETAILS.dates}

Important Note: Your payment is currently awaiting manual verification. Your participation spot will be confirmed once verification completes.
Support: registrations@mail.hyperlearningtech.in
  `.trim();

  return { subject, html, text };
}

/**
 * Email B: Owner Notification Template
 */
export function renderOwnerNotificationHtml(payload: {
  registrationNumber: string;
  type: string;
  teamName?: string | null;
  feeFormatted: string;
  originalFeeFormatted?: string | null;
  discountFormatted?: string | null;
  couponCode?: string | null;
  referralCode?: string | null;
  submittedAt: string;
  projectTitle?: string | null;
  techStack?: string | null;
  problemStatement?: string | null;
  transactionReference?: string | null;
  proposalFileName?: string | null;
  participants: Array<{
    fullName: string;
    email: string;
    phone: string;
    college: string;
    githubUsername?: string | null;
    role: string;
  }>;
  adminUrl: string;
}): { subject: string; html: string; text: string } {
  const subject = `[NEW REGISTRATION] ${payload.registrationNumber} — ${payload.teamName || payload.participants[0]?.fullName} (${payload.type})`;
  const hasProjectText = Boolean(
    payload.projectTitle?.trim() ||
      payload.techStack?.trim() ||
      payload.problemStatement?.trim()
  );

  const participantsHtml = payload.participants
    .map(
      (p, i) => {
        const safeName = escapeHtml(p.fullName);
        const safeRole = escapeHtml(p.role);
        const safeEmail = escapeHtml(p.email);
        const safePhone = escapeHtml(p.phone);
        const cleanHandle = p.githubUsername?.trim() || "";
        const githubHtml = cleanHandle
          ? `<a href="https://github.com/${encodeURIComponent(cleanHandle)}" style="color: #c89f6d;">@${escapeHtml(cleanHandle)}</a>`
          : `<span style="color: #9e8e7c;">Not provided</span>`;
        const safeCollege = escapeHtml(p.college);
        return `
      <div style="margin-bottom: 12px; padding: 10px; background: #22160e; border-radius: 6px;">
        <strong>#${i + 1} ${safeName} (${safeRole})</strong><br/>
        Email: ${safeEmail} | Phone: ${safePhone}<br/>
        GitHub: ${githubHtml} | College: ${safeCollege}
      </div>
    `;
      }
    )
    .join("");

  const ownerDiscountLabelHtml = payload.couponCode
    ? `Coupon Applied (${escapeHtml(payload.couponCode)})`
    : payload.referralCode
      ? `Referral Discount (${escapeHtml(payload.referralCode)})`
      : "Discount Applied";
  const ownerDiscountLabelText = payload.couponCode
    ? `Coupon ${payload.couponCode}`
    : payload.referralCode
      ? `Referral ${payload.referralCode}`
      : "Discount";

  const html = `
    <!DOCTYPE html>
    <html>
      <body style="font-family: -apple-system, sans-serif; background: #0c0907; color: #f0eae1; padding: 20px;">
        <div style="background: #140e0a; border: 1px solid #c89f6d44; border-radius: 10px; max-width: 650px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #c89f6d; margin-top: 0;">New Hackathon Registration Received</h2>
          <p><strong>Registration ID:</strong> ${escapeHtml(payload.registrationNumber)}</p>
          <p><strong>Submitted At:</strong> ${escapeHtml(payload.submittedAt)}</p>
          <p><strong>Format:</strong> ${escapeHtml(payload.type)} | <strong>Expected Fee:</strong> ${escapeHtml(payload.feeFormatted)}</p>
          ${payload.originalFeeFormatted && payload.discountFormatted ? `<p><strong>${ownerDiscountLabelHtml}:</strong> -${escapeHtml(payload.discountFormatted)} off ${escapeHtml(payload.originalFeeFormatted)}</p>` : ""}
          ${payload.referralCode ? `<p><strong>Ambassador Referral Code:</strong> <code>${escapeHtml(payload.referralCode)}</code></p>` : ""}
          ${payload.teamName ? `<p><strong>Team Name:</strong> ${escapeHtml(payload.teamName)}</p>` : ""}
          <p><strong>Payment Reference:</strong> <code>${escapeHtml(payload.transactionReference) || "None provided"}</code></p>

          <h3 style="color: #dfc4a2; border-bottom: 1px solid #332215; padding-bottom: 6px;">Project Proposal</h3>
          ${payload.projectTitle ? `<p><strong>Title:</strong> ${escapeHtml(payload.projectTitle)}</p>` : ""}
          ${payload.techStack ? `<p><strong>Tech Stack:</strong> ${escapeHtml(payload.techStack)}</p>` : ""}
          ${payload.problemStatement ? `<p><strong>Problem Statement:</strong> ${escapeHtml(payload.problemStatement)}</p>` : ""}
          ${payload.proposalFileName ? `<p><strong>Attached Proposal:</strong> ${escapeHtml(payload.proposalFileName)}</p>` : ""}
          ${!hasProjectText && !payload.proposalFileName ? `<p style="color: #9e8e7c;">No proposal uploaded at registration (optional — team may email it later to admin@hyperlearningtech.in).</p>` : ""}

          <h3 style="color: #dfc4a2; border-bottom: 1px solid #332215; padding-bottom: 6px;">Participants Roster (${payload.participants.length})</h3>
          ${participantsHtml}

          <div style="margin-top: 24px; text-align: center;">
            <a href="${escapeHtml(payload.adminUrl)}" style="background: #c89f6d; color: #0c0907; padding: 10px 20px; text-decoration: none; font-weight: bold; border-radius: 6px;">Open in Admin Console</a>
          </div>
        </div>
      </body>
    </html>
  `;

const text = `
NEW REGISTRATION: ${payload.registrationNumber}
Format: ${payload.type}
Expected Fee: ${payload.feeFormatted}${payload.originalFeeFormatted && payload.discountFormatted ? ` (Original: ${payload.originalFeeFormatted}, ${ownerDiscountLabelText}: -${payload.discountFormatted})` : ""}
${payload.referralCode ? `Referral Code: ${payload.referralCode}\n` : ""}Team: ${payload.teamName || "N/A"}
Payment Ref: ${payload.transactionReference || "N/A"}
Proposal File: ${payload.proposalFileName || "Not uploaded (optional)"}
${payload.projectTitle ? `Project: ${payload.projectTitle}\n` : ""}Participants: ${payload.participants.map((p) => `${p.fullName} (${p.githubUsername?.trim() ? `@${p.githubUsername.trim()}` : "no GitHub"}) - ${p.email}`).join("; ")}
Admin Link: ${payload.adminUrl}
  `.trim();

  return { subject, html, text };
}

/**
 * Email C: Spot Confirmation Template
 */
export function renderSpotConfirmedHtml(payload: {
  registrationNumber: string;
  type: string;
  teamName?: string | null;
  leaderName: string;
}): { subject: string; html: string; text: string } {
  const safeRegNumber = escapeHtml(payload.registrationNumber);
  const safeLeaderName = escapeHtml(payload.leaderName);
  const safeDisplayTarget = escapeHtml(payload.teamName || `${payload.type} Entry`);
  const subject = `Your HyperLearningTech Winter Hackathon '26 Spot Is Confirmed! [${payload.registrationNumber}]`;

  const html = `
    <!DOCTYPE html>
    <html>
      <body style="font-family: -apple-system, sans-serif; background: #0c0907; color: #f0eae1; padding: 24px;">
        <div style="background: #140e0a; border: 1px solid #4ade8066; border-radius: 12px; max-width: 600px; margin: 0 auto; padding: 32px;">
          <div style="text-align: center;">
            <div style="display: inline-block; background: #14532d; color: #86efac; padding: 6px 14px; border-radius: 20px; font-size: 13px; font-weight: bold; font-family: monospace;">PAYMENT VERIFIED & SPOT LOCKED</div>
            <h1 style="color: #f0eae1; font-size: 26px; margin: 16px 0 8px 0;">Your Hackathon Spot Is Confirmed!</h1>
            <p style="color: #9e8e7c; font-size: 14px;">Registration ID: <strong style="color: #f0eae1;">${safeRegNumber}</strong></p>
          </div>

          <p>Hello <strong>${safeLeaderName}</strong>,</p>
          <p>Great news! The organising committee has verified your payment for <strong>${safeDisplayTarget}</strong>. Your registration is officially <strong>CONFIRMED</strong>.</p>

          <div style="background: #1c140d; border-radius: 8px; padding: 16px; margin: 20px 0; font-size: 14px; line-height: 1.8;">
            <div><strong>Kickoff:</strong> 26 December 2026, 10:00 PM IST</div>
            <div><strong>Duration:</strong> 24 Hours (Submissions close 27 Dec 10:00 PM IST)</div>
            <div><strong>Format:</strong> 100% Online · Git-based Checkpoint Inspections</div>
          </div>

          <h3 style="color: #dfc4a2;">Important Next Steps:</h3>
          <ol style="color: #dfc4a2; font-size: 14px; line-height: 1.7; padding-left: 20px;">
            <li>Ensure the GitHub usernames provided have public profile visibility.</li>
            <li>You will receive an official repository collaboration invite prior to kickoff.</li>
            <li>Review the competition rules and checkpoint criteria on our portal.</li>
          </ol>

          <div style="text-align: center; margin-top: 30px;">
            <a href="https://hackathon.hyperlearningtech.in/rules" style="background: #c89f6d; color: #0c0907; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px;">Read Official Rules</a>
          </div>

          <div style="font-size: 12px; color: #8e7a68; text-align: center; margin-top: 32px; border-top: 1px solid #c89f6d22; padding-top: 20px;">
            HyperLearningTech Winter Hackathon '26 · Organising Committee
          </div>
        </div>
      </body>
    </html>
  `;

  const text = `
Your HyperLearningTech Winter Hackathon '26 Spot Is Confirmed!
Registration ID: ${payload.registrationNumber}

Hello ${payload.leaderName},

Your payment has been verified and your spot is confirmed for ${EVENT_DETAILS.name}.
Kickoff: 26 December 2026, 10:00 PM IST
Duration: 24 Hours

Please review competition rules at https://hackathon.hyperlearningtech.in/rules
  `.trim();

  return { subject, html, text };
}

/**
 * Email D: Instant Campus Ambassador Activation Confirmation
 */
export function renderAmbassadorWelcomeHtml(payload: {
  ambassadorName: string;
  referralCode: string;
  registrationUrl: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(payload.ambassadorName);
  const safeCode = escapeHtml(payload.referralCode);
  const safeUrl = escapeHtml(payload.registrationUrl);
  const subject = `You're Officially a Campus Ambassador! [${payload.referralCode}] — ${EVENT_DETAILS.name}`;

  const html = `
    <!DOCTYPE html>
    <html>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0c0907; color: #f0eae1; margin: 0; padding: 24px;">
        <div style="background: #140e0a; border: 1px solid #c89f6d44; border-radius: 12px; max-width: 600px; margin: 0 auto; padding: 32px;">
          <div style="text-align: center; border-bottom: 1px solid #c89f6d22; padding-bottom: 20px;">
            <p style="font-family: monospace; color: #c89f6d; font-size: 11px; letter-spacing: 0.2em; margin: 0 0 8px 0;">CAMPUS AMBASSADOR PROGRAM</p>
            <h1 style="font-size: 24px; margin: 0; color: #f0eae1; font-weight: 500;">You're Officially a Campus Ambassador!</h1>
          </div>

          <div style="margin-top: 24px; font-size: 15px; line-height: 1.65;">
            <p>Hello <strong>${safeName}</strong>,</p>
            <p>Your Campus Ambassador profile and personalised referral link are now <strong>active</strong> for ${escapeHtml(EVENT_DETAILS.name)} (${escapeHtml(EVENT_DETAILS.dates)}). Participants who register using your link or referral code receive an instant <strong>10% OFF</strong> (₹200 → ₹180).</p>

            <div style="background: #1c140d; border: 1px solid #c89f6d33; border-radius: 8px; padding: 18px; margin: 20px 0;">
              <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
                <tr>
                  <td style="padding: 6px 0; color: #9e8e7c;">Referral Code:</td>
                  <td style="padding: 6px 0; font-family: monospace; font-weight: bold; color: #ffd89b;">${safeCode}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #9e8e7c;">Participant Benefit:</td>
                  <td style="padding: 6px 0; color: #4ade80;">Instant 10% OFF (₹200 → ₹180)</td>
                </tr>
              </table>
              <div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #c89f6d22;">
                <p style="margin: 0 0 6px 0; font-size: 12px; color: #9e8e7c;">Your Personalised Registration Link:</p>
                <a href="${safeUrl}" style="color: #ffd89b; font-family: monospace; font-size: 13px; word-break: break-all;">${safeUrl}</a>
              </div>
            </div>

            <div style="text-align: center; margin: 24px 0;">
              <a href="${safeUrl}" style="background: #c89f6d; color: #0c0907; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Open Your Referral Link</a>
            </div>

            <h3 style="color: #dfc4a2; font-size: 15px; margin-bottom: 8px;">How to Share Your Link</h3>
            <ul style="font-size: 13.5px; color: #cfc6ba; padding-left: 18px; margin-top: 0; line-height: 1.7;">
              <li>Share your registration URL directly in college WhatsApp, Telegram, Discord, and LinkedIn communities.</li>
              <li>On Instagram, paste your link in your bio, Story link sticker, or DMs with your referral code <strong>${safeCode}</strong>.</li>
              <li>Attribution and referral discounts are tracked automatically when teams apply via your link or enter your code during checkout.</li>
            </ul>

            <h3 style="color: #dfc4a2; font-size: 15px; margin-bottom: 8px;">Program Guidelines</h3>
            <ul style="font-size: 13.5px; color: #9e8e7c; padding-left: 18px; margin-top: 0; line-height: 1.7;">
              <li>Never collect registration fees personally; all payments happen exclusively on hackathon.hyperlearningtech.in/register.</li>
              <li>Only verified, paid registrations using your link or referral code qualify for ambassador rewards (self-referrals are excluded).</li>
              <li>Keep promotional outreach honest and respectful; spam or misuse may result in code deactivation.</li>
            </ul>
          </div>

          <div style="margin-top: 28px; padding-top: 18px; border-top: 1px solid #c89f6d22; font-size: 12px; color: #8e7a68; text-align: center;">
            HyperLearningTech Winter Hackathon '26 · Questions? Email admin@hyperlearningtech.in
          </div>
        </div>
      </body>
    </html>
  `;

  const text = `
You're Officially a Campus Ambassador! — ${EVENT_DETAILS.name}

Hello ${payload.ambassadorName},

Your personalised referral code and registration link are active. Participants using your link get an instant 10% OFF (₹200 -> ₹180).

Active Referral Code: ${payload.referralCode}
Personalised Registration URL: ${payload.registrationUrl}

Sharing Tips:
- Post your personalised registration URL directly in WhatsApp, Telegram, LinkedIn, X, and campus groups.
- For Instagram, add your URL to your Story link sticker, bio, or DMs along with code ${payload.referralCode}.
- Referrals are attributed automatically when teams register via your link—no manual referral claim submission needed.

Program Guidelines:
- Never collect fees personally; all registrations and payments happen solely on hackathon.hyperlearningtech.in/register.
- Commissions are recorded only after payment verification (self-referrals are not eligible).
- Honest outreach only; abuse or spam may lead to code deactivation.
  `.trim();

  return { subject, html, text };
}

/**
 * Send a direct email via Resend without writing to outbox (for diagnostic tests).
 */
export async function sendDirectEmail(options: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<{ id: string }> {
  const resend = getResendClient();
  if (!resend) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const replyTo = getReplyToEmail();
  const res = await resend.emails.send({
    from: getSenderEmail(),
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
    ...(replyTo ? { replyTo } : {}),
  });

  if (res.error) {
    throw new Error(res.error.message || "Resend API error");
  }

  if (!res.data?.id) {
    throw new Error("No message ID returned from Resend");
  }

  return { id: res.data.id };
}

function isParticipantPriorityEmail(emailType: string): boolean {
  return (
    emailType === "PARTICIPANT_ACK" ||
    emailType === "SPOT_CONFIRMED" ||
    emailType === "AMBASSADOR_WELCOME"
  );
}

function getQuotaResetWindows(now: Date): {
  utcDayStart: Date;
  nextUtcDayStart: Date;
  utcMonthStart: Date;
  nextUtcMonthStart: Date;
} {
  const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const nextUtcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const utcMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextUtcMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { utcDayStart, nextUtcDayStart, utcMonthStart, nextUtcMonthStart };
}

function isProviderQuotaError(message: string, statusCode?: number): boolean {
  if (statusCode === 429) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes("429") ||
    lower.includes("daily") ||
    lower.includes("monthly") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("limit reached") ||
    lower.includes("limit exceeded")
  );
}

/**
 * Process pending emails in the EmailOutbox queue.
 * Complies with requirement: "Email delivery must happen after the database transaction commits. An email failure must never delete or roll back a successfully submitted registration."
 */
export async function processEmailOutbox(registrationId?: string): Promise<{
  processed: number;
  sent: number;
  failed: number;
  deferredByQuota: number;
}> {
  const resend = getResendClient();
  const now = new Date();
  const startedAt = Date.now();
  const limits = getEmailQuotaLimits();
  const enforceQuota =
    Boolean(resend) ||
    process.env.ENFORCE_EMAIL_QUOTA === "true" ||
    process.env.EMAIL_DAILY_LIMIT !== undefined ||
    process.env.EMAIL_MONTHLY_LIMIT !== undefined;
  const { utcDayStart, nextUtcDayStart, utcMonthStart, nextUtcMonthStart } = getQuotaResetWindows(now);

  // 1. Recover stuck PROCESSING records:
  // If a worker crashed, timed out, or died, any item stuck in PROCESSING longer than
  // its 10-minute lease window is reset to FAILED so it can be safely re-claimed and retried.
  const stuckThreshold = new Date(Date.now() - 10 * 60 * 1000);
  await prisma.emailOutbox.updateMany({
    where: {
      status: "PROCESSING",
      OR: [
        { nextRetryAt: { lte: now } },
        { nextRetryAt: null, createdAt: { lte: stuckThreshold } },
      ],
    },
    data: {
      status: "FAILED",
      lastError: "Worker processing timed out; recovered for retry",
      nextRetryAt: now,
    },
  });

  const whereClause: any = {
    status: { in: ["PENDING", "FAILED"] },
    retryCount: { lt: 5 }, // maximum 5 retries
  };

  if (registrationId) {
    whereClause.registrationId = registrationId;
  } else {
    // Only fetch if nextRetryAt is null or in the past
    whereClause.OR = [
      { nextRetryAt: null },
      { nextRetryAt: { lte: now } },
    ];
  }

  const candidateItems = await prisma.emailOutbox.findMany({
    where: whereClause,
    take: registrationId ? 10 : 25,
    orderBy: { createdAt: "asc" },
  });

  // Always prioritise participant-facing emails (PARTICIPANT_ACK, SPOT_CONFIRMED) ahead of OWNER_NOTICE.
  const outboxItems = [...candidateItems].sort((a, b) => {
    const aRank = isParticipantPriorityEmail(a.emailType) ? 0 : 1;
    const bRank = isParticipantPriorityEmail(b.emailType) ? 0 : 1;
    if (aRank !== bRank) return aRank - bRank;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  let sentToday = 0;
  let sentThisMonth = 0;
  if (enforceQuota && outboxItems.length > 0) {
    [sentToday, sentThisMonth] = await Promise.all([
      prisma.emailOutbox.count({
        where: {
          status: "SENT",
          sentAt: { gte: utcDayStart },
        },
      }),
      prisma.emailOutbox.count({
        where: {
          status: "SENT",
          sentAt: { gte: utcMonthStart },
        },
      }),
    ]);
  }

  let dailyRemaining = enforceQuota ? Math.max(0, limits.dailyLimit - sentToday) : Number.MAX_SAFE_INTEGER;
  let monthlyRemaining = enforceQuota ? Math.max(0, limits.monthlyLimit - sentThisMonth) : Number.MAX_SAFE_INTEGER;
  let providerQuotaHit = false;

  let sent = 0;
  let failed = 0;
  let processed = 0;
  let deferredByQuota = 0;

  const deferItemForQuota = async (itemId: string, reason: string, nextRetryAt: Date) => {
    await prisma.emailOutbox.updateMany({
      where: {
        id: itemId,
        status: { in: ["PENDING", "FAILED", "PROCESSING"] },
      },
      data: {
        status: "PENDING",
        lastError: reason.slice(0, 500),
        nextRetryAt,
      },
    });
    deferredByQuota++;
  };

  const processSingleItem = async (item: (typeof outboxItems)[number]) => {
    // Duplicate-send prevention: atomically claim item with a 10-minute lease.
    const leaseExpiration = new Date(Date.now() + 10 * 60 * 1000);
    const claim = await prisma.emailOutbox.updateMany({
      where: {
        id: item.id,
        status: { in: ["PENDING", "FAILED"] },
      },
      data: {
        status: "PROCESSING",
        nextRetryAt: leaseExpiration,
      },
    });

    if (claim.count === 0) {
      return;
    }

    processed++;

    if (!resend) {
      await prisma.emailOutbox.update({
        where: { id: item.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          providerMessageId: `mock_${Date.now()}`,
          nextRetryAt: null,
        },
      });
      sent++;
      return;
    }

    try {
      const payload: any = item.payload;
      let emailContent: { subject: string; html: string; text: string };

      if (item.emailType === "PARTICIPANT_ACK") {
        emailContent = renderParticipantAckHtml(payload);
      } else if (item.emailType === "OWNER_NOTICE") {
        emailContent = renderOwnerNotificationHtml(payload);
      } else if (item.emailType === "SPOT_CONFIRMED") {
        emailContent = renderSpotConfirmedHtml(payload);
      } else if (item.emailType === "AMBASSADOR_WELCOME") {
        emailContent = renderAmbassadorWelcomeHtml(payload);
      } else {
        throw new Error(`Unknown email type: ${item.emailType}`);
      }

      const replyTo = getReplyToEmail();
      const res = await resend.emails.send(
        {
          from: getSenderEmail(),
          to: item.recipient,
          subject: emailContent.subject,
          html: emailContent.html,
          text: emailContent.text,
          ...(replyTo ? { replyTo } : {}),
        },
        {
          idempotencyKey: item.id,
        }
      );

      if (res.error) {
        const errStatus = (res.error as any)?.statusCode;
        const errMsg = res.error.message || "Resend API error";
        if (isProviderQuotaError(errMsg, typeof errStatus === "number" ? errStatus : undefined)) {
          providerQuotaHit = true;
          await deferItemForQuota(
            item.id,
            `Deferred cleanly after Resend quota response: ${errMsg}`,
            nextUtcDayStart
          );
          return;
        }
        throw new Error(errMsg);
      }

      await prisma.emailOutbox.update({
        where: { id: item.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          providerMessageId: res.data?.id || null,
          nextRetryAt: null,
        },
      });
      sent++;
    } catch (err: any) {
      const errorMessage = err instanceof Error ? err.message : "Unknown send error";
      const statusCode = typeof err?.statusCode === "number" ? err.statusCode : undefined;
      if (isProviderQuotaError(errorMessage, statusCode)) {
        providerQuotaHit = true;
        await deferItemForQuota(
          item.id,
          `Deferred cleanly after Resend quota response: ${errorMessage}`,
          nextUtcDayStart
        );
        return;
      }

      failed++;
      const nextRetryCount = item.retryCount + 1;
      // Exponential backoff: 1 min, 5 min, 15 min, 1 hour, 4 hours
      const backoffMinutes = [1, 5, 15, 60, 240][Math.min(nextRetryCount - 1, 4)];
      const nextRetryAt = new Date(Date.now() + backoffMinutes * 60 * 1000);

      await prisma.emailOutbox.update({
        where: { id: item.id },
        data: {
          status: "FAILED",
          retryCount: nextRetryCount,
          lastError: errorMessage.slice(0, 500),
          nextRetryAt,
        },
      });
      console.error(`Failed to send email outbox item ${item.id}:`, errorMessage);
    }
  };

  // Process in small concurrent batches (up to 3 at a time) while honouring Resend quotas and 8s serverless budget.
  for (let i = 0; i < outboxItems.length; i += 3) {
    if (Date.now() - startedAt > 8000 || providerQuotaHit) {
      break;
    }

    const slice = outboxItems.slice(i, i + 3);
    const dispatchable: (typeof outboxItems)[number][] = [];

    for (const item of slice) {
      if (enforceQuota) {
        if (monthlyRemaining <= 0) {
          await deferItemForQuota(
            item.id,
            `Deferred by monthly email quota (${limits.monthlyLimit}/month)`,
            nextUtcMonthStart
          );
          continue;
        }
        if (dailyRemaining <= 0) {
          await deferItemForQuota(
            item.id,
            `Deferred by daily email quota (${limits.dailyLimit}/day)`,
            nextUtcDayStart
          );
          continue;
        }
        if (
          !isParticipantPriorityEmail(item.emailType) &&
          (dailyRemaining <= limits.participantReserve ||
            monthlyRemaining <= limits.participantReserve)
        ) {
          await deferItemForQuota(
            item.id,
            `Deferred organiser alert to reserve final ${limits.participantReserve} quota slots for participant emails`,
            dailyRemaining <= limits.participantReserve ? nextUtcDayStart : nextUtcMonthStart
          );
          continue;
        }
        dailyRemaining--;
        monthlyRemaining--;
      }

      dispatchable.push(item);
    }

    if (dispatchable.length > 0) {
      await Promise.all(dispatchable.map((item) => processSingleItem(item)));
    }
  }

  return { processed, sent, failed, deferredByQuota };
}
