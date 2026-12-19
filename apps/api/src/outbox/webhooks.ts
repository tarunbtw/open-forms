import { and, eq, sql } from "drizzle-orm";
import {
  DELIVERY_ID_HEADER,
  EVENT_HEADER,
  SIGNATURE_HEADER,
  WEBHOOK_MAX_ATTEMPTS,
} from "@formsy/shared";
import type { AppDatabase } from "../db/client";
import { schema } from "../db/client";
import { decryptAesGcm, signWebhookPayload } from "../crypto";
import { assertSafeWebhookUrl } from "../security";

const RETRY_BACKOFF_SECONDS = [60, 300, 900, 3600, 21600] as const;

export interface WebhookDispatchInput {
  db: AppDatabase;
  masterKey: string;
  webhookEndpointId: string;
  submissionId: string;
  deliveryId?: string;
  attemptNumber?: number;
  fetchImpl?: typeof fetch;
}

export interface WebhookDispatchResult {
  deliveryId: string;
  succeeded: boolean;
  httpStatus: number | null;
  latencyMs: number;
  errorMessage: string | null;
}

export function buildNextRetryDate(attemptNumber: number, now = new Date()): Date {
  const index = Math.min(Math.max(0, attemptNumber - 1), RETRY_BACKOFF_SECONDS.length - 1);
  const seconds = RETRY_BACKOFF_SECONDS[index] ?? 3600;
  return new Date(now.getTime() + seconds * 1000);
}

