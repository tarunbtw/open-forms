import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, gte, ilike, inArray, lte, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import {
  bulkSubmissionsInputSchema,
  DOWNLOAD_TOKEN_TTL_SECONDS,
  ERROR_CODES,
  type SubmissionStatus,
} from "@formsy/shared";
import { requireSession, type AppVariables } from "../auth/middleware";
import {
  decryptAesGcm,
  signDownloadToken,
  verifyDownloadToken,
} from "../crypto";
import { currentPeriodKey, schema } from "../db/client";
import { normalizeUrl, type WorkerBindings } from "../env";
import { escapeCsvCell } from "../security";
import { deleteFilesFromR2 } from "../storage/r2";

export const submissionRoutes = new Hono<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>()
  .use("*", requireSession)
  .get("/:id/submissions", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");

    const [form] = await db
      .select({ id: schema.forms.id })
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);

    if (!form) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }

    const statusParam = c.req.query("status") ?? "inbox";
    const queryText = c.req.query("q")?.trim() ?? "";
    const fromParam = c.req.query("from");
    const toParam = c.req.query("to");
    const filterKey = c.req.query("fieldKey")?.trim();
    const filterValue = c.req.query("fieldValue")?.trim();
    const page = Math.max(1, Number(c.req.query("page") ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") ?? 25) || 25));
    const offset = (page - 1) * limit;

    const conditions = [eq(schema.submissions.formId, form.id)];
    if (statusParam === "inbox") {
      conditions.push(ne(schema.submissions.status, "spam"));
      conditions.push(ne(schema.submissions.status, "archived"));
    } else if (
      statusParam === "unread" ||
      statusParam === "read" ||
      statusParam === "archived" ||
      statusParam === "spam"
    ) {
      conditions.push(eq(schema.submissions.status, statusParam as SubmissionStatus));
    }

    if (queryText) {
      conditions.push(ilike(schema.submissions.searchText, `%${queryText}%`));
    }
    if (fromParam && !Number.isNaN(Date.parse(fromParam))) {
      conditions.push(gte(schema.submissions.createdAt, new Date(fromParam)));
    }
    if (toParam && !Number.isNaN(Date.parse(toParam))) {
      conditions.push(lte(schema.submissions.createdAt, new Date(toParam)));
    }
    if (filterKey && filterValue) {
      const jsonFragment = JSON.stringify({ [filterKey]: filterValue });
      conditions.push(sql`${schema.submissions.payload} @> ${jsonFragment}::jsonb`);
    }

    const whereClause = and(...conditions);

    const [totalRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.submissions)
      .where(whereClause);

    const rows = await db
      .select()
      .from(schema.submissions)
      .where(whereClause)
      .orderBy(desc(schema.submissions.createdAt))
      .limit(limit)
      .offset(offset);

    const subIds = rows.map((r) => r.id);
    const files =
      subIds.length > 0
        ? await db
            .select({
              id: schema.submissionFiles.id,
              submissionId: schema.submissionFiles.submissionId,
              fieldKey: schema.submissionFiles.fieldKey,
              originalName: schema.submissionFiles.originalName,
              mimeType: schema.submissionFiles.mimeType,
              sizeBytes: schema.submissionFiles.sizeBytes,
            })
            .from(schema.submissionFiles)
            .where(inArray(schema.submissionFiles.submissionId, subIds))
        : [];

    const filesBySub = new Map<string, typeof files>();
    for (const file of files) {
      const list = filesBySub.get(file.submissionId) ?? [];
      list.push(file);
      filesBySub.set(file.submissionId, list);
    }

    return c.json({
      items: rows.map((row) => ({
        id: row.id,
        formId: row.formId,
        schemaVersionId: row.schemaVersionId,
        status: row.status,
        payload: row.payload,
        encryptedFieldKeys: Object.keys(row.encryptedFields),
        files: filesBySub.get(row.id) ?? [],
        spamScore: row.spamScore,
        spamReasons: row.spamReasons,
        submitterIp: row.submitterIp,
        country: row.country,
        userAgent: row.userAgent,
        origin: row.origin,
        createdAt: row.createdAt.toISOString(),
      })),
      page,
      limit,
      total: totalRow?.total ?? 0,
    });
  })
  .get("/:id/submissions/export", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const format = c.req.query("format") === "json" ? "json" : "csv";
    const statusParam = c.req.query("status") ?? "inbox";

    const [form] = await db
      .select({ id: schema.forms.id, slug: schema.forms.slug })
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);

    if (!form) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }

    const conditions = [eq(schema.submissions.formId, form.id)];
    if (statusParam === "inbox") {
      conditions.push(ne(schema.submissions.status, "spam"));
    } else if (
      statusParam === "unread" ||
      statusParam === "read" ||
      statusParam === "archived" ||
      statusParam === "spam"
    ) {
      conditions.push(eq(schema.submissions.status, statusParam as SubmissionStatus));
    }

    const rows = await db
      .select()
      .from(schema.submissions)
      .where(and(...conditions))
      .orderBy(desc(schema.submissions.createdAt))
      .limit(5000);

    if (format === "json") {
      const jsonBody = JSON.stringify(
        rows.map((r) => ({
          id: r.id,
          status: r.status,
          createdAt: r.createdAt.toISOString(),
          origin: r.origin,
          country: r.country,
          spamScore: r.spamScore,
          data: r.payload,
          encryptedFieldKeys: Object.keys(r.encryptedFields),
        })),
        null,
        2
      );
      return new Response(jsonBody, {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="${form.slug}-submissions.json"`,
        },
      });
    }

    const fieldKeys = new Set<string>();
    for (const row of rows) {
      for (const k of Object.keys(row.payload)) {
        fieldKeys.add(k);
      }
    }
    const sortedKeys = Array.from(fieldKeys).sort();
    const headerRow = ["id", "status", "created_at", "origin", "country", "spam_score", ...sortedKeys];
    const lines = [headerRow.map((cell) => escapeCsvCell(cell)).join(",")];
    for (const row of rows) {
      const values = [
        row.id,
        row.status,
        row.createdAt.toISOString(),
        row.origin ?? "",
        row.country ?? "",
        row.spamScore,
        ...sortedKeys.map((k) => row.payload[k] ?? ""),
      ];
      lines.push(values.map((v) => escapeCsvCell(v)).join(","));
    }

    return new Response(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${form.slug}-submissions.csv"`,
      },
    });
  })
  .get("/:id/submissions/:subId", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const subId = c.req.param("subId");
    const decrypt = c.req.query("decrypt") === "true";

    const [form] = await db
      .select({ id: schema.forms.id })
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);

    if (!form) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }

    const [submission] = await db
      .select()
      .from(schema.submissions)
      .where(and(eq(schema.submissions.id, subId), eq(schema.submissions.formId, form.id)))
      .limit(1);

    if (!submission) {
      return c.json(
        { error: { code: ERROR_CODES.NOT_FOUND, message: "Submission not found" } },
        404
      );
    }

    const decryptedFields: Record<string, string> = {};
    if (decrypt) {
      for (const [key, envelope] of Object.entries(submission.encryptedFields)) {
        try {
          decryptedFields[key] = await decryptAesGcm(envelope, c.env.ENCRYPTION_MASTER_KEY);
        } catch {
          decryptedFields[key] = "[decryption error]";
        }
      }
    }

    const files = await db
      .select()
      .from(schema.submissionFiles)
      .where(eq(schema.submissionFiles.submissionId, submission.id));

    const exp = Math.floor(Date.now() / 1000) + DOWNLOAD_TOKEN_TTL_SECONDS;
    const apiBase = normalizeUrl(c.env.BETTER_AUTH_URL);
    const filesWithUrls = await Promise.all(
      files.map(async (f) => {
        const token = await signDownloadToken(
          { fileId: f.id, userId: user.id, exp },
          c.env.DOWNLOAD_SIGNING_SECRET
        );
        return {
          id: f.id,
          fieldKey: f.fieldKey,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          sha256Checksum: f.sha256Checksum,
          downloadUrl: `${apiBase}/api/files/${f.id}/download?token=${encodeURIComponent(token)}`,
        };
      })
    );

    return c.json({
      submission: {
        id: submission.id,
        formId: submission.formId,
        schemaVersionId: submission.schemaVersionId,
        status: submission.status,
        payload: submission.payload,
        encryptedFieldKeys: Object.keys(submission.encryptedFields),
        decryptedFields: decrypt ? decryptedFields : null,
        files: filesWithUrls,
        spamScore: submission.spamScore,
        spamReasons: submission.spamReasons,
        submitterIp: submission.submitterIp,
        country: submission.country,
        userAgent: submission.userAgent,
        origin: submission.origin,
        createdAt: submission.createdAt.toISOString(),
      },
    });
  })
  .patch("/:id/submissions/bulk", zValidator("json", bulkSubmissionsInputSchema), async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const { ids, action } = c.req.valid("json");

    const [form] = await db
      .select({ id: schema.forms.id })
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);

    if (!form) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }

    if (action === "delete") {
      const files = await db
        .select({
          r2ObjectKey: schema.submissionFiles.r2ObjectKey,
          sizeBytes: schema.submissionFiles.sizeBytes,
        })
        .from(schema.submissionFiles)
        .where(
          and(
            eq(schema.submissionFiles.formId, form.id),
            inArray(schema.submissionFiles.submissionId, ids)
          )
        );
      if (files.length > 0) {
        await deleteFilesFromR2(
          c.env.FILES_BUCKET,
          files.map((f) => f.r2ObjectKey)
        );
        const freed = files.reduce((sum, f) => sum + f.sizeBytes, 0);
        await db
          .update(schema.usagePeriods)
          .set({
            storageBytes: sql`GREATEST(0, ${schema.usagePeriods.storageBytes} - ${freed})`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.usagePeriods.userId, user.id),
              eq(schema.usagePeriods.periodKey, currentPeriodKey())
            )
          );
      }
      const deleted = await db
        .delete(schema.submissions)
        .where(and(eq(schema.submissions.formId, form.id), inArray(schema.submissions.id, ids)))
        .returning({ id: schema.submissions.id });
      return c.json({ affected: deleted.length });
    }

    const nextStatus: SubmissionStatus =
      action === "restore_spam" ? "unread" : action;
    const updated = await db
      .update(schema.submissions)
      .set({ status: nextStatus })
      .where(and(eq(schema.submissions.formId, form.id), inArray(schema.submissions.id, ids)))
      .returning({ id: schema.submissions.id });

    return c.json({ affected: updated.length });
  });

