import { fingerprint, previousSubmission } from "../ingestion/idempotency";
import { Hono } from "hono";
import { validate } from "@open-forms/shared";
import { parseSubmissionRequest } from "../ingestion/parser";
import { and, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { submissions, forms, versions } from "../db/schema";
import type { Database } from "../db/client";

const target = alias(forms, "target");

export function ingestion(db: Database) {
  return new Hono().post("/:publicId", async (c) => {
    const type = c.req
      .header("content-type")
      ?.split(";")[0]
      ?.trim()
      .toLowerCase();
    if (
      !type ||
      ![
        "application/json",
        "application/x-www-form-urlencoded",
        "multipart/form-data",
      ].includes(type)
    )
      return c.json({ error: "Expected JSON or form data" }, 415);
    const key = c.req.header("Idempotency-Key");
    if (key !== undefined && !/^[a-zA-Z0-9._:-]{1,128}$/.test(key))
      return c.json({ error: "Invalid Idempotency-Key" }, 400);

    const parsed = await parseSubmissionRequest(c.req.raw);
    if (!parsed.ok)
      return c.json(
        { error: parsed.message },
        parsed.code === "PAYLOAD_TOO_LARGE" ? 413 : 400,
      );
    if (parsed.data.files.length)
      return c.json({ error: "File uploads are not supported" }, 415);
    const fields = parsed.data.fields;
    const hash = key ? fingerprint(fields) : null;
    return db.transaction(async (tx) => {
      const [form] = await tx
        .select({
          id: target.id,
          version: target.version,
          status: target.status,
          receipt: {
            id: submissions.id,
            version: submissions.version,
            requestHash: submissions.requestHash,
          },
        })
        .from(target)
        .leftJoin(
          submissions,
          key
            ? and(
                eq(target.id, submissions.formId),
                eq(submissions.idempotencyKey, key),
              )
            : sql`false`,
        )
        .where(eq(target.publicId, c.req.param("publicId")))
        .for("share", { of: target });
      if (!form || form.status === "archived")
        return c.json({ error: "Unknown form" }, 404);
      function replay(previous: {
        id: string;
        version: number;
        requestHash: string | null;
      }) {
        if (previous.requestHash !== hash)
          return c.json(
            { error: "Idempotency key already used with different fields" },
            409,
          );
        c.header("Idempotency-Replayed", "true");
        return c.json(
          { id: previous.id, received: true, version: previous.version },
          201,
        );
      }
      if (form.receipt) return replay(form.receipt);
      if (form.status === "paused") {
        const previous = key && (await previousSubmission(tx, form.id, key));
        return previous
          ? replay(previous)
          : c.json({ error: "Form is paused", code: "FORM_PAUSED" }, 403);
      }
      const [schema] = await tx
        .select({ fields: versions.fields })
        .from(versions)
        .where(
          and(eq(versions.formId, form.id), eq(versions.version, form.version)),
        );
      if (!schema) throw Error("Missing schema");
      const { body } = validate(schema.fields, fields);
      if (body.entry) {
        const [saved] = await tx
          .insert(submissions)
          .values({
            formId: form.id,
            version: form.version,
            payload: body.entry.values,
            idempotencyKey: key ?? null,
            requestHash: hash,
          })
          .onConflictDoNothing({
            target: [submissions.formId, submissions.idempotencyKey],
          })
          .returning({ id: submissions.id });
        if (saved)
          return c.json(
            { id: saved.id, received: true, version: form.version },
            201,
          );
      }
      const previous = key && (await previousSubmission(tx, form.id, key));
      if (previous) return replay(previous);
      if (!body.entry) return c.json(body, 422);
      throw Error("Submission conflict without a stored result");
    });
  });
}
