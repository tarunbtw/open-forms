import { randomBytes } from "node:crypto";
import { and, eq, desc } from "drizzle-orm";
import { shape } from "@open-forms/shared";
import { z } from "zod";
import type { Database } from "../db/client";
import { forms, versions, submissions } from "../db/schema";

export const definition = z
  .object({ name: z.string().trim().min(1).max(48), fields: shape })
  .strict();
type Definition = z.infer<typeof definition>;
const current = and(
  eq(forms.id, versions.formId),
  eq(forms.version, versions.version),
);

export function createForm(db: Database, ownerId: string, input: Definition) {
  return db.transaction(async (tx) => {
    const [form] = await tx
      .insert(forms)
      .values({
        name: input.name,
        ownerId,
        publicId: "frm_" + randomBytes(15).toString("base64url"),
      })
      .returning();
    if (!form) throw Error("Form insert failed");
    await tx
      .insert(versions)
      .values({ formId: form.id, version: form.version, fields: input.fields });
    return { ...form, fields: input.fields, entries: [] };
  });
}

export function reviseForm(
  db: Database,
  ownerId: string,
  id: string,
  input: Definition,
  expected: number,
) {
  return db.transaction(async (tx) => {
    const [old] = await tx
      .select({ version: forms.version })
      .from(forms)
      .where(and(eq(forms.id, id), eq(forms.ownerId, ownerId)))
      .for("update");
    if (!old) return "missing";
    if (old.version !== expected) return "conflict";
    const [active] = await tx
      .select({ fields: versions.fields })
      .from(versions)
      .where(and(eq(versions.formId, id), eq(versions.version, expected)));
    if (!active) throw Error("Missing schema");
    const changed =
      JSON.stringify(shape.parse(active.fields)) !==
      JSON.stringify(input.fields);
    const version = changed ? expected + 1 : expected;
    if (changed)
      await tx
        .insert(versions)
        .values({ formId: id, version, fields: input.fields });
    const [form] = await tx
      .update(forms)
      .set({ name: input.name, version })
      .where(eq(forms.id, id))
      .returning();
    return { ...form, fields: input.fields };
  });
}

export async function listForms(db: Database, ownerId: string) {
  const records = await db
    .select({
      id: forms.id,
      name: forms.name,
      publicId: forms.publicId,
      version: forms.version,
      fields: versions.fields,
    })
    .from(forms)
    .innerJoin(versions, current)
    .where(eq(forms.ownerId, ownerId))
    .orderBy(desc(forms.createdAt));
  const rows = await db
    .select({ entry: submissions })
    .from(submissions)
    .innerJoin(forms, eq(forms.id, submissions.formId))
    .where(eq(forms.ownerId, ownerId))
    .orderBy(desc(submissions.createdAt), desc(submissions.id));
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = row.entry.formId;
    const entries = grouped.get(key) ?? [];
    entries.push(row);
    grouped.set(key, entries);
  }
  return records.map((f) => ({
    ...f,
    entries: (grouped.get(f.id) ?? []).map(({ entry: e }) => ({
      id: e.id,
      time: e.createdAt.getTime(),
      values: e.payload,
      read: e.readAt !== null,
      version: e.version,
    })),
  }));
}
export async function markRead(
  db: Database,
  ownerId: string,
  formId: string,
  id: string,
) {
  const [saved] = await db
    .update(submissions)
    .set({ readAt: new Date() })
    .from(forms)
    .where(
      and(
        eq(forms.id, formId),
        eq(forms.ownerId, ownerId),
        eq(submissions.formId, forms.id),
        eq(submissions.id, id),
      ),
    )
    .returning({ id: submissions.id });
  return saved;
}
export async function resolveForm(db: Database, publicId: string) {
  const [form] = await db
    .select({ id: forms.id, version: forms.version, fields: versions.fields })
    .from(forms)
    .innerJoin(versions, current)
    .where(eq(forms.publicId, publicId));
  return form;
}
