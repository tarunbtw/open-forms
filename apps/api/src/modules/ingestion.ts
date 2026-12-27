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
    const { body } = validate(form.fields, parsed.data.fields);
    if (!body.entry) return c.json(body, 422);
    const [saved] = await db
      .insert(submissions)
      .values({
        formId: form.id,
        version: form.version,
        payload: body.entry.values,
      })
      .returning({ id: submissions.id });
    if (!saved) throw Error("Submission insert failed");
    return c.json({ id: saved.id, received: true, version: form.version }, 201);
  });
}
