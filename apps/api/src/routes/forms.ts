import { zValidator } from "@hono/zod-validator";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { nanoid } from "nanoid";
import {
  createFormInputSchema,
  createSchemaVersionInputSchema,
  ERROR_CODES,
  getPlan,
  slugify,
  updateFormInputSchema,
  type PlanTier,
} from "@formsy/shared";
import { requireSession, type AppVariables } from "../auth/middleware";
import { encryptAesGcm, generateApiKey } from "../crypto";
import { schema } from "../db/client";
import type { WorkerBindings } from "../env";
import { runIngestionPipeline } from "../ingestion/pipeline";
import { createRateLimitService } from "../ratelimit";

function serializeForm(form: typeof schema.forms.$inferSelect) {
  return {
    id: form.id,
    publicId: form.publicId,
    publishableKey: form.publishableKey,
    userId: form.userId,
    name: form.name,
    slug: form.slug,
    isActive: form.isActive,
    validationMode: form.validationMode,
    activeSchemaVersionId: form.activeSchemaVersionId,
    allowedOrigins: form.allowedOrigins,
    redirectUrl: form.redirectUrl,
    honeypotField: form.honeypotField,
    captchaProvider: form.captchaProvider,
    captchaSiteKey: form.captchaSiteKey,
    hasCaptchaSecret: Boolean(form.captchaSecretEncrypted),
    gdprAnonymizeIp: form.gdprAnonymizeIp,
    retentionDays: form.retentionDays,
    rateLimitPerIpPerMin: form.rateLimitPerIpPerMin,
    emailNotifyMode: form.emailNotifyMode,
    emailRecipients: form.emailRecipients,
    cooldownMinutes: form.cooldownMinutes,
    lastInstantEmailAt: form.lastInstantEmailAt?.toISOString() ?? null,
    pendingDigestCount: form.pendingDigestCount,
    createdAt: form.createdAt.toISOString(),
    updatedAt: form.updatedAt.toISOString(),
  };
}

