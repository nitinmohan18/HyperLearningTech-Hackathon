import { Resend } from "resend";
import { prisma } from "./prisma";
import { EVENT_DETAILS, EMAIL_QUOTA } from "./constants";
import { prizePoolMeta } from "../data/prizes";
import {
  getGmailFallbackConfig,
  sanitizeHeaderText,
  sendViaGmailSmtp,
  validateStrictEmailAddress,
} from "./gmail-fallback";

const DEFAULT_APP_URL = "https://hackathon.hyperlearningtech.in";
const PRIMARY_ADMIN_EMAIL = "admin@hyperlearningtech.in";
const DEFAULT_ADMIN_FALLBACK_CHAIN = [
  "admin@hyperlearningtech.in",
  "hyperlearningtech@gmail.com",
  "singhshivraj89969@gmail.com",
  "mohannitin494@gmail.com",
  "ramookachhee@gmail.com",
] as const;

export const EMAIL_BRAND_ASSETS = {
  bannerUrl: "https://hackathon.hyperlearningtech.in/email/hackathon-banner.png",
  bannerWidth: 600,
  bannerHeight: 174,
  bannerAlt: "HyperLearningTech Winter Hackathon '26 — Build. Prove. Earn.",
} as const;

export const COMMUNITY_LINKS = {
  whatsapp: "https://chat.whatsapp.com/GdDFUTaQfAV2Yns76O5bOC",
  instagram: "https://www.instagram.com/hyperlearningtech/?hl=en",
  linkedin: "https://www.linkedin.com/company/hyperlearningtech/?viewAsMember=true",
  x: "https://x.com/HLTechOfficial",
  website: "https://hackathon.hyperlearningtech.in",
  rulebook: "https://hackathon.hyperlearningtech.in/rules",
  supportEmail: "admin@hyperlearningtech.in",
  contactPhone: "+91 96856 17251",
  contactTel: "+919685617251",
} as const;

export const AUTHORITATIVE_SCHEDULE_SUMMARY = [
  {
    date: "25 Dec 2026",
    time: "Closes",
    detail: "Registration closes, roster locks & environment prep",
  },
  {
    date: "26 Dec 2026",
    time: "Before 9:00 PM IST",
    detail: "Organiser verification & GitHub inspection access check",
  },
  {
    date: "26 Dec 2026",
    time: "9:30 PM IST",
    detail: "Official final briefing on rules, rubric & support channels",
  },
  {
    date: "26–27 Dec 2026",
    time: "10:00 PM – 10:00 PM IST",
    detail: "24-hour online build sprint (hard freeze on 27 Dec, 10:00 PM IST)",
  },
] as const;

type ResendSendOverride = ((params: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  idempotencyKey?: string;
}) => Promise<{ data?: { id?: string } | null; error?: { message?: string; statusCode?: number } | null }>) | null;

let testResendSendOverride: ResendSendOverride = null;

/**
 * Registers a mock Resend dispatcher for automated testing only.
 */
export function setResendSendOverrideForTests(override: ResendSendOverride): void {
  testResendSendOverride = override;
}

export function getPublicEmailAppUrl(): string {
  const raw = (process.env.APP_URL || DEFAULT_APP_URL).trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"))
    ) {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // Fall back safely to authoritative HTTPS production origin
  }
  return DEFAULT_APP_URL;
}

export function resolveSafeInternalUrl(candidate: string | null | undefined, fallbackPath: string): string {
  const base = getPublicEmailAppUrl();
  const safeFallback = `${base}${fallbackPath.startsWith("/") ? fallbackPath : `/${fallbackPath}`}`;
  if (!candidate) return safeFallback;
  try {
    const parsed = new URL(candidate);
    const prodOrigin = new URL(DEFAULT_APP_URL).origin;
    if (parsed.origin === prodOrigin || parsed.origin === base) {
      return parsed.toString();
    }
  } catch {
    // Reject relative, javascript:, data:, or third-party URLs
  }
  return safeFallback;
}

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
  return sanitizeHeaderText(
    process.env.EMAIL_FROM || "HyperLearningTech <admin@hyperlearningtech.in>"
  );
}

export function getReplyToEmail(): string {
  const candidate = validateStrictEmailAddress(
    process.env.EMAIL_REPLY_TO || PRIMARY_ADMIN_EMAIL
  );
  return candidate || PRIMARY_ADMIN_EMAIL;
}

/**
 * Returns the single primary administrator recipient.
 * Excludes legacy Gmail aliases so normal operations deliver solely to admin@hyperlearningtech.in.
 */
export function getOrganizerEmails(): string[] {
  const configured =
    process.env.ORGANIZER_EMAIL ||
    process.env.ADMIN_ORGANIZER_EMAIL ||
    PRIMARY_ADMIN_EMAIL;

  const valid = configured
    .split(/[;,]/)
    .map((addr) => validateStrictEmailAddress(addr))
    .filter(
      (addr): addr is string =>
        addr !== null && addr !== "hyperlearningtech@gmail.com"
    );

  const primary = valid[0] || PRIMARY_ADMIN_EMAIL;
  return [primary];
}

export function getOwnerEmail(): string {
  return getOrganizerEmails()[0] || PRIMARY_ADMIN_EMAIL;
}

/**
 * Ordered administrator fallback chain used ONLY after a definitive recipient-specific
 * failure of a higher-priority administrator mailbox (never broadcast simultaneously).
 */
export function getAdminFallbackChain(): string[] {
  const primary = getOwnerEmail();
  const envChain = (process.env.ADMIN_FALLBACK_EMAILS || "").trim();
  const configuredFallbacks = envChain
    ? envChain
        .split(/[;,]/)
        .map((addr) => validateStrictEmailAddress(addr))
        .filter((addr): addr is string => addr !== null)
    : [...DEFAULT_ADMIN_FALLBACK_CHAIN];

  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const addr of [primary, ...configuredFallbacks]) {
    if (!seen.has(addr)) {
      seen.add(addr);
      ordered.push(addr);
    }
  }
  return ordered;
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

