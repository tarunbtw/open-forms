import { zValidator } from "@hono/zod-validator";
import { and, count, eq } from "drizzle-orm";
import { Hono } from "hono";
import { checkoutInputSchema, ERROR_CODES, getPlan, type PlanTier } from "@formsy/shared";
import { requireSession, type AppVariables } from "../auth/middleware";
import {
  createDodoCheckoutSession,
  createDodoCustomerPortalSession,
  processDodoWebhook,
} from "../billing/dodo";
import { currentPeriodKey, nextMonthStart, schema } from "../db/client";
import type { WorkerBindings } from "../env";

export const billingRoutes = new Hono<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>()
  .use("*", requireSession)
  .get("/", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const periodKey = currentPeriodKey();

    const [sub] = await db
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, user.id))
      .limit(1);

    const [usage] = await db
      .select()
      .from(schema.usagePeriods)
      .where(
        and(eq(schema.usagePeriods.userId, user.id), eq(schema.usagePeriods.periodKey, periodKey))
      )
      .limit(1);

    const [formCount] = await db
      .select({ total: count() })
      .from(schema.forms)
      .where(eq(schema.forms.userId, user.id));

    const tier: PlanTier = sub && sub.status === "active" ? sub.planTier : "free";
    const plan = getPlan(tier);

    return c.json({
      subscription: {
        planTier: tier,
        status: sub?.status ?? "active",
        hasPortal: Boolean(sub?.dodoCustomerId),
        currentPeriodStart: (sub?.currentPeriodStart ?? new Date()).toISOString(),
        currentPeriodEnd: (sub?.currentPeriodEnd ?? nextMonthStart()).toISOString(),
      },
      plan,
      usage: {
        periodKey,
        acceptedCount: usage?.acceptedCount ?? 0,
        spamCount: usage?.spamCount ?? 0,
        storageBytes: usage?.storageBytes ?? 0,
        activeForms: formCount?.total ?? 0,
      },
    });
  })
  .post("/checkout", zValidator("json", checkoutInputSchema), async (c) => {
    const user = c.get("user")!;
    const { tier, returnUrl } = c.req.valid("json");
    try {
      const checkoutParams: Parameters<typeof createDodoCheckoutSession>[0] = {
        env: c.env,
        userId: user.id,
        userEmail: user.email,
        userName: user.name,
        tier,
      };
      if (returnUrl) {
        checkoutParams.returnUrl = returnUrl;
      }
      const session = await createDodoCheckoutSession(checkoutParams);
      return c.json(session);
    } catch (err) {
      return c.json(
        {
          error: {
            code: ERROR_CODES.INTERNAL_ERROR,
            message: err instanceof Error ? err.message : "Failed to initialize checkout",
          },
        },
        502
      );
    }
  })
  .post("/portal", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const [sub] = await db
      .select({ dodoCustomerId: schema.subscriptions.dodoCustomerId })
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, user.id))
      .limit(1);
    if (!sub?.dodoCustomerId) {
      return c.json(
        {
          error: {
            code: ERROR_CODES.NOT_FOUND,
            message: "No active Dodo billing profile found for this account",
          },
        },
        404
      );
    }
    try {
      const portal = await createDodoCustomerPortalSession({
        env: c.env,
        dodoCustomerId: sub.dodoCustomerId,
      });
      return c.json(portal);
    } catch (err) {
      return c.json(
        {
          error: {
            code: ERROR_CODES.INTERNAL_ERROR,
            message: err instanceof Error ? err.message : "Failed to open billing portal",
          },
        },
        502
      );
    }
  });

export const dodoWebhookRoutes = new Hono<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>().post("/dodo", async (c) => {
  const rawBody = await c.req.text();
  const result = await processDodoWebhook({
    db: c.get("db"),
    env: c.env,
    rawBody,
    headers: c.req.raw.headers,
  });
  if (!result.ok) {
    return c.json(
      {
        error: {
          code: ERROR_CODES.UNAUTHORIZED,
          message: result.message,
        },
      },
      result.status
    );
  }
  return c.json({ received: true, handled: result.handled });
});
