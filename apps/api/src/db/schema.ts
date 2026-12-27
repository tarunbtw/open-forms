import {
  pgSchema,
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
export const owners = schema.table("owners", { id: text().primaryKey() });
export const forms = schema.table(
  "forms",
  {
    id: uuid().defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => owners.id),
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
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [
    foreignKey({
      columns: [t.formId, t.version],
      foreignColumns: [versions.formId, versions.version],
    }).onDelete("cascade"),
    index("inbox_idx").on(t.formId, t.createdAt.desc(), t.id.desc()),
  ],
);