export function escapeHtml(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatTimestampIst(input?: string | Date | null): string {
  const date = input ? new Date(input) : new Date();
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(validDate);
  return `${formatted} IST`;
}

function renderScheduleRowsHtml(): string {
  return AUTHORITATIVE_SCHEDULE_SUMMARY.map(
    (item) => `
      <tr>
        <td style="padding:7px 10px;border-bottom:1px solid #EAE0D2;font-family:Arial,Helvetica,sans-serif;font-size:12.5px;line-height:1.45;color:#1F1610;font-weight:bold;white-space:nowrap;vertical-align:top;background-color:#FFFFFF;">${escapeHtml(item.date)}</td>
        <td style="padding:7px 10px;border-bottom:1px solid #EAE0D2;font-family:Arial,Helvetica,sans-serif;font-size:12.5px;line-height:1.45;color:#7B5324;font-weight:bold;white-space:nowrap;vertical-align:top;background-color:#FFFFFF;">${escapeHtml(item.time)}</td>
        <td style="padding:7px 10px;border-bottom:1px solid #EAE0D2;font-family:Arial,Helvetica,sans-serif;font-size:12.5px;line-height:1.45;color:#46372B;vertical-align:top;background-color:#FFFFFF;">${escapeHtml(item.detail)}</td>
      </tr>`
  ).join("");
}

function renderCommunityFooterHtml(): string {
  const badgeStyle =
    "display:inline-block;margin:4px 4px;padding:7px 13px;background-color:#261A12;border:1px solid #C89F6D;border-radius:6px;color:#F8E7CF;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;text-decoration:none;";

  return `
    <tr>
      <td bgcolor="#F7F1E7" style="background-color:#F7F1E7;padding:24px 28px;border-top:2px solid #D9C2A3;text-align:center;">
        <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;letter-spacing:0.06em;text-transform:uppercase;color:#3D2918;">
          Join Our Community &amp; Follow Us
        </p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 14px auto;">
          <tr>
            <td align="center" style="padding:0;">
              <a href="${escapeHtml(COMMUNITY_LINKS.whatsapp)}" target="_blank" style="${badgeStyle}">WhatsApp Community</a>
              <a href="${escapeHtml(COMMUNITY_LINKS.instagram)}" target="_blank" style="${badgeStyle}">Instagram</a>
              <a href="${escapeHtml(COMMUNITY_LINKS.linkedin)}" target="_blank" style="${badgeStyle}">LinkedIn</a>
              <a href="${escapeHtml(COMMUNITY_LINKS.x)}" target="_blank" style="${badgeStyle}">X</a>
              <a href="${escapeHtml(COMMUNITY_LINKS.website)}" target="_blank" style="${badgeStyle}">Official Website</a>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:12.5px;line-height:1.6;color:#4A3A2D;">
          Website: <a href="${escapeHtml(COMMUNITY_LINKS.website)}" target="_blank" style="color:#7B5324;text-decoration:underline;font-weight:bold;">hackathon.hyperlearningtech.in</a>
          &nbsp;&middot;&nbsp;
          Support: <a href="mailto:${escapeHtml(COMMUNITY_LINKS.supportEmail)}" style="color:#7B5324;text-decoration:underline;font-weight:bold;">${escapeHtml(COMMUNITY_LINKS.supportEmail)}</a>
        </p>
        <p style="margin:0 0 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:12.5px;line-height:1.6;color:#4A3A2D;">
          Contact: <a href="tel:${escapeHtml(COMMUNITY_LINKS.contactTel)}" style="color:#1F1610;text-decoration:none;font-weight:bold;">${escapeHtml(COMMUNITY_LINKS.contactPhone)}</a>
        </p>
        <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11.5px;line-height:1.5;color:#6E5D4E;">
          &copy; 2026 HyperLearningTech. All rights reserved.
        </p>
      </td>
    </tr>
  `;
}

function renderAdminFooterHtml(dashboardUrl: string): string {
  return `
    <tr>
      <td bgcolor="#F7F1E7" style="background-color:#F7F1E7;padding:18px 28px;border-top:2px solid #D9C2A3;text-align:center;">
        <p style="margin:0 0 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#4A3A2D;">
          Internal Organiser Notification &middot; <a href="${escapeHtml(dashboardUrl)}" target="_blank" style="color:#7B5324;font-weight:bold;text-decoration:underline;">Admin Console</a> &middot; Reply-To: <a href="mailto:${escapeHtml(COMMUNITY_LINKS.supportEmail)}" style="color:#7B5324;text-decoration:underline;">${escapeHtml(COMMUNITY_LINKS.supportEmail)}</a>
        </p>
        <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.5;color:#6E5D4E;">
          &copy; 2026 HyperLearningTech. All rights reserved.
        </p>
      </td>
    </tr>
  `;
}

function wrapBrandedEmailLayout(options: {
  preheader: string;
  eyebrow: string;
  heading: string;
  statusPillText: string;
  statusPillBg: string;
  statusPillColor: string;
  bodyHtml: string;
  isAdminEmail?: boolean;
  adminDashboardUrl?: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="color-scheme" content="light only" />
  <meta name="supported-color-schemes" content="light" />
  <title>${escapeHtml(options.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#ECE5DA;color:#1F1610;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#ECE5DA;">
    ${escapeHtml(options.preheader)}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ECE5DA" style="background-color:#ECE5DA;width:100%;margin:0;padding:0;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <!--[if mso]>
        <table role="presentation" align="center" border="0" cellspacing="0" cellpadding="0" width="600">
        <tr><td align="center" valign="top" width="600">
        <![endif]-->
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="width:100%;max-width:600px;margin:0 auto;background-color:#FFFFFF;border:1px solid #D9C8B2;border-radius:10px;overflow:hidden;">
          <!-- Official Static CDN Banner Header (1920x557 -> 600x174 ratio preserved) -->
          <tr>
            <td align="center" bgcolor="#18110C" style="background-color:#18110C;padding:0;margin:0;line-height:0;border-bottom:3px solid #C89F6D;">
              <a href="${escapeHtml(COMMUNITY_LINKS.website)}" target="_blank" style="text-decoration:none;display:block;">
                <img src="${EMAIL_BRAND_ASSETS.bannerUrl}" alt="${escapeHtml(EMAIL_BRAND_ASSETS.bannerAlt)}" width="${EMAIL_BRAND_ASSETS.bannerWidth}" height="${EMAIL_BRAND_ASSETS.bannerHeight}" border="0" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;background-color:#18110C;color:#F5E6D3;font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:bold;text-align:center;" />
              </a>
            </td>
          </tr>
          <!-- Status Heading Directly Beneath Banner -->
          <tr>
            <td bgcolor="#FBF8F3" style="background-color:#FBF8F3;padding:22px 28px 18px 28px;border-bottom:1px solid #E8DAC6;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td align="left" style="padding:0 0 10px 0;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:4px;background-color:${options.statusPillBg};color:${options.statusPillColor};font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;">
                      ${escapeHtml(options.statusPillText)}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td align="left" style="padding:0;">
                    <p style="margin:0 0 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;letter-spacing:0.12em;text-transform:uppercase;color:#8A5E2B;">
                      ${escapeHtml(options.eyebrow)}
                    </p>
                    <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;font-weight:bold;color:#1F1610;">
                      ${escapeHtml(options.heading)}
                    </h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Main Body -->
          <tr>
            <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:24px 28px;font-family:Arial,Helvetica,sans-serif;font-size:14.5px;line-height:1.6;color:#2B2118;">
              ${options.bodyHtml}
            </td>
          </tr>
          <!-- Footer -->
          ${
            options.isAdminEmail
              ? renderAdminFooterHtml(options.adminDashboardUrl || `${getPublicEmailAppUrl()}/admin/registrations`)
              : renderCommunityFooterHtml()
          }
        </table>
        <!--[if mso]>
        </td></tr></table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderKeyValueRowHtml(label: string, valueHtml: string, isLast = false): string {
  const borderStyle = isLast ? "" : "border-bottom:1px solid #EAE0D2;";
  return `
    <tr>
      <td width="40%" style="padding:9px 12px;${borderStyle}font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:#5D4B3B;font-weight:bold;vertical-align:top;background-color:#FBF8F3;">
        ${escapeHtml(label)}
      </td>
      <td width="60%" style="padding:9px 12px;${borderStyle}font-family:Arial,Helvetica,sans-serif;font-size:13.5px;line-height:1.45;color:#1F1610;vertical-align:top;background-color:#FBF8F3;word-break:break-word;">
        ${valueHtml}
      </td>
    </tr>
  `;
}

function renderPrimaryCtaButtonHtml(href: string, label: string): string {
  return `
    <a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:12px 22px;background-color:#1F150E;border:1px solid #C89F6D;border-radius:6px;color:#F8E7CF;font-family:Arial,Helvetica,sans-serif;font-size:13.5px;font-weight:bold;text-decoration:none;margin:4px 6px 4px 0;">
      ${escapeHtml(label)}
    </a>
  `;
}

function renderSecondaryCtaButtonHtml(href: string, label: string): string {
  return `
    <a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:11px 20px;background-color:#FFFFFF;border:2px solid #8A5E2B;border-radius:6px;color:#1F1610;font-family:Arial,Helvetica,sans-serif;font-size:13.5px;font-weight:bold;text-decoration:none;margin:4px 6px 4px 0;">
      ${escapeHtml(label)}
    </a>
  `;
}

function formatDiscountDescription(payload: {
  discountFormatted?: string | null;
  couponCode?: string | null;
  referralCode?: string | null;
}): string {
  const discount = payload.discountFormatted?.trim();
  const coupon = payload.couponCode?.trim();
  const ref = payload.referralCode?.trim();
  if (coupon && ref && discount) {
    return `${discount} saved via Coupon (${coupon}) — Referral (${ref}) attributed`;
  }
  if (coupon && discount) {
    return `Coupon Discount (${coupon}) — ${discount} saved`;
  }
  if (ref && discount) {
    return `Referral Discount (${ref}) — ${discount} OFF (10% OFF)`;
  }
  return "None";
}

function communityFooterPlainText(): string {
  return [
    "---",
    "Join Our Community & Follow Us",
    `WhatsApp Community: ${COMMUNITY_LINKS.whatsapp}`,
    `Instagram: ${COMMUNITY_LINKS.instagram}`,
    `LinkedIn: ${COMMUNITY_LINKS.linkedin}`,
    `X: ${COMMUNITY_LINKS.x}`,
    `Website: ${COMMUNITY_LINKS.website}`,
    `Support: ${COMMUNITY_LINKS.supportEmail}`,
    `Contact: ${COMMUNITY_LINKS.contactPhone}`,
    "© 2026 HyperLearningTech. All rights reserved.",
  ].join("\n");
}

/**
 * Template A: Participant — Registration Received (Payment Verification Pending)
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
  proposalUploaded?: boolean;
  proposalFileName?: string | null;
}): { subject: string; html: string; text: string } {
  const safeRegNumber = escapeHtml(payload.registrationNumber);
  const safeType = escapeHtml(payload.type);
  const safeTeamName = escapeHtml(payload.teamName || "Individual Entry");
  const safeLeaderName = escapeHtml(payload.leaderName);
  const safeOrigFee = escapeHtml(payload.originalFeeFormatted || EVENT_DETAILS.squadFeeFormatted);
  const safeFinalFee = escapeHtml(payload.feeFormatted);
  const discountText = formatDiscountDescription(payload);
  const safeTxRef = payload.transactionReference
    ? `<span style="font-family:'Courier New',Courier,monospace;font-weight:bold;color:#1F1610;">${escapeHtml(payload.transactionReference)}</span> <span style="color:#8A5E2B;font-weight:bold;">(Unverified)</span>`
    : `<span style="color:#8A5E2B;font-weight:bold;">Pending UTR submission</span>`;
  const proposalStatus = payload.proposalUploaded || payload.proposalFileName
    ? `Uploaded (${escapeHtml(payload.proposalFileName || "Proposal attached")})`
    : "Not uploaded (Optional)";

  const subject = `Registration Received [${payload.registrationNumber}] — ${EVENT_DETAILS.name}`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;color:#2B2118;">Hello <strong>${safeLeaderName}</strong>,</p>
    <p style="margin:0 0 18px 0;color:#2B2118;">
      Thank you for submitting your registration for <strong>${escapeHtml(EVENT_DETAILS.name)}</strong> (${escapeHtml(EVENT_DETAILS.dates)}). Your entry has been recorded and queued for manual UPI payment verification.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFF8EB" style="background-color:#FFF8EB;border:1px solid #DFBA84;border-left:4px solid #A66E27;border-radius:6px;margin:0 0 20px 0;">
      <tr>
        <td style="padding:14px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13.5px;line-height:1.55;color:#422B12;">
          <strong>Payment Verification Pending:</strong> Participation is <strong>not confirmed yet</strong>. Our verification team will inspect your submitted UPI reference (<span style="font-family:'Courier New',Courier,monospace;">${escapeHtml(payload.transactionReference || "Unverified")}</span>) and send an official <em>Participation Confirmed</em> email once verified.
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FBF8F3" style="background-color:#FBF8F3;border:1px solid #E4D4BE;border-radius:8px;overflow:hidden;margin:0 0 22px 0;">
      ${renderKeyValueRowHtml("Registration ID", `<span style="font-family:'Courier New',Courier,monospace;font-weight:bold;color:#7B5324;">${safeRegNumber}</span>`)}
      ${renderKeyValueRowHtml("Team & Format", `<strong>${safeTeamName}</strong> (${safeType})`)}
      ${renderKeyValueRowHtml("Original Entry Fee", safeOrigFee)}
      ${renderKeyValueRowHtml("Applied Discount", escapeHtml(discountText))}
      ${renderKeyValueRowHtml("Final Payable Amount", `<strong style="font-size:15px;color:#1F1610;">${safeFinalFee}</strong>`)}
      ${renderKeyValueRowHtml("Submitted UPI Reference", safeTxRef)}
      ${renderKeyValueRowHtml("Proposal Status", proposalStatus, true)}
    </table>

    <p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;letter-spacing:0.06em;text-transform:uppercase;color:#7B5324;">
      Event Schedule Highlights
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="border:1px solid #E4D4BE;border-radius:8px;overflow:hidden;margin:0 0 22px 0;">
      ${renderScheduleRowsHtml()}
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px 0;">
      <tr>
        <td align="left">
          ${renderPrimaryCtaButtonHtml(COMMUNITY_LINKS.whatsapp, "Join Official WhatsApp Community")}
          ${renderSecondaryCtaButtonHtml(COMMUNITY_LINKS.website, "Visit Official Website")}
        </td>
      </tr>
    </table>

    <p style="margin:0;font-size:12.5px;color:#665546;">
      Need help? Reply to this email or write to <a href="mailto:${escapeHtml(COMMUNITY_LINKS.supportEmail)}" style="color:#7B5324;font-weight:bold;">${escapeHtml(COMMUNITY_LINKS.supportEmail)}</a> with your Registration ID <strong>${safeRegNumber}</strong>.
    </p>
  `;

  const html = wrapBrandedEmailLayout({
    preheader: `Registration ${payload.registrationNumber} received — Payment verification pending.`,
    eyebrow: "Registration Acknowledgment",
    heading: "Registration Received",
    statusPillText: "Payment Verification Pending",
    statusPillBg: "#F3E3C8",
    statusPillColor: "#6B4112",
    bodyHtml,
  });

  const text = [
    `Registration Received — ${EVENT_DETAILS.name}`,
    `Status: PAYMENT VERIFICATION PENDING (Your spot is not confirmed until payment is verified.)`,
    "",
    `Hello ${payload.leaderName},`,
    `Thank you for registering for ${EVENT_DETAILS.name} (${EVENT_DETAILS.dates}).`,
    "",
    `Registration ID: ${payload.registrationNumber}`,
    `Team Name & Format: ${payload.teamName || "Individual Entry"} (${payload.type})`,
    `Original Fee: ${payload.originalFeeFormatted || EVENT_DETAILS.squadFeeFormatted}`,
    `Applied Discount: ${discountText}`,
    `Final Payable Amount: ${payload.feeFormatted}`,
    `Submitted UPI Reference: ${payload.transactionReference || "Not provided"} (Unverified — Pending Manual Review)`,
    `Proposal Status: ${payload.proposalUploaded || payload.proposalFileName ? `Uploaded (${payload.proposalFileName || "Proposal attached"})` : "Not uploaded (Optional)"}`,
    "",
    "Event Schedule:",
    ...AUTHORITATIVE_SCHEDULE_SUMMARY.map((s) => `- ${s.date} (${s.time}): ${s.detail}`),
    "",
    `WhatsApp Community: ${COMMUNITY_LINKS.whatsapp}`,
    `Official Website: ${COMMUNITY_LINKS.website}`,
    "",
    communityFooterPlainText(),
  ].join("\n");

  return { subject, html, text };
}

/**
 * Template B: Participant — Participation Confirmed (After Payment Verification)
 */
export function renderSpotConfirmedHtml(payload: {
  registrationNumber: string;
  type: string;
  teamName?: string | null;
  leaderName: string;
  feeFormatted?: string | null;
  transactionReference?: string | null;
}): { subject: string; html: string; text: string } {
  const safeRegNumber = escapeHtml(payload.registrationNumber);
  const safeType = escapeHtml(payload.type);
  const safeTeamName = escapeHtml(payload.teamName || "Individual Entry");
  const safeLeaderName = escapeHtml(payload.leaderName);
  const verifiedAmount = payload.feeFormatted?.trim() || "Verified Paid Entry";
  const safeVerifiedAmount = escapeHtml(verifiedAmount);
  const subject = `Participation Confirmed! [${payload.registrationNumber}] — ${EVENT_DETAILS.name}`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;color:#2B2118;">Congratulations <strong>${safeLeaderName}</strong>,</p>
    <p style="margin:0 0 18px 0;color:#2B2118;">
      Your UPI payment has been verified and your participation in <strong>${escapeHtml(EVENT_DETAILS.name)}</strong> (${escapeHtml(EVENT_DETAILS.dates)}) is now <strong>officially confirmed</strong>! Compete for our <strong>${escapeHtml(prizePoolMeta.totalCash)}</strong> guaranteed cash prize pool across ${escapeHtml(prizePoolMeta.positions)}.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FBF8F3" style="background-color:#FBF8F3;border:1px solid #E4D4BE;border-radius:8px;overflow:hidden;margin:0 0 22px 0;">
      ${renderKeyValueRowHtml("Registration ID", `<span style="font-family:'Courier New',Courier,monospace;font-weight:bold;color:#7B5324;">${safeRegNumber}</span>`)}
      ${renderKeyValueRowHtml("Team & Format", `<strong>${safeTeamName}</strong> (${safeType})`)}
      ${renderKeyValueRowHtml("Verified Payment Amount", `<strong>${safeVerifiedAmount}</strong>${payload.transactionReference ? ` <span style="font-size:12px;color:#5D4B3B;">(UTR: ${escapeHtml(payload.transactionReference)})</span>` : ""}`)}
      ${renderKeyValueRowHtml("Participation Status", `<strong style="color:#166534;">CONFIRMED</strong>`, true)}
    </table>

    <p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;letter-spacing:0.06em;text-transform:uppercase;color:#7B5324;">
      Event Schedule &amp; Next Steps
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="border:1px solid #E4D4BE;border-radius:8px;overflow:hidden;margin:0 0 20px 0;">
      ${renderScheduleRowsHtml()}
    </table>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FBF8F3" style="background-color:#FBF8F3;border:1px solid #E4D4BE;border-radius:8px;margin:0 0 22px 0;">
      <tr>
        <td style="padding:16px 18px;font-family:Arial,Helvetica,sans-serif;font-size:13.5px;line-height:1.65;color:#2B2118;">
          <p style="margin:0 0 8px 0;font-weight:bold;color:#1F1610;">Rulebook &amp; GitHub Preparation Guidelines</p>
          <ul style="margin:0;padding-left:18px;color:#46372B;">
            <li style="margin-bottom:6px;">Read the <a href="${escapeHtml(COMMUNITY_LINKS.rulebook)}" target="_blank" style="color:#7B5324;font-weight:bold;text-decoration:underline;">Official Rulebook</a> carefully before kickoff.</li>
            <li style="margin-bottom:6px;">Wait for organiser repository instructions on <strong>26 Dec 2026</strong>, grant access to the official inspection account before <strong>9:00 PM IST</strong>, and commit your initial <code>README.md</code> at kickoff (<strong>10:00 PM IST</strong>) prior to writing code.</li>
            <li>Keep all commits authentic, disclose permitted AI/open-source tooling honestly, and ensure your final repository &amp; updated <code>README.md</code> are frozen cleanly by <strong>27 Dec, 10:00 PM IST</strong>.</li>
          </ul>
        </td>
      </tr>
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px 0;">
      <tr>
        <td align="left">
          ${renderPrimaryCtaButtonHtml(COMMUNITY_LINKS.whatsapp, "Join Participant WhatsApp Community")}
          ${renderSecondaryCtaButtonHtml(COMMUNITY_LINKS.rulebook, "Read Official Rulebook")}
        </td>
      </tr>
    </table>
  `;

  const html = wrapBrandedEmailLayout({
    preheader: `Spot Confirmed for ${payload.teamName || payload.registrationNumber}! Read your GitHub & kickoff prep.`,
    eyebrow: "Official Spot Confirmation",
    heading: "Participation Confirmed",
    statusPillText: "Verified & Confirmed",
    statusPillBg: "#DCFCE7",
    statusPillColor: "#166534",
    bodyHtml,
  });

  const text = [
    `Participation Confirmed! — ${EVENT_DETAILS.name}`,
    "",
    `Congratulations ${payload.leaderName},`,
    `Your payment has been verified and your spot for ${EVENT_DETAILS.name} (${EVENT_DETAILS.dates}) is officially CONFIRMED.`,
    `Prize Pool: ${prizePoolMeta.totalCash} across ${prizePoolMeta.positions}.`,
    "",
    `Registration ID: ${payload.registrationNumber}`,
    `Team Name & Format: ${payload.teamName || "Individual Entry"} (${payload.type})`,
    `Verified Payment Amount: ${verifiedAmount}`,
    `Participation Status: CONFIRMED`,
    "",
    "Event Schedule & Next Steps:",
    ...AUTHORITATIVE_SCHEDULE_SUMMARY.map((s) => `- ${s.date} (${s.time}): ${s.detail}`),
    "",
    "Rulebook & GitHub Preparation:",
    `- Review the Official Rulebook: ${COMMUNITY_LINKS.rulebook}`,
    "- Configure repository inspection access before 9:00 PM IST on 26 Dec 2026.",
    "- Commit your initial README.md at kickoff (26 Dec, 10:00 PM IST) and adhere to the hard freeze at 27 Dec, 10:00 PM IST.",
    "",
    `Join WhatsApp Community: ${COMMUNITY_LINKS.whatsapp}`,
    "",
    communityFooterPlainText(),
  ].join("\n");

  return { subject, html, text };
}

/**
 * Template C: Campus Ambassador — Welcome & Referral Activation
 * Never discloses private commission arrangements.
 */
export function renderAmbassadorWelcomeHtml(payload: {
  ambassadorName: string;
  referralCode: string;
  registrationUrl?: string;
}): { subject: string; html: string; text: string } {
  const cleanCode = payload.referralCode.trim().toUpperCase();
  const canonicalUrl = `${DEFAULT_APP_URL}/register?ref=${encodeURIComponent(cleanCode)}`;
  const trustedUrl =
    payload.registrationUrl && payload.registrationUrl.includes(`/register?ref=`)
      ? resolveSafeInternalUrl(payload.registrationUrl, `/register?ref=${encodeURIComponent(cleanCode)}`)
      : canonicalUrl;

  const safeName = escapeHtml(payload.ambassadorName);
  const safeCode = escapeHtml(cleanCode);
  const safeUrl = escapeHtml(trustedUrl);

  const promoMessage =
    `Build in 24 Hours at ${EVENT_DETAILS.name} (${EVENT_DETAILS.dates}) — ` +
    `${prizePoolMeta.totalCash} guaranteed cash prize pool across ${prizePoolMeta.positions}! ` +
    `Use my Campus Ambassador referral link for an instant 10% OFF (₹200 → ₹180): ${trustedUrl} ` +
    `(Referral code: ${cleanCode})`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(promoMessage)}`;

  const subject = `Campus Ambassador Activated [${cleanCode}] — ${EVENT_DETAILS.name}`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;color:#2B2118;">Congratulations <strong>${safeName}</strong>,</p>
    <p style="margin:0 0 18px 0;color:#2B2118;">
      You are now officially an active <strong>Campus Ambassador</strong> for <strong>${escapeHtml(EVENT_DETAILS.name)}</strong> (${escapeHtml(EVENT_DETAILS.dates)})! Your unique referral code and personalised registration link are ready to share immediately.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FBF8F3" style="background-color:#FBF8F3;border:1px solid #DFBA84;border-radius:8px;overflow:hidden;margin:0 0 20px 0;">
      ${renderKeyValueRowHtml("Active Referral Code", `<span style="font-family:'Courier New',Courier,monospace;font-size:16px;font-weight:bold;color:#7B5324;letter-spacing:0.06em;">${safeCode}</span>`)}
      ${renderKeyValueRowHtml("Participant Discount", `<strong style="color:#166534;">Instant 10% OFF (₹200 &rarr; ₹180)</strong>`)}
      ${renderKeyValueRowHtml(
        "Shareable Registration URL",
        `<a href="${safeUrl}" target="_blank" style="font-family:'Courier New',Courier,monospace;font-size:12.5px;font-weight:bold;color:#7B5324;text-decoration:underline;word-break:break-all;">${safeUrl}</a>`,
        true
      )}
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;">
      <tr>
        <td align="left">
          ${renderPrimaryCtaButtonHtml(trustedUrl, "Open Referral Registration Link")}
          ${renderSecondaryCtaButtonHtml(whatsappShareUrl, "Share on WhatsApp")}
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border:1px dashed #C89F6D;border-radius:8px;margin:0 0 20px 0;">
      <tr>
        <td style="padding:15px 18px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#2B2118;">
          <p style="margin:0 0 6px 0;font-size:11.5px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:#8A5E2B;">
            Ready-to-Share Promotional Message
          </p>
          <p style="margin:0;color:#46372B;">${escapeHtml(promoMessage)}</p>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FBF8F3" style="background-color:#FBF8F3;border:1px solid #E4D4BE;border-radius:8px;margin:0 0 8px 0;">
      <tr>
        <td style="padding:16px 18px;font-family:Arial,Helvetica,sans-serif;font-size:13.5px;line-height:1.65;color:#2B2118;">
          <p style="margin:0 0 8px 0;font-weight:bold;color:#1F1610;">Ambassador Guidelines &amp; Support</p>
          <ul style="margin:0;padding-left:18px;color:#46372B;">
            <li style="margin-bottom:6px;">Share your <span style="font-family:'Courier New',Courier,monospace;">/register?ref=${safeCode}</span> URL directly across college groups, WhatsApp, Telegram, Discord, LinkedIn, and Instagram Stories.</li>
            <li style="margin-bottom:6px;"><strong>Never collect registration fees personally.</strong> Every team must register and complete UPI payment exclusively on <a href="${safeUrl}" target="_blank" style="color:#7B5324;font-weight:bold;">hackathon.hyperlearningtech.in/register</a>.</li>
            <li style="margin-bottom:6px;">Referrals are attributed automatically when teams use your link or enter <strong>${safeCode}</strong> at checkout (self-referrals are not eligible).</li>
            <li>Keep outreach accurate and respectful; questions or support requests can be sent anytime to <a href="mailto:${escapeHtml(COMMUNITY_LINKS.supportEmail)}" style="color:#7B5324;font-weight:bold;">${escapeHtml(COMMUNITY_LINKS.supportEmail)}</a>.</li>
          </ul>
        </td>
      </tr>
    </table>
  `;

  const html = wrapBrandedEmailLayout({
    preheader: `Welcome! Your active Campus Ambassador code ${cleanCode} gives teams 10% OFF.`,
    eyebrow: "Campus Ambassador Program",
    heading: "Welcome & Referral Activated",
    statusPillText: "Ambassador Profile Active",
    statusPillBg: "#DCFCE7",
    statusPillColor: "#166534",
    bodyHtml,
  });

  const text = [
    `Campus Ambassador Activated — ${EVENT_DETAILS.name}`,
    "",
    `Congratulations ${payload.ambassadorName},`,
    `Your Campus Ambassador referral code is active for ${EVENT_DETAILS.name} (${EVENT_DETAILS.dates}).`,
    "",
    `Active Referral Code: ${cleanCode}`,
    `Participant Benefit: Instant 10% OFF (₹200 -> ₹180)`,
    `Complete Participant Registration URL: ${trustedUrl}`,
    "",
    "Ready-to-Share Promotional Message:",
    promoMessage,
    "",
    `Share directly on WhatsApp: ${whatsappShareUrl}`,
    "",
    "Ambassador Guidelines:",
    "- Never collect registration fees personally; all teams must register & pay directly on hackathon.hyperlearningtech.in/register.",
    "- Attributions are tracked automatically when teams apply via your link or code (self-referrals are excluded).",
    `- Need assistance? Email ${COMMUNITY_LINKS.supportEmail} or call ${COMMUNITY_LINKS.contactPhone}.`,
    "",
    communityFooterPlainText(),
  ].join("\n");

  return { subject, html, text };
}

/**
 * Template D: Admin — New Participant Registration Notification (supports PII-minimized fallback mode)
 */
export function renderOwnerNotificationHtml(
  payload: {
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
  },
  options: { minimized?: boolean } = {}
): { subject: string; html: string; text: string } {
  const minimized = Boolean(options.minimized);
  const safeRegNumber = escapeHtml(payload.registrationNumber);
  const safeTeamName = escapeHtml(payload.teamName || "Individual Entry");
  const safeType = escapeHtml(payload.type);
  const submittedIst = formatTimestampIst(payload.submittedAt);
  const discountSummary = formatDiscountDescription(payload);
  const safeDashboardUrl = resolveSafeInternalUrl(payload.adminUrl, "/admin/registrations");
  const participantCount = Array.isArray(payload.participants) ? payload.participants.length : 0;

  const subject = minimized
    ? `[Admin Alert - Fallback] New Registration ${payload.registrationNumber} (${payload.feeFormatted})`
    : `[Admin] New Registration: ${payload.registrationNumber} — ${payload.teamName || payload.type} (${payload.feeFormatted})`;

  const rawUtr = payload.transactionReference || "Not provided";
  const displayUtr = minimized && rawUtr.length > 6
    ? `****${rawUtr.slice(-4)}`
    : rawUtr;

  const participantsSectionHtml = minimized
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFF8EB" style="background-color:#FFF8EB;border:1px solid #DFBA84;border-radius:6px;margin:0 0 20px 0;">
        <tr>
          <td style="padding:12px 14px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#422B12;">
            <strong>Privacy-Minimised Fallback Notice:</strong> Detailed participant PII is withheld in fallback routing (${participantCount} squad member${participantCount === 1 ? "" : "s"}). Review full dossier inside the authenticated Admin Dashboard.
          </td>
        </tr>
      </table>
    `
    : `
      <p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12.5px;font-weight:bold;letter-spacing:0.06em;text-transform:uppercase;color:#7B5324;">
        Participant Roster (${participantCount})
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="border:1px solid #E4D4BE;border-radius:8px;overflow:hidden;margin:0 0 20px 0;">
        <tr>
          <th align="left" style="padding:8px 10px;background-color:#261A12;color:#F8E7CF;font-family:Arial,Helvetica,sans-serif;font-size:11.5px;">Role &amp; Name</th>
          <th align="left" style="padding:8px 10px;background-color:#261A12;color:#F8E7CF;font-family:Arial,Helvetica,sans-serif;font-size:11.5px;">Contact &amp; College</th>
          <th align="left" style="padding:8px 10px;background-color:#261A12;color:#F8E7CF;font-family:Arial,Helvetica,sans-serif;font-size:11.5px;">GitHub</th>
        </tr>
        ${(payload.participants || [])
          .map(
            (p) => `
          <tr>
            <td style="padding:8px 10px;border-bottom:1px solid #EAE0D2;font-family:Arial,Helvetica,sans-serif;font-size:12.5px;color:#1F1610;vertical-align:top;">
              <strong>${escapeHtml(p.fullName)}</strong><br/>
              <span style="font-size:11px;color:#7B5324;font-weight:bold;">${escapeHtml(p.role)}</span>
            </td>
            <td style="padding:8px 10px;border-bottom:1px solid #EAE0D2;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#3E3125;vertical-align:top;word-break:break-word;">
              ${escapeHtml(p.email)}<br/>
              ${escapeHtml(p.phone)}<br/>
              <span style="color:#665546;">${escapeHtml(p.college)}</span>
            </td>
            <td style="padding:8px 10px;border-bottom:1px solid #EAE0D2;font-family:'Courier New',Courier,monospace;font-size:12px;color:#1F1610;vertical-align:top;">
              ${p.githubUsername ? `@${escapeHtml(p.githubUsername)}` : "<span style='color:#7C6B5A;'>Not provided</span>"}
            </td>
          </tr>`
          )
          .join("")}
      </table>
    `;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;color:#2B2118;">
      A new participant registration has been submitted and requires payment &amp; roster verification.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FBF8F3" style="background-color:#FBF8F3;border:1px solid #E4D4BE;border-radius:8px;overflow:hidden;margin:0 0 20px 0;">
      ${renderKeyValueRowHtml("Registration ID", `<span style="font-family:'Courier New',Courier,monospace;font-weight:bold;color:#7B5324;">${safeRegNumber}</span>`)}
      ${renderKeyValueRowHtml("Team & Format", `<strong>${safeTeamName}</strong> (${safeType})`)}
      ${renderKeyValueRowHtml("Submitted At (IST)", escapeHtml(submittedIst))}
      ${renderKeyValueRowHtml("Original Fee", escapeHtml(payload.originalFeeFormatted || EVENT_DETAILS.squadFeeFormatted))}
      ${renderKeyValueRowHtml("Discount & Codes", escapeHtml(discountSummary))}
      ${renderKeyValueRowHtml("Expected Payment", `<strong style="font-size:15px;">${escapeHtml(payload.feeFormatted)}</strong>`)}
      ${renderKeyValueRowHtml("UPI Reference & Status", `<span style="font-family:'Courier New',Courier,monospace;font-weight:bold;">${escapeHtml(displayUtr)}</span> &middot; <span style="color:#8A5E2B;font-weight:bold;">PENDING VERIFICATION</span>`)}
      ${renderKeyValueRowHtml("Proposal Status", payload.proposalFileName ? (minimized ? "Uploaded (Inspect in Admin)" : `Uploaded (${escapeHtml(payload.proposalFileName)})`) : "No proposal uploaded at registration", true)}
    </table>

    ${participantsSectionHtml}

    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="left">
          ${renderPrimaryCtaButtonHtml(safeDashboardUrl, "Open Secure Admin Dashboard")}
        </td>
      </tr>
    </table>
  `;

  const html = wrapBrandedEmailLayout({
    preheader: `New Registration ${payload.registrationNumber} — ${payload.feeFormatted} pending review.`,
    eyebrow: "Organiser Operations Alert",
    heading: "New Participant Registration",
    statusPillText: "Action Required · Verify Payment",
    statusPillBg: "#F3E3C8",
    statusPillColor: "#6B4112",
    bodyHtml,
    isAdminEmail: true,
    adminDashboardUrl: safeDashboardUrl,
  });

  const text = [
    `NEW PARTICIPANT REGISTRATION — ${EVENT_DETAILS.name}`,
    "",
    `Registration ID: ${payload.registrationNumber}`,
    `Team & Format: ${payload.teamName || "Individual Entry"} (${payload.type})`,
    `Submitted At (IST): ${submittedIst}`,
    `Original Fee: ${payload.originalFeeFormatted || EVENT_DETAILS.squadFeeFormatted}`,
    `Discount: ${discountSummary}`,
    `Expected Payment: ${payload.feeFormatted}`,
    `UPI Reference: ${displayUtr} (Status: PENDING VERIFICATION)`,
    `Proposal Status: ${payload.proposalFileName ? (minimized ? "Uploaded" : `Uploaded (${payload.proposalFileName})`) : "No proposal uploaded at registration"}`,
    ...(minimized
      ? ["", `Participants: ${participantCount} member(s) — details withheld in fallback alert.`]
      : [
          "",
          "Participants:",
          ...(payload.participants || []).map(
            (p) => `- ${p.role}: ${p.fullName} | ${p.email} | ${p.phone} | ${p.college} | ${p.githubUsername ? `@${p.githubUsername}` : "No GitHub"}`
          ),
        ]),
    "",
    `Admin Dashboard: ${safeDashboardUrl}`,
  ].join("\n");

  return { subject, html, text };
}

/**
 * Template E: Admin — New Campus Ambassador Activation Notification
 */
export function renderAmbassadorNoticeHtml(
  payload: {
    ambassadorName: string;
    email?: string | null;
    whatsapp?: string | null;
    organization?: string | null;
    background?: string | null;
    referralCode: string;
    registrationUrl?: string | null;
    activatedAt?: string | null;
    adminUrl?: string | null;
  },
  options: { minimized?: boolean } = {}
): { subject: string; html: string; text: string } {
  const minimized = Boolean(options.minimized);
  const cleanCode = payload.referralCode.trim().toUpperCase();
  const safeName = escapeHtml(payload.ambassadorName);
  const safeCode = escapeHtml(cleanCode);
  const activatedIst = formatTimestampIst(payload.activatedAt);
  const regUrl = payload.registrationUrl?.includes("/register?ref=")
    ? resolveSafeInternalUrl(payload.registrationUrl, `/register?ref=${encodeURIComponent(cleanCode)}`)
    : `${DEFAULT_APP_URL}/register?ref=${encodeURIComponent(cleanCode)}`;
  const adminUrl = resolveSafeInternalUrl(payload.adminUrl, "/admin/ambassadors");

  const subject = minimized
    ? `[Admin Alert - Fallback] New Campus Ambassador ${cleanCode}`
    : `[Admin] New Campus Ambassador Activated: ${payload.ambassadorName} [${cleanCode}]`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;color:#2B2118;">
      A new Campus Ambassador profile has been instantly activated and issued an active referral code.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FBF8F3" style="background-color:#FBF8F3;border:1px solid #E4D4BE;border-radius:8px;overflow:hidden;margin:0 0 20px 0;">
      ${renderKeyValueRowHtml("Ambassador Name", `<strong>${safeName}</strong>`)}
      ${renderKeyValueRowHtml("Active Referral Code", `<span style="font-family:'Courier New',Courier,monospace;font-weight:bold;color:#7B5324;">${safeCode}</span>`)}
      ${renderKeyValueRowHtml("Activated At (IST)", escapeHtml(activatedIst))}
      ${
        minimized
          ? renderKeyValueRowHtml("Contact Details", "Withheld in fallback notice — inspect in Admin Dashboard")
          : `${renderKeyValueRowHtml("Email Address", escapeHtml(payload.email || "Not provided"))}
             ${renderKeyValueRowHtml("WhatsApp Number", escapeHtml(payload.whatsapp || "Not provided"))}`
      }
      ${renderKeyValueRowHtml("College / Organisation", escapeHtml(payload.organization || payload.background || "Not specified"))}
      ${renderKeyValueRowHtml(
        "Referral Registration URL",
        `<a href="${escapeHtml(regUrl)}" target="_blank" style="font-family:'Courier New',Courier,monospace;font-size:12px;color:#7B5324;word-break:break-all;">${escapeHtml(regUrl)}</a>`,
        true
      )}
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="left">
          ${renderPrimaryCtaButtonHtml(adminUrl, "Open Ambassadors Admin Dashboard")}
        </td>
      </tr>
    </table>
  `;

  const html = wrapBrandedEmailLayout({
    preheader: `New Campus Ambassador ${payload.ambassadorName} (${cleanCode}) activated.`,
    eyebrow: "Organiser Operations Alert",
    heading: "New Campus Ambassador",
    statusPillText: "Ambassador Activated",
    statusPillBg: "#DCFCE7",
    statusPillColor: "#166534",
    bodyHtml,
    isAdminEmail: true,
    adminDashboardUrl: adminUrl,
  });

  const text = [
    `NEW CAMPUS AMBASSADOR ACTIVATED — ${EVENT_DETAILS.name}`,
    "",
    `Ambassador Name: ${payload.ambassadorName}`,
    `Active Referral Code: ${cleanCode}`,
    `Activated At (IST): ${activatedIst}`,
    ...(minimized
      ? ["Contact Details: Withheld in fallback routing (inspect in Admin Dashboard)."]
      : [
          `Email: ${payload.email || "Not provided"}`,
          `WhatsApp: ${payload.whatsapp || "Not provided"}`,
        ]),
    `College / Organisation: ${payload.organization || payload.background || "Not specified"}`,
    `Referral URL: ${regUrl}`,
    `Admin Dashboard: ${adminUrl}`,
  ].join("\n");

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
  const cleanTo = validateStrictEmailAddress(options.to);
  if (!cleanTo) {
    throw new Error("Invalid recipient email address");
  }

  const resend = getResendClient();
  if (!resend && !testResendSendOverride) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const replyTo = getReplyToEmail();
  const params = {
    from: getSenderEmail(),
    to: cleanTo,
    subject: sanitizeHeaderText(options.subject),
    html: options.html,
    text: options.text || "",
    ...(replyTo ? { replyTo } : {}),
  };

  const res = testResendSendOverride
    ? await testResendSendOverride(params)
    : await resend!.emails.send(params);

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

function isAdminEmailType(emailType: string): boolean {
  return emailType === "OWNER_NOTICE" || emailType === "AMBASSADOR_NOTICE";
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

export function classifyProviderError(
  message: string,
  statusCode?: number
): {
  isQuotaError: boolean;
  isAmbiguous: boolean;
  isRecipientFailure: boolean;
} {
  const lower = message.toLowerCase();

  const isQuotaError =
    statusCode === 429 ||
    lower.includes("429") ||
    lower.includes("daily") ||
    lower.includes("monthly") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("limit reached") ||
    lower.includes("limit exceeded");

  const isAmbiguous =
    !isQuotaError &&
    (statusCode === 502 ||
      statusCode === 503 ||
      statusCode === 504 ||
      lower.includes("etimedout") ||
      lower.includes("econnreset") ||
      lower.includes("socket hang up") ||
      lower.includes("timed out") ||
      lower.includes("timeout") ||
      lower.includes("ambiguous") ||
      lower.includes("aborted"));

  const isRecipientFailure =
    !isQuotaError &&
    !isAmbiguous &&
    (lower.includes("recipient") ||
      lower.includes("mailbox") ||
      lower.includes("bounce") ||
      lower.includes("suppressed") ||
      lower.includes("user unknown") ||
      lower.includes("no such user") ||
      lower.includes("address rejected") ||
      lower.includes("undeliverable") ||
      lower.includes("invalid `to`") ||
      lower.includes("invalid to"));

  return { isQuotaError, isAmbiguous, isRecipientFailure };
}

function renderEmailByType(
  emailType: string,
  payload: any,
  options: { minimized?: boolean } = {}
): { subject: string; html: string; text: string } {
  if (emailType === "PARTICIPANT_ACK") {
    return renderParticipantAckHtml(payload);
  }
  if (emailType === "OWNER_NOTICE") {
    return renderOwnerNotificationHtml(payload, options);
  }
  if (emailType === "SPOT_CONFIRMED") {
    return renderSpotConfirmedHtml(payload);
  }
  if (emailType === "AMBASSADOR_WELCOME") {
    return renderAmbassadorWelcomeHtml(payload);
  }
  if (emailType === "AMBASSADOR_NOTICE") {
    return renderAmbassadorNoticeHtml(payload, options);
  }
  throw new Error(`Unknown email type: ${emailType}`);
}

export type ProcessOutboxTarget =
  | string
  | {
      registrationId?: string;
      outboxIds?: string[];
    };

/**
 * Processes pending/failed emails in EmailOutbox with:
 * - Atomic job claim & stuck lease recovery
 * - Nullable registrationId & targeted outboxIds support (prevents ambassador starvation)
 * - Provider-specific Resend quota tracking + participant/ambassador reserve
 * - Authenticated Gmail SMTP transport fallback (never across ambiguous outcomes)
 * - Ordered admin recipient fallback chain (stops at first success, PII-minimised after primary)
 */
export async function processEmailOutbox(target?: ProcessOutboxTarget): Promise<{
  processed: number;
  sent: number;
  failed: number;
  deferredByQuota: number;
}> {
  const resend = getResendClient();
  const isMockMode = process.env.MOCK_EMAIL_DELIVERY === "true" && !testResendSendOverride;
  const gmailConfig = isMockMode ? { configured: false } : getGmailFallbackConfig();
  const resendActive = !isMockMode && (Boolean(resend) || Boolean(testResendSendOverride));

  const now = new Date();
  const startedAt = Date.now();
  const limits = getEmailQuotaLimits();
  const enforceQuota =
    resendActive ||
    process.env.ENFORCE_EMAIL_QUOTA === "true" ||
    process.env.EMAIL_DAILY_LIMIT !== undefined ||
    process.env.EMAIL_MONTHLY_LIMIT !== undefined;
  const { utcDayStart, nextUtcDayStart, utcMonthStart, nextUtcMonthStart } = getQuotaResetWindows(now);

  const registrationId = typeof target === "string" ? target : target?.registrationId;
  const outboxIds =
    typeof target === "object" && target !== null && Array.isArray(target.outboxIds)
      ? target.outboxIds.filter((id) => typeof id === "string" && id.trim().length > 0)
      : undefined;
  const isTargeted = Boolean(registrationId || (outboxIds && outboxIds.length > 0));

  // Recover stuck PROCESSING rows whose 10-minute lease expired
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
    retryCount: { lt: 5 },
  };

  if (outboxIds && outboxIds.length > 0) {
    whereClause.id = { in: outboxIds };
  } else if (registrationId) {
    whereClause.registrationId = registrationId;
  } else {
    whereClause.OR = [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }];
  }

  const candidateItems = await prisma.emailOutbox.findMany({
    where: whereClause,
    take: isTargeted ? 25 : 25,
    orderBy: { createdAt: "asc" },
  });

  // Prioritize participant/ambassador user confirmations over internal admin alerts
  const outboxItems = [...candidateItems].sort((a, b) => {
    const aRank = isParticipantPriorityEmail(a.emailType) ? 0 : 1;
    const bRank = isParticipantPriorityEmail(b.emailType) ? 0 : 1;
    if (aRank !== bRank) return aRank - bRank;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  let sentTodayResend = 0;
  let sentThisMonthResend = 0;
  if (enforceQuota && outboxItems.length > 0) {
    [sentTodayResend, sentThisMonthResend] = await Promise.all([
      prisma.emailOutbox.count({
        where: {
          status: "SENT",
          providerUsed: "RESEND",
          sentAt: { gte: utcDayStart },
        },
      }),
      prisma.emailOutbox.count({
        where: {
          status: "SENT",
          providerUsed: "RESEND",
          sentAt: { gte: utcMonthStart },
        },
      }),
    ]);
  }

  let dailyRemaining = enforceQuota
    ? Math.max(0, limits.dailyLimit - sentTodayResend)
    : Number.MAX_SAFE_INTEGER;
  let monthlyRemaining = enforceQuota
    ? Math.max(0, limits.monthlyLimit - sentThisMonthResend)
    : Number.MAX_SAFE_INTEGER;
  let resendQuotaHit = false;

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

  const dispatchSingleRecipient = async (params: {
    item: (typeof outboxItems)[number];
    recipientEmail: string;
    attemptIndex: number;
    useGmailFallback: boolean;
    minimized: boolean;
  }): Promise<{
    ok: boolean;
    providerUsed: "RESEND" | "GMAIL_SMTP";
    providerMessageId?: string | null;
    error?: string;
    isQuotaError?: boolean;
    isAmbiguous?: boolean;
    isRecipientFailure?: boolean;
  }> => {
    const cleanTo = validateStrictEmailAddress(params.recipientEmail);
    if (!cleanTo) {
      return {
        ok: false,
        providerUsed: params.useGmailFallback ? "GMAIL_SMTP" : "RESEND",
        error: "Invalid recipient email address",
        isRecipientFailure: true,
      };
    }

    const emailContent = renderEmailByType(params.item.emailType, params.item.payload, {
      minimized: params.minimized,
    });
    const cleanSubject = sanitizeHeaderText(emailContent.subject);
    const replyTo = getReplyToEmail();
    const idempotencyKey =
      params.attemptIndex === 0 ? params.item.id : `${params.item.id}_rcpt${params.attemptIndex}`;

    if (params.useGmailFallback) {
      const gmailRes = await sendViaGmailSmtp({
        to: cleanTo,
        subject: cleanSubject,
        html: emailContent.html,
        text: emailContent.text,
        replyTo,
        idempotencyKey,
      });

      if (gmailRes.ok) {
        return {
          ok: true,
          providerUsed: "GMAIL_SMTP",
          providerMessageId: gmailRes.messageId,
        };
      }
      return {
        ok: false,
        providerUsed: "GMAIL_SMTP",
        error: gmailRes.error,
        isQuotaError: gmailRes.isQuotaError,
        isAmbiguous: gmailRes.isAmbiguous,
        isRecipientFailure: gmailRes.isRecipientFailure,
      };
    }

    try {
      const sendArgs = {
        from: getSenderEmail(),
        to: cleanTo,
        subject: cleanSubject,
        html: emailContent.html,
        text: emailContent.text,
        replyTo,
        idempotencyKey,
      };

      const res = testResendSendOverride
        ? await testResendSendOverride(sendArgs)
        : await resend!.emails.send(
            {
              from: sendArgs.from,
              to: sendArgs.to,
              subject: sendArgs.subject,
              html: sendArgs.html,
              text: sendArgs.text,
              ...(sendArgs.replyTo ? { replyTo: sendArgs.replyTo } : {}),
            },
            { idempotencyKey: sendArgs.idempotencyKey }
          );

      if (res.error) {
        const errStatus = (res.error as any)?.statusCode;
        const errMsg = res.error.message || "Resend API error";
        const cls = classifyProviderError(errMsg, typeof errStatus === "number" ? errStatus : undefined);
        return {
          ok: false,
          providerUsed: "RESEND",
          error: errMsg,
          ...cls,
        };
      }

      return {
        ok: true,
        providerUsed: "RESEND",
        providerMessageId: res.data?.id || null,
      };
    } catch (err: any) {
      const errMsg = err instanceof Error ? err.message : "Unknown Resend transport error";
      const errStatus = typeof err?.statusCode === "number" ? err.statusCode : undefined;
      const cls = classifyProviderError(errMsg, errStatus);
      return {
        ok: false,
        providerUsed: "RESEND",
        error: errMsg,
        ...cls,
      };
    }
  };

  const processSingleItem = async (
    item: (typeof outboxItems)[number],
    preferGmailFallback: boolean
  ) => {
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

    // Deterministic mock mode preserves exact local/CI tests without contacting live providers
    if (isMockMode) {
      renderEmailByType(item.emailType, item.payload, { minimized: false });
      await prisma.emailOutbox.update({
        where: { id: item.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          providerUsed: "RESEND",
          providerMessageId: `mock_${Date.now()}`,
          ambiguousOutcome: false,
          nextRetryAt: null,
        },
      });
      sent++;
      return;
    }

    const adminChain = isAdminEmailType(item.emailType)
      ? getAdminFallbackChain()
      : [validateStrictEmailAddress(item.recipient) || item.recipient];

    const startIndex =
      isAdminEmailType(item.emailType) &&
      item.recipientAttemptIndex >= 0 &&
      item.recipientAttemptIndex < adminChain.length
        ? item.recipientAttemptIndex
        : 0;

    let currentIdx = startIndex;
    let currentProvider: "RESEND" | "GMAIL_SMTP" = preferGmailFallback
      ? "GMAIL_SMTP"
      : resendActive
        ? "RESEND"
        : gmailConfig.configured
          ? "GMAIL_SMTP"
          : "RESEND";

    // Strict ambiguous outcome lock: never cross providers or advance admin recipients if a prior outcome is uncertain
    if (item.ambiguousOutcome && currentProvider !== "RESEND") {
      await prisma.emailOutbox.update({
        where: { id: item.id },
        data: {
          status: "FAILED",
          lastError:
            "Blocked cross-provider fallback because previous delivery outcome was ambiguous",
          nextRetryAt: nextUtcDayStart,
        },
      });
      failed++;
      return;
    }

    let finalError = "Delivery could not be completed";
    let hitQuotaOnly = false;
    let quotaRetryAt = nextUtcDayStart;
    let markedAmbiguous = item.ambiguousOutcome;

    while (currentIdx < adminChain.length) {
      const candidateRecipient = adminChain[currentIdx];
      const useMinimized = isAdminEmailType(item.emailType) && currentIdx > 0;

      if (currentProvider === "RESEND" && !resendActive) {
        if (gmailConfig.configured && !markedAmbiguous) {
          currentProvider = "GMAIL_SMTP";
          continue;
        }
        finalError = "Primary email provider (Resend) is not configured";
        break;
      }

      if (currentProvider === "GMAIL_SMTP" && !gmailConfig.configured) {
        finalError = "Resend quota unavailable and Gmail SMTP fallback is not configured";
        hitQuotaOnly = preferGmailFallback;
        break;
      }

      const attempt = await dispatchSingleRecipient({
        item,
        recipientEmail: candidateRecipient,
        attemptIndex: currentIdx,
        useGmailFallback: currentProvider === "GMAIL_SMTP",
        minimized: useMinimized,
      });

      if (attempt.ok) {
        await prisma.emailOutbox.update({
          where: { id: item.id },
          data: {
            status: "SENT",
            recipient: candidateRecipient,
            recipientAttemptIndex: currentIdx,
            providerUsed: attempt.providerUsed,
            providerMessageId: attempt.providerMessageId || null,
            ambiguousOutcome: false,
            lastError: null,
            nextRetryAt: null,
            sentAt: new Date(),
          },
        });
        sent++;
        return;
      }

      finalError = attempt.error || finalError;

      // 1. Ambiguous transport error: lock safely so same-provider idempotent retry runs later; never double-send via another provider or recipient
      if (attempt.isAmbiguous) {
        markedAmbiguous = true;
        break;
      }

      // 2. Provider quota / availability failure -> keep SAME recipient, try configured Gmail SMTP fallback if permitted
      if (attempt.isQuotaError || (!attempt.isRecipientFailure && currentProvider === "RESEND")) {
        if (attempt.isQuotaError) {
          resendQuotaHit = true;
        }
        if (currentProvider === "RESEND" && gmailConfig.configured && !markedAmbiguous) {
          currentProvider = "GMAIL_SMTP";
          continue;
        }
        if (attempt.isQuotaError) {
          hitQuotaOnly = true;
          quotaRetryAt = nextUtcDayStart;
        }
        break;
      }

      // 3. Definitive recipient-specific failure -> advance to next recipient ONLY for authorised admin fallback chain
      if (attempt.isRecipientFailure && isAdminEmailType(item.emailType) && currentIdx + 1 < adminChain.length) {
        currentIdx++;
        continue;
      }

      break;
    }

    if (hitQuotaOnly && !markedAmbiguous) {
      await deferItemForQuota(
        item.id,
        `Deferred cleanly pending provider quota reset: ${finalError}`,
        quotaRetryAt
      );
      return;
    }

    failed++;
    const nextRetryCount = item.retryCount + 1;
    const backoffMinutes = [1, 5, 15, 60, 240][Math.min(nextRetryCount - 1, 4)];
    const nextRetryAt = new Date(Date.now() + backoffMinutes * 60 * 1000);

    await prisma.emailOutbox.update({
      where: { id: item.id },
      data: {
        status: "FAILED",
        recipientAttemptIndex: currentIdx,
        ambiguousOutcome: markedAmbiguous,
        retryCount: nextRetryCount,
        lastError: finalError.slice(0, 500),
        nextRetryAt,
      },
    });
    console.error(`Failed email outbox item ${item.id}: ${finalError}`);
  };

  for (let i = 0; i < outboxItems.length; i += 3) {
    if (Date.now() - startedAt > 8000) {
      break;
    }

    const slice = outboxItems.slice(i, i + 3);
    const dispatchPlan: Array<{
      item: (typeof outboxItems)[number];
      preferGmailFallback: boolean;
    }> = [];

    for (const item of slice) {
      let preferGmailFallback = false;

      if (enforceQuota && !isMockMode && item.ambiguousOutcome && (resendQuotaHit || dailyRemaining <= 0 || monthlyRemaining <= 0)) {
        await deferItemForQuota(
          item.id,
          "Deferred ambiguous Resend job until Resend quota is available for safe idempotent retry",
          nextUtcDayStart
        );
        continue;
      }

      if (enforceQuota) {
        const reserveBlocked =
          !isParticipantPriorityEmail(item.emailType) &&
          (dailyRemaining <= limits.participantReserve ||
            monthlyRemaining <= limits.participantReserve);

        const resendExhausted = monthlyRemaining <= 0 || dailyRemaining <= 0 || resendQuotaHit;

        if (resendExhausted || reserveBlocked) {
          if (gmailConfig.configured && !isMockMode && !item.ambiguousOutcome) {
            preferGmailFallback = true;
          } else {
            const reason =
              monthlyRemaining <= 0
                ? `Deferred by monthly email quota (${limits.monthlyLimit}/month)`
                : dailyRemaining <= 0 || resendQuotaHit
                  ? `Deferred by daily email quota (${limits.dailyLimit}/day)`
                  : `Deferred organiser alert to reserve final ${limits.participantReserve} quota slots for participant emails`;
            const retryWindow = monthlyRemaining <= 0 ? nextUtcMonthStart : nextUtcDayStart;
            await deferItemForQuota(item.id, reason, retryWindow);
            continue;
          }
        } else {
          dailyRemaining--;
          monthlyRemaining--;
        }
      }

      dispatchPlan.push({ item, preferGmailFallback });
    }

    if (dispatchPlan.length > 0) {
      await Promise.all(
        dispatchPlan.map((entry) => processSingleItem(entry.item, entry.preferGmailFallback))
      );
    }
  }

  return { processed, sent, failed, deferredByQuota };
}
