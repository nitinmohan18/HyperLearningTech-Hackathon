import tls from "node:tls";
import { randomUUID } from "node:crypto";

export interface GmailFallbackConfig {
  configured: boolean;
  host: string;
  port: number;
  user: string;
  appPassword: string;
  fromHeader: string;
}

export interface GmailSendOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  idempotencyKey?: string;
}

export type GmailSendResult =
  | {
      ok: true;
      messageId: string;
      from: string;
    }
  | {
      ok: false;
      error: string;
      smtpCode?: number;
      isQuotaError: boolean;
      isRecipientFailure: boolean;
      isAmbiguous: boolean;
    };

type GmailTransportOverride = ((options: GmailSendOptions, config: GmailFallbackConfig) => Promise<GmailSendResult>) | null;

let testTransportOverride: GmailTransportOverride = null;

/**
 * Registers a mock Gmail fallback transport for automated testing only.
 */
export function setGmailFallbackTransportForTests(override: GmailTransportOverride): void {
  testTransportOverride = override;
}

const SINGLE_EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

export function sanitizeHeaderText(value: string): string {
  return value.replace(/[\r\n\0]+/g, " ").trim();
}

export function validateStrictEmailAddress(raw: string): string | null {
  if (/[\r\n\0<>(),;]/.test(raw)) {
    return null;
  }
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254 || !SINGLE_EMAIL_REGEX.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Reads authenticated Gmail SMTP fallback settings from server environment variables.
 * Never returns or logs the secret password to clients.
 */
export function getGmailFallbackConfig(): GmailFallbackConfig {
  const enabledFlag = (process.env.GMAIL_SMTP_ENABLED || "").trim().toLowerCase();
  if (enabledFlag === "false" || enabledFlag === "0") {
    return {
      configured: false,
      host: "smtp.gmail.com",
      port: 465,
      user: "",
      appPassword: "",
      fromHeader: "",
    };
  }

  const rawUser = (process.env.GMAIL_SMTP_USER || "").trim();
  const validUser = validateStrictEmailAddress(rawUser);
  const appPassword = (process.env.GMAIL_SMTP_APP_PASSWORD || "").replace(/\s+/g, "").trim();
  const host = sanitizeHeaderText(process.env.GMAIL_SMTP_HOST || "smtp.gmail.com");
  const parsedPort = Number(process.env.GMAIL_SMTP_PORT || "465");
  const port = Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? Math.floor(parsedPort) : 465;

  const displayName = sanitizeHeaderText(
    process.env.GMAIL_SMTP_FROM_NAME || "HyperLearningTech"
  ).replace(/"/g, "");

  if (!validUser || !appPassword || (enabledFlag !== "" && enabledFlag !== "true" && enabledFlag !== "1")) {
    return {
      configured: false,
      host,
      port,
      user: validUser || "",
      appPassword: "",
      fromHeader: "",
    };
  }

  return {
    configured: true,
    host,
    port,
    user: validUser,
    appPassword,
    fromHeader: displayName ? `"${displayName}" <${validUser}>` : validUser,
  };
}

function encodeBase64Lines(content: string): string {
  const b64 = Buffer.from(content, "utf8").toString("base64");
  return b64.replace(/(.{76})/g, "$1\r\n");
}

function encodeUtf8Subject(subject: string): string {
  const clean = sanitizeHeaderText(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function buildMimeMessage(options: {
  fromHeader: string;
  fromDomain: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  messageId: string;
  idempotencyKey?: string;
}): string {
  const boundary = `=_hlt_${randomUUID().replace(/-/g, "")}`;
  const headers: string[] = [
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${options.messageId}`,
    `From: ${options.fromHeader}`,
    `To: ${options.to}`,
    `Subject: ${encodeUtf8Subject(options.subject)}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    `X-Mailer: HyperLearningTech-Outbox/2.0`,
  ];

  if (options.replyTo) {
    headers.push(`Reply-To: ${options.replyTo}`);
  }
  if (options.idempotencyKey) {
    headers.push(`X-Entity-Ref-ID: ${sanitizeHeaderText(options.idempotencyKey)}`);
  }

  const body = [
    `--${boundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    encodeBase64Lines(options.text),
    "",
    `--${boundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    encodeBase64Lines(options.html),
    "",
    `--${boundary}--`,
    "",
  ].join("\r\n");

  // Dot-stuffing per RFC 5321 section 4.5.2 (safe with base64, still enforced strictly)
  const stuffed = `${headers.join("\r\n")}\r\n\r\n${body}`.replace(/\r\n\./g, "\r\n..");
  return stuffed;
}

function classifySmtpFailure(
  stage: "CONNECT" | "GREETING" | "EHLO" | "AUTH" | "MAIL_FROM" | "RCPT_TO" | "DATA_CMD" | "DATA_BODY",
  code: number | undefined,
  message: string
): { isQuotaError: boolean; isRecipientFailure: boolean; isAmbiguous: boolean } {
  const lower = message.toLowerCase();

  if (stage === "DATA_BODY" && !code) {
    return { isQuotaError: false, isRecipientFailure: false, isAmbiguous: true };
  }

  const isQuotaError =
    code === 421 ||
    code === 452 ||
    lower.includes("5.4.5") ||
    lower.includes("daily user sending limit") ||
    lower.includes("sending limit") ||
    lower.includes("quota");

  const isRecipientFailure =
    !isQuotaError &&
    (stage === "RCPT_TO" || stage === "DATA_BODY") &&
    code !== undefined &&
    code >= 550 &&
    code <= 559;

  return {
    isQuotaError,
    isRecipientFailure,
    isAmbiguous: false,
  };
}

/**
 * Sends a single email via authenticated Gmail SMTPS (port 465).
 * Always uses the configured Gmail SMTP account as envelope & From sender to comply with SPF/DMARC.
 */
export async function sendViaGmailSmtp(options: GmailSendOptions): Promise<GmailSendResult> {
  const cleanTo = validateStrictEmailAddress(options.to);
  if (!cleanTo) {
    return {
      ok: false,
      error: "Invalid or unsafe recipient email address",
      smtpCode: 553,
      isQuotaError: false,
      isRecipientFailure: true,
      isAmbiguous: false,
    };
  }

  let cleanReplyTo: string | undefined;
  if (options.replyTo) {
    const validatedReplyTo = validateStrictEmailAddress(options.replyTo);
    if (!validatedReplyTo) {
      return {
        ok: false,
        error: "Invalid or unsafe Reply-To email address",
        isQuotaError: false,
        isRecipientFailure: false,
        isAmbiguous: false,
      };
    }
    cleanReplyTo = validatedReplyTo;
  }

  const config = getGmailFallbackConfig();
  if (!config.configured) {
    return {
      ok: false,
      error: "Authenticated Gmail SMTP fallback is not configured",
      isQuotaError: false,
      isRecipientFailure: false,
      isAmbiguous: false,
    };
  }

  if (testTransportOverride) {
    return testTransportOverride({ ...options, to: cleanTo, replyTo: cleanReplyTo }, config);
  }

  const fromDomain = config.user.split("@")[1] || "gmail.com";
  const messageId = `<${randomUUID()}@${fromDomain}>`;
  const mimePayload = buildMimeMessage({
    fromHeader: config.fromHeader,
    fromDomain,
    to: cleanTo,
    replyTo: cleanReplyTo,
    subject: options.subject,
    text: options.text,
    html: options.html,
    messageId,
    idempotencyKey: options.idempotencyKey,
  });

  return new Promise<GmailSendResult>((resolve) => {
    let settled = false;
    let stage: "CONNECT" | "GREETING" | "EHLO" | "AUTH" | "MAIL_FROM" | "RCPT_TO" | "DATA_CMD" | "DATA_BODY" =
      "CONNECT";
    let buffer = "";

    const socket = tls.connect({
      host: config.host,
      port: config.port,
      servername: config.host,
      rejectUnauthorized: true,
      timeout: 9000,
    });

    const finish = (result: GmailSendResult) => {
      if (settled) return;
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };

    const fail = (errMsg: string, code?: number) => {
      const cls = classifySmtpFailure(stage, code, errMsg);
      finish({
        ok: false,
        error: errMsg,
        smtpCode: code,
        ...cls,
      });
    };

    socket.on("timeout", () => fail("Gmail SMTP socket timeout"));
    socket.on("error", (err) => fail(`Gmail SMTP socket error: ${err.message}`));
    socket.on("close", () => {
      if (!settled) {
        fail("Gmail SMTP connection closed unexpectedly");
      }
    });

    socket.on("secureConnect", () => {
      stage = "GREETING";
    });

    const handleSmtpLineBlock = (code: number, text: string) => {
      if (stage === "GREETING") {
        if (code !== 220) return fail(`SMTP greeting rejected (${code}): ${text}`, code);
        stage = "EHLO";
        socket.write(`EHLO hackathon.hyperlearningtech.in\r\n`);
        return;
      }

      if (stage === "EHLO") {
        if (code !== 250) return fail(`SMTP EHLO failed (${code}): ${text}`, code);
        stage = "AUTH";
        const authToken = Buffer.from(`\0${config.user}\0${config.appPassword}`, "utf8").toString("base64");
        socket.write(`AUTH PLAIN ${authToken}\r\n`);
        return;
      }

      if (stage === "AUTH") {
        if (code !== 235) return fail(`Gmail SMTP authentication failed (${code})`, code);
        stage = "MAIL_FROM";
        socket.write(`MAIL FROM:<${config.user}>\r\n`);
        return;
      }

      if (stage === "MAIL_FROM") {
        if (code !== 250) return fail(`SMTP MAIL FROM failed (${code}): ${text}`, code);
        stage = "RCPT_TO";
        socket.write(`RCPT TO:<${cleanTo}>\r\n`);
        return;
      }

      if (stage === "RCPT_TO") {
        if (code !== 250 && code !== 251) {
          return fail(`SMTP RCPT TO rejected (${code}): ${text}`, code);
        }
        stage = "DATA_CMD";
        socket.write(`DATA\r\n`);
        return;
      }

      if (stage === "DATA_CMD") {
        if (code !== 354) return fail(`SMTP DATA command rejected (${code}): ${text}`, code);
        stage = "DATA_BODY";
        socket.write(`${mimePayload}\r\n.\r\n`);
        return;
      }

      if (stage === "DATA_BODY") {
        if (code !== 250) return fail(`SMTP message rejected (${code}): ${text}`, code);
        socket.write(`QUIT\r\n`);
        finish({
          ok: true,
          messageId: `gmail_${messageId.replace(/[<>]/g, "")}`,
          from: config.fromHeader,
        });
      }
    };

    let multiLineText = "";
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      while (true) {
        const idx = buffer.indexOf("\r\n");
        if (idx === -1) break;
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        if (!line) continue;

        const match = /^(\d{3})([ -])(.*)$/.exec(line);
        if (!match) continue;
        const code = Number(match[1]);
        const sep = match[2];
        const msg = match[3];
        multiLineText = multiLineText ? `${multiLineText} ${msg}` : msg;
        if (sep === " ") {
          const fullMsg = multiLineText;
          multiLineText = "";
          handleSmtpLineBlock(code, fullMsg);
          if (settled) break;
        }
      }
    });
  });
}
