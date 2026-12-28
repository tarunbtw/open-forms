import type { quotas } from "./ingestion/limits";
import { Hono } from "hono";
import { z } from "zod";
import type { Database } from "./db/client";
import { removeForm } from "./modules/deletion";
import {
  createForm,
  changeLifecycle,
  actionSchema,
  definition,
  markRead,
  reviseForm,
} from "./modules/forms";
import { detail, overview, inboxPage, formPage } from "./modules/pages";
import { exportEntries } from "./modules/exports";
const uuid = z.string().uuid();
const change = definition.extend({ version: z.number().int().positive() });

export function workspaceRoutes(db: Database, caps: ReturnType<typeof quotas>) {
  const app = new Hono<{ Variables: { userId: string } }>();
  app.delete("/forms/:id", async (c) => {
    const id = c.req.param("id");
    const body = z
      .object({ name: z.string(), archivedAt: z.string().datetime() })
      .strict()
      .safeParse(await c.req.json().catch(() => null));
    if (!uuid.safeParse(id).success || !body.success)
      return c.json({ error: "Confirm the archived form name." }, 400);
    const result = await removeForm(
      db,
      c.get("userId"),
      id,
      body.data.name,
      body.data.archivedAt,
    );
    if (result === "missing") return c.json({ error: "Form not found." }, 404);
    if (result === "changed")
      return c.json(
        { error: "Check the name and archive status, then reload." },
        409,
      );
    return c.body(null, 204);
  });
  app.get("/dashboard", async (c) =>
    c.json({
      ...(await overview(db, c.get("userId"), c.req.query("zone") ?? "UTC")),
      formLimit: caps.forms,
      submissionLimit: caps.submissions,
    }),
  );
  app.get("/forms", async (c) =>
    c.json(await formPage(db, c.get("userId"), c.req.query())),
  );
  app.get("/forms/:id", async (c) =>
    c.json(await detail(db, c.get("userId"), c.req.param("id"))),
  );
  app.get("/submissions", async (c) =>
    c.json(await inboxPage(db, c.get("userId"), null, c.req.query())),
  );
  app.get("/forms/:id/submissions", async (c) =>
    c.json(
      await inboxPage(db, c.get("userId"), c.req.param("id"), c.req.query()),
    ),
  );
  app.get("/submissions/export", (c) =>
    exportEntries(db, c.get("userId"), null, c.req.query(), c.req.raw.signal),
  );
  app.get("/forms/:id/submissions/export", (c) =>
    exportEntries(
      db,
      c.get("userId"),
      c.req.param("id"),
      c.req.query(),
      c.req.raw.signal,
    ),
  );
  app.post("/forms", async (c) => {
    const input = definition.safeParse(await c.req.json().catch(() => null));
    if (!input.success)
      return c.json(
        { error: input.error.issues[0]?.message ?? "Invalid schema" },
        422,
      );
    const form = await createForm(db, c.get("userId"), input.data, caps.forms);
    if (!form)
      return c.json(
        {
          code: "FORM_LIMIT",
          error:
            "Form limit reached. Archived forms also count toward your limit.",
        },
        409,
      );
    return c.json(form, 201);
  });
  app.post("/forms/:id/:action", async (c) => {
    const { id, action } = c.req.param();
    if (!uuid.safeParse(id).success)
      return c.json({ error: "Invalid ID" }, 400);
    const parsed = actionSchema.safeParse(action);
    if (!parsed.success) return c.notFound();
    let expected: string | undefined;
    if (parsed.data === "regenerate") {
      const body = z
        .object({ expectedPublicId: z.string().min(1).max(128) })
        .strict()
        .safeParse(await c.req.json().catch(() => null));
      if (!body.success)
        return c.json({ error: "Supply the current endpoint ID" }, 400);
      expected = body.data.expectedPublicId;
    }
    const result = await changeLifecycle(
      db,
      c.get("userId"),
      id,
      parsed.data,
      expected,
    );
    if (result === "missing") return c.json({ error: "Form not found" }, 404);
    if (result === "conflict")
      return c.json(
        { error: "Action unavailable for the current form status." },
        409,
      );
    if (result === "stale")
      return c.json({ error: "The endpoint has already changed." }, 409);
    return c.json(result);
  });
  app.patch("/forms/:id", async (c) => {
    const id = c.req.param("id");
    if (!uuid.safeParse(id).success)
      return c.json({ error: "Invalid ID" }, 400);
    const input = change.safeParse(await c.req.json().catch(() => null));
    if (!input.success)
      return c.json(
        { error: input.error.issues[0]?.message ?? "Invalid schema" },
        422,
      );
    const result = await reviseForm(
      db,
      c.get("userId"),
      id,
      input.data,
      input.data.version,
    );
    if (result === "missing") return c.json({ error: "Form not found" }, 404);
    if (result === "archived")
      return c.json({ error: "Restore the form before editing." }, 409);
    if (result === "conflict")
      return c.json(
        { error: "Schema changed. Reload before editing again." },
        409,
      );
    return c.json(result);
  });
  app.patch("/forms/:formId/submissions/:id/read", async (c) => {
    const { formId, id } = c.req.param();
    if (!uuid.safeParse(id).success || !uuid.safeParse(formId).success)
      return c.json({ error: "Invalid ID" }, 400);
    const row = await markRead(db, c.get("userId"), formId, id);
    return row ? c.json(row) : c.json({ error: "Submission not found" }, 404);
  });
  return app;
}
