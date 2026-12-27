import { fingerprint, previousSubmission } from "../ingestion/idempotency";
import { Hono } from "hono";
import { validate } from "@open-forms/shared";
import { parseSubmissionRequest } from "../ingestion/parser";
import { submissions } from "../db/schema";
import type { Database } from "../db/client";
import { resolveForm } from "./forms";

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
    const form = await resolveForm(db, c.req.param("publicId"));
    if (!form) return c.json({ error: "Unknown form" }, 404);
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
    const { body } = validate(form.fields, fields);
    if (body.entry) {
      const [saved] = await db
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
    if (key) {
      const previous = await previousSubmission(db, form.id, key);
      if (previous) {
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
    }
    if (!body.entry) return c.json(body, 422);
    throw Error("Submission conflict without a stored result");
  });
}