export const fileDownloadRoutes = new Hono<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>().get("/:fileId/download", async (c) => {
  const db = c.get("db");
  const fileId = c.req.param("fileId");
  const token = c.req.query("token");

  let authorizedUserId: string | null = null;
  if (token) {
    const claims = await verifyDownloadToken(token, c.env.DOWNLOAD_SIGNING_SECRET);
    if (claims && claims.fileId === fileId) {
      authorizedUserId = claims.userId;
    }
  } else {
    const session = await c.get("auth").api.getSession({ headers: c.req.raw.headers });
    authorizedUserId = session?.user?.id ?? null;
  }

  if (!authorizedUserId) {
    return c.json(
      { error: { code: ERROR_CODES.UNAUTHORIZED, message: "Valid download token required" } },
      401
    );
  }

  const [record] = await db
    .select({
      r2ObjectKey: schema.submissionFiles.r2ObjectKey,
      originalName: schema.submissionFiles.originalName,
      mimeType: schema.submissionFiles.mimeType,
      ownerId: schema.forms.userId,
    })
    .from(schema.submissionFiles)
    .innerJoin(schema.forms, eq(schema.submissionFiles.formId, schema.forms.id))
    .where(eq(schema.submissionFiles.id, fileId))
    .limit(1);

  if (!record || record.ownerId !== authorizedUserId) {
    return c.json(
      { error: { code: ERROR_CODES.NOT_FOUND, message: "File not found" } },
      404
    );
  }

  const object = await c.env.FILES_BUCKET.get(record.r2ObjectKey);
  if (!object) {
    return c.json(
      { error: { code: ERROR_CODES.NOT_FOUND, message: "File object not found in storage" } },
      404
    );
  }

  return new Response(object.body as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": record.mimeType,
      "Content-Disposition": `attachment; filename="${record.originalName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
