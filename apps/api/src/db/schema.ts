import {
  pgSchema,
  bigint,
  boolean,
  uniqueIndex,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  primaryKey,
  index,
  foreignKey,
} from "drizzle-orm/pg-core";
import type { Field } from "@open-forms/shared";

export interface EncryptedEnvelope {
  iv: string;
  ciphertext: string;
  tag: string;
}
export const schema = pgSchema("open_forms");
const created = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
export const user = schema.table("users", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  usageMonth: text("usage_month"),
  monthlySubmissions: integer("monthly_submissions").notNull().default(0),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text(),
  createdAt: created(),
  updatedAt: updated(),
});
const userReference = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
export const session = schema.table(
  "sessions",
  {
    id: text().primaryKey(),
    userId: userReference(),
    token: text().notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);
export const account = schema.table(
  "accounts",
  {
    id: text().primaryKey(),
    userId: userReference(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    password: text(),
    scope: text(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("account_user_unique_idx").on(t.userId),
    uniqueIndex("account_identity_idx").on(t.providerId, t.accountId),
  ],
);
export const verification = schema.table(
  "verifications",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const formStatus = schema.enum("form_status", [
  "active",
  "paused",
  "archived",
]);
export const forms = schema.table(
  "forms",
  {
    id: uuid().defaultRandom().primaryKey(),
    ownerId: text("owner_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    status: formStatus().notNull().default("active"),
    updatedAt: updated(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    endpointRotatedAt: timestamp("endpoint_rotated_at", { withTimezone: true }),
    publicId: text("public_id").notNull().unique(),
    name: text().notNull(),
    version: integer().notNull().default(1),
    createdAt: created(),
  },
  (t) => [index("forms_owner_idx").on(t.ownerId, t.createdAt)],
);
export const versions = schema.table(
  "schema_versions",
  {
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    fields: jsonb().$type<Field[]>().notNull(),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.formId, t.version] })],
);
export const submissions = schema.table(
  "submissions",
  {
    id: uuid().defaultRandom().primaryKey(),
    formId: uuid("form_id").notNull(),
    version: integer().notNull(),
    payload: jsonb().$type<Record<string, unknown>>().notNull(),
    idempotencyKey: text("idempotency_key"),
    requestHash: text("request_hash"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [
    foreignKey({
      columns: [t.formId, t.version],
      foreignColumns: [versions.formId, versions.version],
    }).onDelete("cascade"),
    uniqueIndex("submission_key_idx").on(t.formId, t.idempotencyKey),
    index("inbox_idx").on(t.formId, t.createdAt.desc(), t.id.desc()),
  ],
);

export const deletionChecks = schema.table("deletion_checks", {
  sessionId: text("session_id")
    .primaryKey()
    .references(() => session.id, { onDelete: "cascade" }),
  digest: text().notNull(),
  verifier: text(),
  nonce: text(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const rateBuckets = schema.table(
  "rate_buckets",
  {
    key: text().primaryKey(),
    hits: bigint({ mode: "number" }).array().notNull(),
    expires: bigint({ mode: "number" }).notNull(),
  },
  (t) => [index("rate_expiry_idx").on(t.expires)],
);