export const formRoutes = new Hono<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>()
  .use("*", requireSession)
  .get("/", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const rows = await db
      .select()
      .from(schema.forms)
      .where(eq(schema.forms.userId, user.id))
      .orderBy(desc(schema.forms.createdAt));

    const stats = await db
      .select({
        formId: schema.submissions.formId,
        totalClean: sql<number>`count(*) filter (where ${schema.submissions.status} != 'spam')::int`,
        unreadCount: sql<number>`count(*) filter (where ${schema.submissions.status} = 'unread')::int`,
        spamCount: sql<number>`count(*) filter (where ${schema.submissions.status} = 'spam')::int`,
      })
      .from(schema.submissions)
      .innerJoin(schema.forms, eq(schema.submissions.formId, schema.forms.id))
      .where(eq(schema.forms.userId, user.id))
      .groupBy(schema.submissions.formId);

    const statsMap = new Map(stats.map((s) => [s.formId, s]));
    return c.json({
      forms: rows.map((form) => ({
        ...serializeForm(form),
        stats: statsMap.get(form.id) ?? {
          formId: form.id,
          totalClean: 0,
          unreadCount: 0,
          spamCount: 0,
        },
      })),
    });
  })
  .post("/", zValidator("json", createFormInputSchema), async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const input = c.req.valid("json");

    const [sub] = await db
      .select({ planTier: schema.subscriptions.planTier, status: schema.subscriptions.status })
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, user.id))
      .limit(1);
    const tier: PlanTier = sub && sub.status === "active" ? sub.planTier : "free";
    const plan = getPlan(tier);

    if (plan.maxForms !== null) {
      const [formCount] = await db
        .select({ total: count() })
        .from(schema.forms)
        .where(eq(schema.forms.userId, user.id));
      if ((formCount?.total ?? 0) >= plan.maxForms) {
        return c.json(
          {
            error: {
              code: ERROR_CODES.FORM_LIMIT_REACHED,
              message: `${plan.name} plan allows up to ${plan.maxForms} forms. Upgrade to create more.`,
            },
          },
          403
        );
      }
    }

    const baseSlug = input.slug ?? slugify(input.name);
    const [existingSlug] = await db
      .select({ id: schema.forms.id })
      .from(schema.forms)
      .where(and(eq(schema.forms.userId, user.id), eq(schema.forms.slug, baseSlug)))
      .limit(1);
    const slug = existingSlug ? `${baseSlug}-${nanoid(4).toLowerCase()}` : baseSlug;

    const publicId = nanoid(12);
    const publishableKey = generateApiKey("publishable");
    const recipients =
      input.emailRecipients.length > 0 ? input.emailRecipients : [user.email];

    const [createdForm] = await db
      .insert(schema.forms)
      .values({
        publicId,
        publishableKey,
        userId: user.id,
        name: input.name,
        slug,
        validationMode: input.validationMode,
        allowedOrigins: input.allowedOrigins,
        redirectUrl: input.redirectUrl ?? null,
        honeypotField: input.honeypotField,
        gdprAnonymizeIp: input.gdprAnonymizeIp,
        retentionDays: input.retentionDays ?? null,
        rateLimitPerIpPerMin: input.rateLimitPerIpPerMin,
        emailNotifyMode: input.emailNotifyMode,
        emailRecipients: recipients,
        cooldownMinutes: input.cooldownMinutes,
      })
      .returning();

    if (!createdForm) {
      return c.json(
        { error: { code: ERROR_CODES.INTERNAL_ERROR, message: "Failed to create form" } },
        500
      );
    }

    const [initialSchema] = await db
      .insert(schema.formSchemaVersions)
      .values({
        formId: createdForm.id,
        version: 1,
        fields: input.fields,
      })
      .returning();

    const [finalForm] = await db
      .update(schema.forms)
      .set({
        activeSchemaVersionId: initialSchema?.id ?? null,
        updatedAt: new Date(),
      })
      .where(eq(schema.forms.id, createdForm.id))
      .returning();

    return c.json(
      {
        form: serializeForm(finalForm ?? createdForm),
        activeSchema: initialSchema ?? null,
      },
      201
    );
  })
  .get("/:id", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const [form] = await db
      .select()
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);

    if (!form) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }

    const activeSchema = form.activeSchemaVersionId
      ? (
          await db
            .select()
            .from(schema.formSchemaVersions)
            .where(eq(schema.formSchemaVersions.id, form.activeSchemaVersionId))
            .limit(1)
        )[0] ?? null
      : null;

    return c.json({
      form: serializeForm(form),
      activeSchema,
    });
  })
  .patch("/:id", zValidator("json", updateFormInputSchema), async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const input = c.req.valid("json");

    const [existing] = await db
      .select()
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);

    if (!existing) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }

    let captchaSecretEncrypted = existing.captchaSecretEncrypted;
    if (input.captchaSecret === null) {
      captchaSecretEncrypted = null;
    } else if (typeof input.captchaSecret === "string" && input.captchaSecret.trim().length > 0) {
      captchaSecretEncrypted = await encryptAesGcm(
        input.captchaSecret.trim(),
        c.env.ENCRYPTION_MASTER_KEY
      );
    }

    const [updated] = await db
      .update(schema.forms)
      .set({
        name: input.name ?? existing.name,
        isActive: input.isActive ?? existing.isActive,
        validationMode: input.validationMode ?? existing.validationMode,
        allowedOrigins: input.allowedOrigins ?? existing.allowedOrigins,
        redirectUrl:
          input.redirectUrl === undefined ? existing.redirectUrl : input.redirectUrl,
        honeypotField: input.honeypotField ?? existing.honeypotField,
        captchaProvider: input.captchaProvider ?? existing.captchaProvider,
        captchaSiteKey:
          input.captchaSiteKey === undefined ? existing.captchaSiteKey : input.captchaSiteKey,
        captchaSecretEncrypted,
        gdprAnonymizeIp: input.gdprAnonymizeIp ?? existing.gdprAnonymizeIp,
        retentionDays:
          input.retentionDays === undefined ? existing.retentionDays : input.retentionDays,
        rateLimitPerIpPerMin: input.rateLimitPerIpPerMin ?? existing.rateLimitPerIpPerMin,
        emailNotifyMode: input.emailNotifyMode ?? existing.emailNotifyMode,
        emailRecipients: input.emailRecipients ?? existing.emailRecipients,
        cooldownMinutes: input.cooldownMinutes ?? existing.cooldownMinutes,
        updatedAt: new Date(),
      })
      .where(eq(schema.forms.id, existing.id))
      .returning();

    return c.json({ form: serializeForm(updated ?? existing) });
  })
  .post("/:id/rotate-publishable-key", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const [existing] = await db
      .select({ id: schema.forms.id })
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);
    if (!existing) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }
    const [updated] = await db
      .update(schema.forms)
      .set({
        publishableKey: generateApiKey("publishable"),
        updatedAt: new Date(),
      })
      .where(eq(schema.forms.id, existing.id))
      .returning();
    return c.json({ form: serializeForm(updated!) });
  })
  .delete("/:id", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const [existing] = await db
      .select({ id: schema.forms.id })
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);
    if (!existing) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }
    const files = await db
      .select({ r2ObjectKey: schema.submissionFiles.r2ObjectKey })
      .from(schema.submissionFiles)
      .where(eq(schema.submissionFiles.formId, existing.id));
    if (files.length > 0) {
      await Promise.allSettled(files.map((f) => c.env.FILES_BUCKET.delete(f.r2ObjectKey)));
    }
    await db.delete(schema.forms).where(eq(schema.forms.id, existing.id));
    return c.json({ deleted: true });
  })
  .get("/:id/schemas", async (c) => {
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
    const versions = await db
      .select()
      .from(schema.formSchemaVersions)
      .where(eq(schema.formSchemaVersions.formId, form.id))
      .orderBy(desc(schema.formSchemaVersions.version));
    return c.json({ versions });
  })
  .post("/:id/schemas", zValidator("json", createSchemaVersionInputSchema), async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const input = c.req.valid("json");
    const [form] = await db
      .select()
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);
    if (!form) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }
    const [latest] = await db
      .select({ version: schema.formSchemaVersions.version })
      .from(schema.formSchemaVersions)
      .where(eq(schema.formSchemaVersions.formId, form.id))
      .orderBy(desc(schema.formSchemaVersions.version))
      .limit(1);
    const nextVersion = (latest?.version ?? 0) + 1;
    const [createdVersion] = await db
      .insert(schema.formSchemaVersions)
      .values({
        formId: form.id,
        version: nextVersion,
        fields: input.fields,
      })
      .returning();

    const [updatedForm] = await db
      .update(schema.forms)
      .set({
        activeSchemaVersionId: createdVersion?.id ?? form.activeSchemaVersionId,
        validationMode: input.validationMode ?? form.validationMode,
        updatedAt: new Date(),
      })
      .where(eq(schema.forms.id, form.id))
      .returning();

    return c.json(
      {
        version: createdVersion,
        form: serializeForm(updatedForm ?? form),
      },
      201
    );
  })
  .post("/:id/playground", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const [form] = await db
      .select({ id: schema.forms.id, publicId: schema.forms.publicId })
      .from(schema.forms)
      .where(and(eq(schema.forms.id, formId), eq(schema.forms.userId, user.id)))
      .limit(1);
    if (!form) {
      return c.json(
        { error: { code: ERROR_CODES.FORM_NOT_FOUND, message: "Form not found" } },
        404
      );
    }
    const startedAt = Date.now();
    const rateLimiter = createRateLimitService(c.env);
    const result = await runIngestionPipeline({
      req: c.req.raw,
      publicId: form.publicId,
      db,
      env: c.env,
      rateLimiter,
      skipAuthForPlayground: true,
      skipRateLimitForPlayground: true,
      skipCaptchaForPlayground: true,
      scheduleBackground: (promise) => {
        try {
          c.executionCtx.waitUntil(promise);
        } catch {
          void promise;
        }
      },
    });
    const latencyMs = Date.now() - startedAt;
    return c.json({
      httpStatus: result.status,
      latencyMs,
      body: result.json ?? { redirectUrl: result.redirectUrl },
    });
  });