export async function dispatchWebhookDelivery(
  input: WebhookDispatchInput
): Promise<WebhookDispatchResult> {
  const fetchFn = input.fetchImpl ?? fetch;
  const [endpoint] = await input.db
    .select()
    .from(schema.webhookEndpoints)
    .where(eq(schema.webhookEndpoints.id, input.webhookEndpointId))
    .limit(1);

  if (!endpoint || !endpoint.isActive) {
    return {
      deliveryId: input.deliveryId ?? "",
      succeeded: false,
      httpStatus: null,
      latencyMs: 0,
      errorMessage: "Webhook endpoint is missing or inactive",
    };
  }

  const [submission] = await input.db
    .select()
    .from(schema.submissions)
    .where(eq(schema.submissions.id, input.submissionId))
    .limit(1);

  if (!submission) {
    return {
      deliveryId: input.deliveryId ?? "",
      succeeded: false,
      httpStatus: null,
      latencyMs: 0,
      errorMessage: "Submission no longer exists",
    };
  }

  const [form] = await input.db
    .select({
      id: schema.forms.id,
      publicId: schema.forms.publicId,
      name: schema.forms.name,
      slug: schema.forms.slug,
    })
    .from(schema.forms)
    .where(eq(schema.forms.id, submission.formId))
    .limit(1);

  const files = await input.db
    .select({
      id: schema.submissionFiles.id,
      fieldKey: schema.submissionFiles.fieldKey,
      originalName: schema.submissionFiles.originalName,
      mimeType: schema.submissionFiles.mimeType,
      sizeBytes: schema.submissionFiles.sizeBytes,
    })
    .from(schema.submissionFiles)
    .where(eq(schema.submissionFiles.submissionId, submission.id));

  let deliveryId = input.deliveryId;
  const attemptCount = input.attemptNumber ?? 1;

  if (!deliveryId) {
    const [created] = await input.db
      .insert(schema.webhookDeliveries)
      .values({
        webhookEndpointId: endpoint.id,
        submissionId: submission.id,
        status: "pending",
        attemptCount,
      })
      .returning({ id: schema.webhookDeliveries.id });
    deliveryId = created?.id ?? "";
  }

  const safety = assertSafeWebhookUrl(endpoint.url);
  if (!safety.safe) {
    await input.db
      .update(schema.webhookDeliveries)
      .set({
        status: "failed",
        attemptCount,
        errorMessage: safety.reason,
        updatedAt: new Date(),
      })
      .where(eq(schema.webhookDeliveries.id, deliveryId));
    return {
      deliveryId,
      succeeded: false,
      httpStatus: null,
      latencyMs: 0,
      errorMessage: safety.reason,
    };
  }

  const secret = await decryptAesGcm(endpoint.secretEncrypted, input.masterKey);
  const bodyObj = {
    id: deliveryId,
    event: "submission.created",
    timestamp: new Date().toISOString(),
    form: form ?? { id: submission.formId },
    submission: {
      id: submission.id,
      schemaVersionId: submission.schemaVersionId,
      data: submission.payload,
      encryptedFieldKeys: Object.keys(submission.encryptedFields),
      files,
      origin: submission.origin,
      country: submission.country,
      createdAt: submission.createdAt.toISOString(),
    },
  };
  const rawBody = JSON.stringify(bodyObj);
  const timestampSec = Math.floor(Date.now() / 1000);
  const signature = await signWebhookPayload(secret, timestampSec, rawBody);

  const startedAt = Date.now();
  let httpStatus: number | null = null;
  let responseBody: string | null = null;
  let errorMessage: string | null = null;
  let succeeded = false;

  try {
    const res = await fetchFn(safety.url.href, {
      method: "POST",
      redirect: "error",
      headers: {
        "content-type": "application/json",
        "user-agent": "Formsy-Webhooks/1.0",
        [SIGNATURE_HEADER]: signature,
        [DELIVERY_ID_HEADER]: deliveryId,
        [EVENT_HEADER]: "submission.created",
      },
      body: rawBody,
      signal: AbortSignal.timeout(10_000),
    });
    httpStatus = res.status;
    responseBody = (await res.text()).slice(0, 2048);
    succeeded = res.ok;
    if (!succeeded) {
      errorMessage = `Remote endpoint responded with HTTP ${res.status}`;
    }
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : "Network error while delivering webhook";
  }

  const latencyMs = Date.now() - startedAt;

  await input.db
    .update(schema.webhookDeliveries)
    .set({
      status: succeeded ? "succeeded" : "failed",
      attemptCount,
      httpStatus,
      responseBody,
      latencyMs,
      errorMessage,
      updatedAt: new Date(),
    })
    .where(eq(schema.webhookDeliveries.id, deliveryId));

  if (!succeeded && attemptCount < WEBHOOK_MAX_ATTEMPTS) {
    await input.db.insert(schema.outboxJobs).values({
      jobType: "webhook_deliver",
      payload: {
        webhookEndpointId: endpoint.id,
        submissionId: submission.id,
        deliveryId,
        attemptNumber: attemptCount + 1,
      },
      status: "pending",
      attempts: attemptCount,
      maxAttempts: WEBHOOK_MAX_ATTEMPTS,
      nextRunAt: buildNextRetryDate(attemptCount),
      lastError: errorMessage,
    });
  }

  return {
    deliveryId,
    succeeded,
    httpStatus,
    latencyMs,
    errorMessage,
  };
}

export async function dispatchFormWebhooks(params: {
  db: AppDatabase;
  masterKey: string;
  formId: string;
  submissionId: string;
}): Promise<void> {
  const endpoints = await params.db
    .select({ id: schema.webhookEndpoints.id })
    .from(schema.webhookEndpoints)
    .where(
      and(
        eq(schema.webhookEndpoints.formId, params.formId),
        eq(schema.webhookEndpoints.isActive, true)
      )
    );

  await Promise.allSettled(
    endpoints.map((ep) =>
      dispatchWebhookDelivery({
        db: params.db,
        masterKey: params.masterKey,
        webhookEndpointId: ep.id,
        submissionId: params.submissionId,
      })
    )
  );
}

export async function markWebhookPendingRetry(
  db: AppDatabase,
  deliveryId: string
): Promise<void> {
  await db
    .update(schema.webhookDeliveries)
    .set({
      attemptCount: sql`${schema.webhookDeliveries.attemptCount} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(schema.webhookDeliveries.id, deliveryId));
}
