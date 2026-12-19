import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  bigint,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type {
  CaptchaProvider,
  EmailNotifyMode,
  FormFieldDefinition,
  PlanTier,
  SubmissionStatus,
  SubscriptionStatus,
  ValidationMode,
} from "@formsy/shared";

export interface EncryptedEnvelope {
  iv: string;
  ciphertext: string;
  tag: string;
}

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  defaultPlan: text("default_plan").$type<PlanTier>().notNull().default("free"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)]
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)]
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)]
);

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  planTier: text("plan_tier").$type<PlanTier>().notNull().default("free"),
  dodoCustomerId: text("dodo_customer_id"),
  dodoSubscriptionId: text("dodo_subscription_id").unique(),
  status: text("status").$type<SubscriptionStatus>().notNull().default("active"),
  currentPeriodStart: timestamp("current_period_start", { withTimezone: true }).notNull().defaultNow(),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const usagePeriods = pgTable(
  "usage_periods",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    periodKey: text("period_key").notNull(),
    acceptedCount: integer("accepted_count").notNull().default(0),
    spamCount: integer("spam_count").notNull().default(0),
    storageBytes: bigint("storage_bytes", { mode: "number" }).notNull().default(0),
    warned80At: timestamp("warned_80_at", { withTimezone: true }),
    warned100At: timestamp("warned_100_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("usage_periods_user_period_uidx").on(table.userId, table.periodKey),
  ]
);

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    scopedFormIds: text("scoped_form_ids").array(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("api_keys_user_id_idx").on(table.userId)]
);

export const forms = pgTable(
  "forms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    publicId: text("public_id").notNull().unique(),
    publishableKey: text("publishable_key").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    validationMode: text("validation_mode").$type<ValidationMode>().notNull().default("strict"),
    activeSchemaVersionId: uuid("active_schema_version_id"),
    allowedOrigins: text("allowed_origins").array().notNull().default(sql`'{}'::text[]`),
    redirectUrl: text("redirect_url"),
    honeypotField: text("honeypot_field").notNull().default("_gotcha"),
    captchaProvider: text("captcha_provider").$type<CaptchaProvider>().notNull().default("none"),
    captchaSiteKey: text("captcha_site_key"),
    captchaSecretEncrypted: jsonb("captcha_secret_encrypted").$type<EncryptedEnvelope | null>(),
    gdprAnonymizeIp: boolean("gdpr_anonymize_ip").notNull().default(false),
    retentionDays: integer("retention_days"),
    rateLimitPerIpPerMin: integer("rate_limit_per_ip_per_min").notNull().default(10),
    emailNotifyMode: text("email_notify_mode").$type<EmailNotifyMode>().notNull().default("instant_cooldown"),
    emailRecipients: text("email_recipients").array().notNull().default(sql`'{}'::text[]`),
    cooldownMinutes: integer("cooldown_minutes").notNull().default(15),
    lastInstantEmailAt: timestamp("last_instant_email_at", { withTimezone: true }),
    pendingDigestCount: integer("pending_digest_count").notNull().default(0),
    nextDigestAt: timestamp("next_digest_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("forms_user_id_idx").on(table.userId),
    uniqueIndex("forms_user_slug_uidx").on(table.userId, table.slug),
    index("forms_digest_due_idx").on(table.nextDigestAt),
  ]
);

export const formSchemaVersions = pgTable(
  "form_schema_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    fields: jsonb("fields").$type<FormFieldDefinition[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("form_schema_versions_form_version_uidx").on(table.formId, table.version),
  ]
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    schemaVersionId: uuid("schema_version_id")
      .notNull()
      .references(() => formSchemaVersions.id, { onDelete: "restrict" }),
    status: text("status").$type<SubmissionStatus>().notNull().default("unread"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    encryptedFields: jsonb("encrypted_fields")
      .$type<Record<string, EncryptedEnvelope>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    searchText: text("search_text").notNull().default(""),
    spamScore: integer("spam_score").notNull().default(0),
    spamReasons: text("spam_reasons").array().notNull().default(sql`'{}'::text[]`),
    submitterIp: text("submitter_ip"),
    country: text("country"),
    userAgent: text("user_agent"),
    origin: text("origin"),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("submissions_form_status_created_idx").on(table.formId, table.status, table.createdAt),
    index("submissions_form_created_idx").on(table.formId, table.createdAt),
    index("submissions_payload_gin_idx").using("gin", sql`${table.payload} jsonb_path_ops`),
    uniqueIndex("submissions_form_idempotency_uidx")
      .on(table.formId, table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
  ]
);

export const submissionFiles = pgTable(
  "submission_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    fieldKey: text("field_key").notNull(),
    r2ObjectKey: text("r2_object_key").notNull().unique(),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    sha256Checksum: text("sha256_checksum").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("submission_files_submission_idx").on(table.submissionId),
    index("submission_files_form_idx").on(table.formId),
  ]
);

export const submissionRejections = pgTable(
  "submission_rejections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    reasonCode: text("reason_code").notNull(),
    httpStatus: integer("http_status").notNull(),
    fieldErrors: jsonb("field_errors").$type<Record<string, string[]> | null>(),
    origin: text("origin"),
    ipMasked: text("ip_masked"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("submission_rejections_form_created_idx").on(table.formId, table.createdAt)]
);

export const webhookEndpoints = pgTable(
  "webhook_endpoints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    secretEncrypted: jsonb("secret_encrypted").$type<EncryptedEnvelope>().notNull(),
    isActive: boolean("is_active").notNull().default(true),
    events: text("events").array().notNull().default(sql`ARRAY['submission.created']::text[]`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("webhook_endpoints_form_idx").on(table.formId)]
);

export type WebhookDeliveryStatus = "pending" | "succeeded" | "failed";

export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    webhookEndpointId: uuid("webhook_endpoint_id")
      .notNull()
      .references(() => webhookEndpoints.id, { onDelete: "cascade" }),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    status: text("status").$type<WebhookDeliveryStatus>().notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(0),
    httpStatus: integer("http_status"),
    responseBody: text("response_body"),
    latencyMs: integer("latency_ms"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("webhook_deliveries_endpoint_created_idx").on(table.webhookEndpointId, table.createdAt),
    index("webhook_deliveries_submission_idx").on(table.submissionId),
  ]
);

export type OutboxJobType = "webhook_deliver" | "quota_email" | "digest_email";
export type OutboxJobStatus = "pending" | "processing" | "completed" | "dead";

export const outboxJobs = pgTable(
  "outbox_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobType: text("job_type").$type<OutboxJobType>().notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").$type<OutboxJobStatus>().notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }).notNull().defaultNow(),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("outbox_jobs_status_next_run_idx").on(table.status, table.nextRunAt)]
);
