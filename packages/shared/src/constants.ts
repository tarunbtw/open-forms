export const KEY_PREFIXES = {
  publishable: "fms_pk_live_",
  secret: "fms_sk_live_",
  webhookSecret: "whsec_",
} as const;

export const FIELD_TYPES = [
  "text",
  "textarea",
  "email",
  "number",
  "boolean",
  "select",
  "multiselect",
  "url",
  "phone",
  "date",
  "json",
  "file",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

export const VALIDATION_MODES = ["strict", "strip", "passthrough"] as const;

export type ValidationMode = (typeof VALIDATION_MODES)[number];

export const SUBMISSION_STATUSES = ["unread", "read", "archived", "spam"] as const;

export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const EMAIL_NOTIFY_MODES = [
  "instant_cooldown",
  "hourly_digest",
  "daily_digest",
  "off",
] as const;

export type EmailNotifyMode = (typeof EMAIL_NOTIFY_MODES)[number];

export const CAPTCHA_PROVIDERS = ["none", "turnstile", "recaptcha", "hcaptcha"] as const;

export type CaptchaProvider = (typeof CAPTCHA_PROVIDERS)[number];

export const PLAN_TIERS = ["free", "pro", "scale"] as const;

export type PlanTier = (typeof PLAN_TIERS)[number];

export const SUBSCRIPTION_STATUSES = [
  "active",
  "past_due",
  "cancelled",
  "on_hold",
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const DEFAULT_HONEYPOT_FIELD = "_gotcha";

export const DEFAULT_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "text/plain",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export const DISALLOWED_EXECUTABLE_EXTENSIONS = [
  ".exe",
  ".dll",
  ".bat",
  ".cmd",
  ".sh",
  ".bash",
  ".zsh",
  ".ps1",
  ".msi",
  ".dmg",
  ".app",
  ".so",
  ".dylib",
  ".php",
  ".js",
  ".mjs",
  ".cjs",
  ".jar",
] as const;

export const MAX_SCHEMA_FIELDS = 100;
export const MAX_ALLOWED_ORIGINS = 50;
export const MAX_EMAIL_RECIPIENTS = 10;
export const MAX_JSON_DEPTH = 8;
export const MAX_PAYLOAD_KEYS = 200;
export const DEFAULT_COOLDOWN_MINUTES = 15;
export const DEFAULT_RATE_LIMIT_PER_IP_PER_MIN = 10;
export const SPAM_QUARANTINE_THRESHOLD = 60;
export const SPAM_RETENTION_DAYS = 30;
export const REJECTION_RETENTION_DAYS = 14;
export const WEBHOOK_MAX_ATTEMPTS = 5;
export const DOWNLOAD_TOKEN_TTL_SECONDS = 300;
export const IDEMPOTENCY_HEADER = "idempotency-key";
export const PUBLISHABLE_KEY_HEADER = "x-formsy-publishable-key";
export const SECRET_KEY_HEADER = "x-formsy-key";
export const CAPTCHA_HEADER = "x-formsy-captcha-token";
export const VISITOR_IP_HEADER = "x-formsy-visitor-ip";
export const SIGNATURE_HEADER = "x-formsy-signature";
export const DELIVERY_ID_HEADER = "x-formsy-delivery-id";
export const EVENT_HEADER = "x-formsy-event";
