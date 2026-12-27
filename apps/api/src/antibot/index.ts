import {
  CAPTCHA_HEADER,
  SPAM_QUARANTINE_THRESHOLD,
  type CaptchaProvider,
} from "@open-forms/shared";
import { decryptAesGcm } from "../crypto";
import type { EncryptedEnvelope } from "../db/schema";

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamailblock.com",
  "10minutemail.com",
  "tempmail.com",
  "temp-mail.org",
  "yopmail.com",
  "throwawaymail.com",
  "trashmail.com",
  "sharklasers.com",
  "getnada.com",
  "dispostable.com",
  "fakeinbox.com",
  "maildrop.cc",
]);

const SPAM_PHRASE_PATTERNS: readonly RegExp[] = [
  /\b(viagra|cialis|levitra)\b/i,
  /\b(crypto\s+giveaway|double\s+your\s+bitcoin|guaranteed\s+roi)\b/i,
  /\b(seo\s+services|buy\s+backlinks|rank\s+#1\s+on\s+google)\b/i,
  /\b(click\s+here\s+to\s+claim|urgent\s+wire\s+transfer|casino\s+bonus)\b/i,
  /\b(telegram\s+bot\s+profit|whatsapp\s+investment)\b/i,
];

const URL_REGEX = /https?:\/\/[^\s"'<>]+/gi;

export interface AntiBotEvaluationInput {
  honeypotField: string;
  captchaProvider: CaptchaProvider;
  captchaSecretEncrypted: EncryptedEnvelope | null;
  rawFields: Record<string, unknown>;
  headers: Headers;
  ip: string | null;
  masterKey: string;
  skipCaptchaForPlayground?: boolean;
  fetchImpl?: typeof fetch;
}

export type AntiBotVerdict =
  | { verdict: "pass"; spamScore: number; spamReasons: string[] }
  | { verdict: "quarantine_spam"; spamScore: number; spamReasons: string[] }
  | { verdict: "reject_captcha"; reason: string };

function extractCaptchaToken(provider: CaptchaProvider, rawFields: Record<string, unknown>, headers: Headers): string | null {
  const fromHeader = headers.get(CAPTCHA_HEADER)?.trim();
  if (fromHeader) return fromHeader;
  if (provider === "turnstile") {
    const val = rawFields["cf-turnstile-response"];
    return typeof val === "string" && val.trim() ? val.trim() : null;
  }
  if (provider === "recaptcha") {
    const val = rawFields["g-recaptcha-response"];
    return typeof val === "string" && val.trim() ? val.trim() : null;
  }
  if (provider === "hcaptcha") {
    const val = rawFields["h-captcha-response"];
    return typeof val === "string" && val.trim() ? val.trim() : null;
  }
  return null;
}

async function verifyCaptchaProvider(params: {
  provider: Exclude<CaptchaProvider, "none">;
  secret: string;
  token: string;
  ip: string | null;
  fetchImpl: typeof fetch;
}): Promise<boolean> {
  const endpointMap: Record<Exclude<CaptchaProvider, "none">, string> = {
    turnstile: "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    recaptcha: "https://www.google.com/recaptcha/api/siteverify",
    hcaptcha: "https://api.hcaptcha.com/siteverify",
  };
  const body = new URLSearchParams();
  body.set("secret", params.secret);
  body.set("response", params.token);
  if (params.ip) {
    body.set("remoteip", params.ip);
  }
  try {
    const res = await params.fetchImpl(endpointMap[params.provider], {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { success?: boolean; score?: number };
    if (!json.success) return false;
    if (params.provider === "recaptcha" && typeof json.score === "number" && json.score < 0.4) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function stripReservedBotFields(
  rawFields: Record<string, unknown>,
  honeypotField: string
): Record<string, unknown> {
  const reserved = new Set([
    honeypotField,
    "cf-turnstile-response",
    "g-recaptcha-response",
    "h-captcha-response",
    "_redirect",
  ]);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawFields)) {
    if (!reserved.has(key)) {
      out[key] = value;
    }
  }
  return out;
}

export function computeSpamScore(
  rawFields: Record<string, unknown>,
  userAgent: string | null
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  const textSegments: string[] = [];
  let urlCount = 0;
  let hasDisposableEmail = false;

  for (const value of Object.values(rawFields)) {
    if (typeof value !== "string") continue;
    textSegments.push(value);
    const urls = value.match(URL_REGEX);
    if (urls) {
      urlCount += urls.length;
    }
    if (value.includes("@") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
      const domain = value.trim().split("@")[1]?.toLowerCase() ?? "";
      if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
        hasDisposableEmail = true;
      }
    }
  }

  const combinedText = textSegments.join("\n");

  if (hasDisposableEmail) {
    score += 35;
    reasons.push("disposable_email_domain");
  }

  if (urlCount >= 4) {
    score += 45;
    reasons.push("excessive_links");
  } else if (urlCount >= 2) {
    score += 20;
    reasons.push("multiple_links");
  }

  let matchedPhrases = 0;
  for (const pattern of SPAM_PHRASE_PATTERNS) {
    if (pattern.test(combinedText)) {
      matchedPhrases += 1;
    }
  }
  if (matchedPhrases > 0) {
    score += Math.min(70, matchedPhrases * 35);
    reasons.push("spam_phrase_signature");
  }

  if (/<script\b|javascript:|onerror\s*=|onload\s*=/i.test(combinedText)) {
    score += 45;
    reasons.push("xss_payload_pattern");
  }

  if (!userAgent || userAgent.trim().length < 8) {
    score += 10;
    reasons.push("missing_user_agent");
  } else if (/\b(masscan|sqlmap|nikto|scrapy|python-requests\/2\.[0-9])\b/i.test(userAgent)) {
    score += 35;
    reasons.push("automated_scanner_agent");
  }

  return { score: Math.min(100, score), reasons };
}

export async function evaluateAntiBot(input: AntiBotEvaluationInput): Promise<AntiBotVerdict> {
  if (
    !input.skipCaptchaForPlayground &&
    input.captchaProvider !== "none" &&
    input.captchaSecretEncrypted
  ) {
    const token = extractCaptchaToken(input.captchaProvider, input.rawFields, input.headers);
    if (!token) {
      return {
        verdict: "reject_captcha",
        reason: `Missing ${input.captchaProvider} verification token`,
      };
    }
    const secret = await decryptAesGcm(input.captchaSecretEncrypted, input.masterKey);
    const verified = await verifyCaptchaProvider({
      provider: input.captchaProvider,
      secret,
      token,
      ip: input.ip,
      fetchImpl: input.fetchImpl ?? fetch,
    });
    if (!verified) {
      return {
        verdict: "reject_captcha",
        reason: `${input.captchaProvider} verification failed`,
      };
    }
  }

  const honeypotValue = input.rawFields[input.honeypotField];
  if (typeof honeypotValue === "string" && honeypotValue.trim().length > 0) {
    return {
      verdict: "quarantine_spam",
      spamScore: 100,
      spamReasons: ["honeypot_triggered"],
    };
  }

  const { score, reasons } = computeSpamScore(
    stripReservedBotFields(input.rawFields, input.honeypotField),
    input.headers.get("user-agent")
  );

  if (score >= SPAM_QUARANTINE_THRESHOLD) {
    return {
      verdict: "quarantine_spam",
      spamScore: score,
      spamReasons: reasons,
    };
  }

  return {
    verdict: "pass",
    spamScore: score,
    spamReasons: reasons,
  };
}
