import { z } from "zod";
import {
  CAPTCHA_PROVIDERS,
  DEFAULT_COOLDOWN_MINUTES,
  DEFAULT_HONEYPOT_FIELD,
  DEFAULT_RATE_LIMIT_PER_IP_PER_MIN,
  EMAIL_NOTIFY_MODES,
  MAX_ALLOWED_ORIGINS,
  MAX_EMAIL_RECIPIENTS,
  SUBMISSION_STATUSES,
  VALIDATION_MODES,
} from "./constants";
import { formFieldDefinitionSchema } from "./schema-dsl";

export const ERROR_CODES = {
  ORIGIN_NOT_ALLOWED: "ORIGIN_NOT_ALLOWED",
  INVALID_API_KEY: "INVALID_API_KEY",
  API_KEY_EXPIRED: "API_KEY_EXPIRED",
  API_KEY_SCOPE_DENIED: "API_KEY_SCOPE_DENIED",
  FORM_NOT_FOUND: "FORM_NOT_FOUND",
  FORM_INACTIVE: "FORM_INACTIVE",
  FORM_LIMIT_REACHED: "FORM_LIMIT_REACHED",
  PLAN_QUOTA_EXCEEDED: "PLAN_QUOTA_EXCEEDED",
  STORAGE_QUOTA_EXCEEDED: "STORAGE_QUOTA_EXCEEDED",
  WEBHOOK_LIMIT_REACHED: "WEBHOOK_LIMIT_REACHED",
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",
  CAPTCHA_FAILED: "CAPTCHA_FAILED",
  VALIDATION_FAILED: "VALIDATION_FAILED",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  PAYLOAD_INVALID: "PAYLOAD_INVALID",
  FILE_TYPE_NOT_ALLOWED: "FILE_TYPE_NOT_ALLOWED",
  FILE_TOO_LARGE: "FILE_TOO_LARGE",
  INVALID_REDIRECT_URL: "INVALID_REDIRECT_URL",
  SSRF_BLOCKED: "SSRF_BLOCKED",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export const originStringSchema = z
  .string()
  .min(1)
  .max(255)
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        parsed.pathname === "/" &&
        parsed.search === "" &&
        parsed.hash === "" &&
        val === parsed.origin
      );
    } catch {
      return false;
    }
  }, "Origin must be an exact origin URL like https://example.com or http://localhost:5173");

export const createFormInputSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens")
    .optional(),
  validationMode: z.enum(VALIDATION_MODES).default("strict"),
  allowedOrigins: z.array(originStringSchema).max(MAX_ALLOWED_ORIGINS).default([]),
  redirectUrl: z.string().url().max(500).nullable().optional(),
  honeypotField: z.string().min(1).max(64).default(DEFAULT_HONEYPOT_FIELD),
  gdprAnonymizeIp: z.boolean().default(false),
  retentionDays: z.number().int().min(1).max(3650).nullable().optional(),
  rateLimitPerIpPerMin: z
    .number()
    .int()
    .min(1)
    .max(300)
    .default(DEFAULT_RATE_LIMIT_PER_IP_PER_MIN),
  emailNotifyMode: z.enum(EMAIL_NOTIFY_MODES).default("instant_cooldown"),
  emailRecipients: z.array(z.string().email()).max(MAX_EMAIL_RECIPIENTS).default([]),
  cooldownMinutes: z.number().int().min(1).max(1440).default(DEFAULT_COOLDOWN_MINUTES),
  fields: z.array(formFieldDefinitionSchema).default([]),
});

export type CreateFormInput = z.infer<typeof createFormInputSchema>;

export const updateFormInputSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  isActive: z.boolean().optional(),
  validationMode: z.enum(VALIDATION_MODES).optional(),
  allowedOrigins: z.array(originStringSchema).max(MAX_ALLOWED_ORIGINS).optional(),
  redirectUrl: z.string().url().max(500).nullable().optional(),
  honeypotField: z.string().min(1).max(64).optional(),
  captchaProvider: z.enum(CAPTCHA_PROVIDERS).optional(),
  captchaSiteKey: z.string().max(255).nullable().optional(),
  captchaSecret: z.string().max(512).nullable().optional(),
  gdprAnonymizeIp: z.boolean().optional(),
  retentionDays: z.number().int().min(1).max(3650).nullable().optional(),
  rateLimitPerIpPerMin: z.number().int().min(1).max(300).optional(),
  emailNotifyMode: z.enum(EMAIL_NOTIFY_MODES).optional(),
  emailRecipients: z.array(z.string().email()).max(MAX_EMAIL_RECIPIENTS).optional(),
  cooldownMinutes: z.number().int().min(1).max(1440).optional(),
});

export type UpdateFormInput = z.infer<typeof updateFormInputSchema>;

export const createSchemaVersionInputSchema = z.object({
  fields: z.array(formFieldDefinitionSchema).max(100),
  validationMode: z.enum(VALIDATION_MODES).optional(),
});

export const createApiKeyInputSchema = z.object({
  name: z.string().min(1).max(80),
  scopedFormIds: z.array(z.string().uuid()).max(50).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const createWebhookInputSchema = z.object({
  url: z.string().url().max(1000),
  isActive: z.boolean().default(true),
  events: z.array(z.enum(["submission.created"])).min(1).default(["submission.created"]),
});

export const updateWebhookInputSchema = z.object({
  url: z.string().url().max(1000).optional(),
  isActive: z.boolean().optional(),
  events: z.array(z.enum(["submission.created"])).min(1).optional(),
});

export const bulkSubmissionsInputSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(200),
  action: z.enum(["read", "unread", "archived", "restore_spam", "delete"]),
});

export const checkoutInputSchema = z.object({
  tier: z.enum(["pro", "scale"]),
  returnUrl: z.string().url().optional(),
});

export const submissionFilterStatusSchema = z.enum([
  "all",
  "inbox",
  ...SUBMISSION_STATUSES,
]);

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "form";
}
