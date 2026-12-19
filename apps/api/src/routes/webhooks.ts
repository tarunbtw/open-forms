import { zValidator } from "@hono/zod-validator";
import { and, count, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  createWebhookInputSchema,
  ERROR_CODES,
  getPlan,
  updateWebhookInputSchema,
  type PlanTier,
} from "@formsy/shared";
import { requireSession, type AppVariables } from "../auth/middleware";
import { encryptAesGcm, generateApiKey } from "../crypto";
import { schema } from "../db/client";
import type { WorkerBindings } from "../env";
import { dispatchWebhookDelivery } from "../outbox/webhooks";
import { assertSafeWebhookUrl } from "../security";

export const webhookRoutes = new Hono<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>()
  .use("*", requireSession)
  .get("/:id/webhooks", async (c) => {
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

    const endpoints = await db
      .select({
        id: schema.webhookEndpoints.id,
        formId: schema.webhookEndpoints.formId,
        url: schema.webhookEndpoints.url,
        isActive: schema.webhookEndpoints.isActive,
        events: schema.webhookEndpoints.events,
        createdAt: schema.webhookEndpoints.createdAt,
        updatedAt: schema.webhookEndpoints.updatedAt,
      })
      .from(schema.webhookEndpoints)
      .where(eq(schema.webhookEndpoints.formId, form.id))
      .orderBy(desc(schema.webhookEndpoints.createdAt));

    return c.json({ webhooks: endpoints });
  })
  .post("/:id/webhooks", zValidator("json", createWebhookInputSchema), async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const input = c.req.valid("json");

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

    const [sub] = await db
      .select({ planTier: schema.subscriptions.planTier, status: schema.subscriptions.status })
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, user.id))
      .limit(1);
    const tier: PlanTier = sub && sub.status === "active" ? sub.planTier : "free";
    const plan = getPlan(tier);

    const [existingCount] = await db
      .select({ total: count() })
      .from(schema.webhookEndpoints)
      .where(eq(schema.webhookEndpoints.formId, form.id));
    if ((existingCount?.total ?? 0) >= plan.maxWebhooksPerForm) {
      return c.json(
        {
          error: {
            code: ERROR_CODES.WEBHOOK_LIMIT_REACHED,
            message: `${plan.name} plan allows up to ${plan.maxWebhooksPerForm} webhook(s) per form`,
          },
        },
        403
      );
    }

    const safety = assertSafeWebhookUrl(input.url);
    if (!safety.safe) {
      return c.json(
        {
          error: {
            code: ERROR_CODES.SSRF_BLOCKED,
            message: safety.reason,
          },
        },
        400
      );
    }

    const signingSecret = generateApiKey("webhookSecret");
    const secretEncrypted = await encryptAesGcm(signingSecret, c.env.ENCRYPTION_MASTER_KEY);

    const [created] = await db
      .insert(schema.webhookEndpoints)
      .values({
        formId: form.id,
        url: safety.url.href,
        secretEncrypted,
        isActive: input.isActive,
        events: input.events,
      })
      .returning({
        id: schema.webhookEndpoints.id,
        formId: schema.webhookEndpoints.formId,
        url: schema.webhookEndpoints.url,
        isActive: schema.webhookEndpoints.isActive,
        events: schema.webhookEndpoints.events,
        createdAt: schema.webhookEndpoints.createdAt,
        updatedAt: schema.webhookEndpoints.updatedAt,
      });

    return c.json({ webhook: created, signingSecret }, 201);
  })
  .patch("/:id/webhooks/:webhookId", zValidator("json", updateWebhookInputSchema), async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const webhookId = c.req.param("webhookId");
    const input = c.req.valid("json");

    const [endpoint] = await db
      .select({
        id: schema.webhookEndpoints.id,
        url: schema.webhookEndpoints.url,
        isActive: schema.webhookEndpoints.isActive,
        events: schema.webhookEndpoints.events,
        ownerId: schema.forms.userId,
      })
      .from(schema.webhookEndpoints)
      .innerJoin(schema.forms, eq(schema.webhookEndpoints.formId, schema.forms.id))
      .where(
        and(eq(schema.webhookEndpoints.id, webhookId), eq(schema.webhookEndpoints.formId, formId))
      )
      .limit(1);

    if (!endpoint || endpoint.ownerId !== user.id) {
      return c.json(
        { error: { code: ERROR_CODES.NOT_FOUND, message: "Webhook endpoint not found" } },
        404
      );
    }

    let nextUrl = endpoint.url;
    if (input.url) {
      const safety = assertSafeWebhookUrl(input.url);
      if (!safety.safe) {
        return c.json(
          { error: { code: ERROR_CODES.SSRF_BLOCKED, message: safety.reason } },
          400
        );
      }
      nextUrl = safety.url.href;
    }

    const [updated] = await db
      .update(schema.webhookEndpoints)
      .set({
        url: nextUrl,
        isActive: input.isActive ?? endpoint.isActive,
        events: input.events ?? endpoint.events,
        updatedAt: new Date(),
      })
      .where(eq(schema.webhookEndpoints.id, endpoint.id))
      .returning({
        id: schema.webhookEndpoints.id,
        formId: schema.webhookEndpoints.formId,
        url: schema.webhookEndpoints.url,
        isActive: schema.webhookEndpoints.isActive,
        events: schema.webhookEndpoints.events,
        createdAt: schema.webhookEndpoints.createdAt,
        updatedAt: schema.webhookEndpoints.updatedAt,
      });

    return c.json({ webhook: updated });
  })
  .delete("/:id/webhooks/:webhookId", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const webhookId = c.req.param("webhookId");

    const [endpoint] = await db
      .select({ id: schema.webhookEndpoints.id, ownerId: schema.forms.userId })
      .from(schema.webhookEndpoints)
      .innerJoin(schema.forms, eq(schema.webhookEndpoints.formId, schema.forms.id))
      .where(
        and(eq(schema.webhookEndpoints.id, webhookId), eq(schema.webhookEndpoints.formId, formId))
      )
      .limit(1);

    if (!endpoint || endpoint.ownerId !== user.id) {
      return c.json(
        { error: { code: ERROR_CODES.NOT_FOUND, message: "Webhook endpoint not found" } },
        404
      );
    }

    await db.delete(schema.webhookEndpoints).where(eq(schema.webhookEndpoints.id, endpoint.id));
    return c.json({ deleted: true });
  })
  .get("/:id/webhooks/:webhookId/deliveries", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const webhookId = c.req.param("webhookId");

    const [endpoint] = await db
      .select({ id: schema.webhookEndpoints.id, ownerId: schema.forms.userId })
      .from(schema.webhookEndpoints)
      .innerJoin(schema.forms, eq(schema.webhookEndpoints.formId, schema.forms.id))
      .where(
        and(eq(schema.webhookEndpoints.id, webhookId), eq(schema.webhookEndpoints.formId, formId))
      )
      .limit(1);

    if (!endpoint || endpoint.ownerId !== user.id) {
      return c.json(
        { error: { code: ERROR_CODES.NOT_FOUND, message: "Webhook endpoint not found" } },
        404
      );
    }

    const deliveries = await db
      .select()
      .from(schema.webhookDeliveries)
      .where(eq(schema.webhookDeliveries.webhookEndpointId, endpoint.id))
      .orderBy(desc(schema.webhookDeliveries.createdAt))
      .limit(50);

    return c.json({ deliveries });
  })
  .post("/:id/webhooks/deliveries/:deliveryId/replay", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const formId = c.req.param("id");
    const deliveryId = c.req.param("deliveryId");

    const [delivery] = await db
      .select({
        id: schema.webhookDeliveries.id,
        webhookEndpointId: schema.webhookDeliveries.webhookEndpointId,
        submissionId: schema.webhookDeliveries.submissionId,
        attemptCount: schema.webhookDeliveries.attemptCount,
        ownerId: schema.forms.userId,
      })
      .from(schema.webhookDeliveries)
      .innerJoin(
        schema.webhookEndpoints,
        eq(schema.webhookDeliveries.webhookEndpointId, schema.webhookEndpoints.id)
      )
      .innerJoin(schema.forms, eq(schema.webhookEndpoints.formId, schema.forms.id))
      .where(and(eq(schema.webhookDeliveries.id, deliveryId), eq(schema.forms.id, formId)))
      .limit(1);

    if (!delivery || delivery.ownerId !== user.id) {
      return c.json(
        { error: { code: ERROR_CODES.NOT_FOUND, message: "Delivery not found" } },
        404
      );
    }

    const result = await dispatchWebhookDelivery({
      db,
      masterKey: c.env.ENCRYPTION_MASTER_KEY,
      webhookEndpointId: delivery.webhookEndpointId,
      submissionId: delivery.submissionId,
      deliveryId: delivery.id,
      attemptNumber: delivery.attemptCount + 1,
    });

    return c.json({ delivery: result });
  });
