import { eq } from "drizzle-orm";
import type { PlanTier, SubscriptionStatus } from "@formsy/shared";
import { verifyStandardWebhookSignature } from "../crypto";
import { nextMonthStart, schema, type AppDatabase } from "../db/client";
import { normalizeUrl, type WorkerBindings } from "../env";

function dodoBaseUrl(environment: "test_mode" | "live_mode"): string {
  return environment === "live_mode"
    ? "https://live.dodopayments.com"
    : "https://test.dodopayments.com";
}

export function resolveProductIdForTier(
  tier: "pro" | "scale",
  env: Pick<WorkerBindings, "DODO_PRO_PRODUCT_ID" | "DODO_SCALE_PRODUCT_ID">
): string {
  return tier === "scale" ? env.DODO_SCALE_PRODUCT_ID : env.DODO_PRO_PRODUCT_ID;
}

export function resolveTierForProductId(
  productId: string | undefined,
  env: Pick<WorkerBindings, "DODO_PRO_PRODUCT_ID" | "DODO_SCALE_PRODUCT_ID">
): PlanTier | null {
  if (!productId) return null;
  if (productId === env.DODO_SCALE_PRODUCT_ID) return "scale";
  if (productId === env.DODO_PRO_PRODUCT_ID) return "pro";
  return null;
}

export async function createDodoCheckoutSession(params: {
  env: Pick<
    WorkerBindings,
    "DODO_API_KEY" | "DODO_ENVIRONMENT" | "DODO_PRO_PRODUCT_ID" | "DODO_SCALE_PRODUCT_ID" | "APP_URL"
  >;
  userId: string;
  userEmail: string;
  userName: string;
  tier: "pro" | "scale";
  returnUrl?: string;
}): Promise<{ checkoutUrl: string; sessionId: string }> {
  const productId = resolveProductIdForTier(params.tier, params.env);
  const returnUrl =
    params.returnUrl ?? `${normalizeUrl(params.env.APP_URL)}/dashboard/billing?checkout=success`;
  const response = await fetch(`${dodoBaseUrl(params.env.DODO_ENVIRONMENT)}/checkouts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.env.DODO_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      product_cart: [{ product_id: productId, quantity: 1 }],
      customer: {
        email: params.userEmail,
        name: params.userName,
      },
      return_url: returnUrl,
      metadata: {
        user_id: params.userId,
        plan_tier: params.tier,
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Dodo checkout creation failed (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    checkout_url?: string;
    session_id?: string;
  };
  if (!data.checkout_url || !data.session_id) {
    throw new Error("Dodo checkout response did not include checkout_url");
  }
  return {
    checkoutUrl: data.checkout_url,
    sessionId: data.session_id,
  };
}

export async function createDodoCustomerPortalSession(params: {
  env: Pick<WorkerBindings, "DODO_API_KEY" | "DODO_ENVIRONMENT">;
  dodoCustomerId: string;
}): Promise<{ link: string }> {
  const response = await fetch(
    `${dodoBaseUrl(params.env.DODO_ENVIRONMENT)}/customers/${encodeURIComponent(params.dodoCustomerId)}/customer-portal/session`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.env.DODO_API_KEY}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10_000),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Dodo portal session failed (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as { link?: string };
  if (!data.link) {
    throw new Error("Dodo portal response did not include link");
  }
  return { link: data.link };
}

interface DodoWebhookEventPayload {
  type?: string;
  data?: {
    subscription_id?: string;
    product_id?: string;
    status?: string;
    next_billing_date?: string;
    previous_billing_date?: string;
    customer?: {
      customer_id?: string;
      email?: string;
    };
    metadata?: {
      user_id?: string;
      plan_tier?: string;
    };
  };
}

export async function processDodoWebhook(params: {
  db: AppDatabase;
  env: Pick<WorkerBindings, "DODO_WEBHOOK_SECRET" | "DODO_PRO_PRODUCT_ID" | "DODO_SCALE_PRODUCT_ID">;
  rawBody: string;
  headers: Headers;
}): Promise<{ ok: true; handled: boolean } | { ok: false; status: 400 | 401; message: string }> {
  const verified = await verifyStandardWebhookSignature(
    params.env.DODO_WEBHOOK_SECRET,
    params.headers.get("webhook-id"),
    params.headers.get("webhook-timestamp"),
    params.headers.get("webhook-signature"),
    params.rawBody
  );
  if (!verified) {
    return { ok: false, status: 401, message: "Invalid Dodo webhook signature" };
  }

  let event: DodoWebhookEventPayload;
  try {
    event = JSON.parse(params.rawBody) as DodoWebhookEventPayload;
  } catch {
    return { ok: false, status: 400, message: "Invalid JSON payload" };
  }

  const type = event.type ?? "";
  const data = event.data;
  if (!data) {
    return { ok: true, handled: false };
  }

  const statusMap: Record<string, SubscriptionStatus> = {
    "subscription.active": "active",
    "subscription.renewed": "active",
    "subscription.plan_changed": "active",
    "subscription.on_hold": "on_hold",
    "subscription.failed": "past_due",
    "subscription.cancelled": "cancelled",
    "subscription.expired": "cancelled",
  };

  const mappedStatus = statusMap[type];
  if (!mappedStatus) {
    return { ok: true, handled: false };
  }

  let targetUserId = data.metadata?.user_id ?? null;
  if (!targetUserId && data.subscription_id) {
    const [existing] = await params.db
      .select({ userId: schema.subscriptions.userId })
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.dodoSubscriptionId, data.subscription_id))
      .limit(1);
    targetUserId = existing?.userId ?? null;
  }
  if (!targetUserId && data.customer?.email) {
    const [user] = await params.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, data.customer.email))
      .limit(1);
    targetUserId = user?.id ?? null;
  }

  if (!targetUserId) {
    return { ok: true, handled: false };
  }

  const inferredTier =
    resolveTierForProductId(data.product_id, params.env) ??
    (data.metadata?.plan_tier === "scale"
      ? "scale"
      : data.metadata?.plan_tier === "pro"
        ? "pro"
        : null);

  const effectiveTier: PlanTier =
    mappedStatus === "cancelled"
      ? "free"
      : (inferredTier ?? "free");

  const periodStart = data.previous_billing_date
    ? new Date(data.previous_billing_date)
    : new Date();
  const periodEnd = data.next_billing_date
    ? new Date(data.next_billing_date)
    : nextMonthStart(periodStart);

  await params.db
    .insert(schema.subscriptions)
    .values({
      userId: targetUserId,
      planTier: effectiveTier,
      dodoCustomerId: data.customer?.customer_id ?? null,
      dodoSubscriptionId: data.subscription_id ?? null,
      status: mappedStatus,
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.subscriptions.userId,
      set: {
        planTier: effectiveTier,
        dodoCustomerId: data.customer?.customer_id ?? null,
        dodoSubscriptionId: data.subscription_id ?? null,
        status: mappedStatus,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        updatedAt: new Date(),
      },
    });

  return { ok: true, handled: true };
}
