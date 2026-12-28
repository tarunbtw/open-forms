import { randomBytes } from "node:crypto";
import { and, eq, count } from "drizzle-orm";
import { shape } from "@open-forms/shared";
import { z } from "zod";
import type { Database } from "../db/client";
import { forms, versions, submissions, user } from "../db/schema";

const generateEndpoint = () => "frm_" + randomBytes(15).toString("base64url");
export const definition = z
  .object({ name: z.string().trim().min(1).max(48), fields: shape })
  .strict();
type Definition = z.infer<typeof definition>;
export function createForm(
  db: Database,
  ownerId: string,
  input: Definition,
  maximum: number,
) {
  return db.transaction(async (tx) => {
    if (maximum) {
      await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, ownerId))
        .for("update");
      const [row] = await tx
        .select({ total: count() })
        .from(forms)
        .where(eq(forms.ownerId, ownerId));
      if (row!.total >= maximum) return null;
    }
    const [form] = await tx
      .insert(forms)
      .values({
        name: input.name,
        ownerId,
        publicId: generateEndpoint(),
      })
      .returning();
    if (!form) throw Error("Form insert failed");
    await tx
      .insert(versions)
      .values({ formId: form.id, version: form.version, fields: input.fields });
    return {
      ...form,
      fields: input.fields,
      submissionCount: 0,
      lastResponse: null,
    };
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
      .select({ version: forms.version, status: forms.status })
      .from(forms)
      .where(and(eq(forms.id, id), eq(forms.ownerId, ownerId)))
      .for("update");
    if (!old) return "missing";
    if (old.status === "archived") return "archived";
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

export const actionSchema = z.enum([
  "pause",
  "resume",
  "archive",
  "restore",
  "regenerate",
]);
export function changeLifecycle(
  db: Database,
  ownerId: string,
  id: string,
  action: z.infer<typeof actionSchema>,
  expectedPublicId?: string,
) {
  return db.transaction(async (tx) => {
    const owned = and(eq(forms.id, id), eq(forms.ownerId, ownerId));
    const [form] = await tx.select().from(forms).where(owned).for("update");
    if (!form) return "missing";
    if (
      action === "restore"
        ? form.status !== "archived"
        : form.status === "archived"
    )
      return "conflict";
    if (action === "regenerate" && form.publicId !== expectedPublicId)
      return "stale";
    if (
      (action === "pause" && form.status === "paused") ||
      (action === "resume" && form.status === "active")
    )
      return form;
    const changes: Partial<typeof forms.$inferInsert> =
      action === "regenerate"
        ? { publicId: generateEndpoint(), endpointRotatedAt: new Date() }
        : {
            status:
              action === "archive"
                ? "archived"
                : action === "resume"
                  ? "active"
                  : "paused",
            archivedAt: action === "archive" ? new Date() : null,
          };
    const [saved] = await tx
      .update(forms)
      .set(changes)
      .where(owned)
      .returning();
    if (!saved) throw Error("Lifecycle update failed");
    return saved;
  });
}
