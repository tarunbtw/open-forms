import { and, eq, isNull, sql } from "drizzle-orm";
import {
  ERROR_CODES,
  getPlan,
  IDEMPOTENCY_HEADER,
  validateSubmissionPayload,
  VISITOR_IP_HEADER,
  type ErrorCode,
  type PlanTier,
} from "@formsy/shared";
import { evaluateAntiBot, stripReservedBotFields } from "../antibot";
import { resolveIngestionAuth } from "../auth/middleware";
import { encryptAesGcm } from "../crypto";
import { currentPeriodKey, schema, type AppDatabase } from "../db/client";
import type { EncryptedEnvelope } from "../db/schema";
import type { WorkerBindings } from "../env";
import { handleOwnerNotificationAfterSubmission } from "../outbox/notifications";
import { dispatchFormWebhooks } from "../outbox/webhooks";
import {
  applyRateLimitHeaders,
  type RateLimitService,
} from "../ratelimit";
import { anonymizeIp, validateSafeRedirectUrl } from "../security";
import {
  deleteFilesFromR2,
  uploadFilesToR2,
  validateAndPrepareFiles,
} from "../storage/r2";
import { parseSubmissionRequest } from "./parser";

export interface IngestionExecutionParams {
  req: Request;
  publicId: string;
  db: AppDatabase;
  env: WorkerBindings;
  rateLimiter: RateLimitService;
  scheduleBackground: (promise: Promise<unknown>) => void;
  skipAuthForPlayground?: boolean;
  skipRateLimitForPlayground?: boolean;
  skipCaptchaForPlayground?: boolean;
  fetchImpl?: typeof fetch;
}

export interface IngestionResult {
  status: number;
  headers: Headers;
  json?: Record<string, unknown>;
  redirectUrl?: string;
}

function buildErrorJson(
  code: ErrorCode,
  message: string,
  fieldErrors?: Record<string, string[]>
): Record<string, unknown> {
  return {
    error: {
      code,
      message,
      ...(fieldErrors ? { fieldErrors } : {}),
    },
  };
}

function wantsHtmlRedirect(req: Request): boolean {
  const accept = (req.headers.get("accept") ?? "").toLowerCase();
  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("application/json")) return false;
  return accept.includes("text/html") && !accept.includes("application/json");
}

function buildSearchText(payload: Record<string, unknown>): string {
  const chunks: string[] = [];
  for (const val of Object.values(payload)) {
    if (typeof val === "string") {
      chunks.push(val);
    } else if (typeof val === "number" || typeof val === "boolean") {
      chunks.push(String(val));
    } else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === "string" || typeof item === "number") {
          chunks.push(String(item));
        }
      }
    }
  }
  return chunks.join(" ").slice(0, 8000);
}

async function recordRejection(params: {
  db: AppDatabase;
  formId: string;
  reasonCode: string;
  httpStatus: number;
  fieldErrors?: Record<string, string[]>;
  origin: string | null;
  ip: string | null;
}): Promise<void> {
  await params.db
    .insert(schema.submissionRejections)
    .values({
      formId: params.formId,
      reasonCode: params.reasonCode,
      httpStatus: params.httpStatus,
      fieldErrors: params.fieldErrors ?? null,
      origin: params.origin,
      ipMasked: anonymizeIp(params.ip),
    })
    .catch(() => undefined);
}

function getClientIp(req: Request, allowForwardedOverride: boolean): string | null {
  if (allowForwardedOverride) {
    const custom = req.headers.get(VISITOR_IP_HEADER)?.trim();
    if (custom) return custom;
    const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (forwarded) return forwarded;
  }
  return (
    req.headers.get("cf-connecting-ip")?.trim() ??
    req.headers.get("x-real-ip")?.trim() ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null
  );
}

export function buildCorsHeaders(origin: string | null, allowed: boolean): Headers {
  const headers = new Headers();
  if (origin && allowed) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Formsy-Publishable-Key, X-Formsy-Key, X-Formsy-Captcha-Token, X-Formsy-Visitor-Ip, Idempotency-Key"
  );
  headers.set("Access-Control-Max-Age", "86400");
  return headers;
}

export async function runIngestionPipeline(
  params: IngestionExecutionParams
): Promise<IngestionResult> {
  const { req, db, env } = params;
  const responseHeaders = new Headers();

  const [form] = await db
    .select()
    .from(schema.forms)
    .where(eq(schema.forms.publicId, params.publicId))
    .limit(1);

  if (!form) {
    return {
      status: 404,
      headers: responseHeaders,
      json: buildErrorJson(ERROR_CODES.FORM_NOT_FOUND, "Form endpoint not found"),
    };
  }

  let authMode: "secret_key" | "browser" = "secret_key";
  let authApiKeyId: string | null = null;
  let verifiedOrigin: string | null = req.headers.get("origin");

  if (!params.skipAuthForPlayground) {
    const authRes = await resolveIngestionAuth({
      db,
      headers: req.headers,
      formId: form.id,
      formUserId: form.userId,
      formPublishableKey: form.publishableKey,
      allowedOrigins: form.allowedOrigins,
    });
    if (!authRes.ok) {
      const ip = getClientIp(req, false);
      params.scheduleBackground(
        recordRejection({
          db,
          formId: form.id,
          reasonCode: authRes.code,
          httpStatus: authRes.status,
          origin: authRes.origin,
          ip,
        })
      );
      return {
        status: authRes.status,
        headers: responseHeaders,
        json: buildErrorJson(authRes.code, authRes.message),
      };
    }
    authMode = authRes.mode;
    authApiKeyId = authRes.mode === "secret_key" ? authRes.apiKeyId : null;
    verifiedOrigin = authRes.origin;
    if (authRes.mode === "browser") {
      responseHeaders.set("Access-Control-Allow-Origin", authRes.origin);
      responseHeaders.set("Vary", "Origin");
    }
  }

  if (authApiKeyId) {
    params.scheduleBackground(
      db
        .update(schema.apiKeys)
        .set({ lastUsedAt: new Date() })
        .where(eq(schema.apiKeys.id, authApiKeyId))
        .catch(() => undefined)
    );
  }

  const clientIp = getClientIp(req, authMode === "secret_key");

  if (!form.isActive && !params.skipAuthForPlayground) {
    params.scheduleBackground(
      recordRejection({
        db,
        formId: form.id,
        reasonCode: ERROR_CODES.FORM_INACTIVE,
        httpStatus: 403,
        origin: verifiedOrigin,
        ip: clientIp,
      })
    );
    return {
      status: 403,
      headers: responseHeaders,
      json: buildErrorJson(ERROR_CODES.FORM_INACTIVE, "This form is currently paused"),
    };
  }

  const [subscription] = await db
    .select({ planTier: schema.subscriptions.planTier, status: schema.subscriptions.status })
    .from(schema.subscriptions)
    .where(eq(schema.subscriptions.userId, form.userId))
    .limit(1);

  const planTier: PlanTier =
    subscription && subscription.status === "active" ? subscription.planTier : "free";
  const plan = getPlan(planTier);

  if (!params.skipRateLimitForPlayground) {
    const ipDecision = await params.rateLimiter.checkIngestionIp(
      form.id,
      clientIp ?? "unknown",
      form.rateLimitPerIpPerMin
    );
    applyRateLimitHeaders(responseHeaders, ipDecision);
    if (!ipDecision.success) {
      params.scheduleBackground(
        recordRejection({
          db,
          formId: form.id,
          reasonCode: ERROR_CODES.RATE_LIMIT_EXCEEDED,
          httpStatus: 429,
          origin: verifiedOrigin,
          ip: clientIp,
        })
      );
      return {
        status: 429,
        headers: responseHeaders,
        json: buildErrorJson(
          ERROR_CODES.RATE_LIMIT_EXCEEDED,
          "Too many submissions from this IP address. Please wait and retry."
        ),
      };
    }

    const burstDecision = await params.rateLimiter.checkIngestionFormBurst(form.id, planTier);
    if (!burstDecision.success) {
      applyRateLimitHeaders(responseHeaders, burstDecision);
      params.scheduleBackground(
        recordRejection({
          db,
          formId: form.id,
          reasonCode: ERROR_CODES.RATE_LIMIT_EXCEEDED,
          httpStatus: 429,
          origin: verifiedOrigin,
          ip: clientIp,
        })
      );
      return {
        status: 429,
        headers: responseHeaders,
        json: buildErrorJson(
          ERROR_CODES.RATE_LIMIT_EXCEEDED,
          "Form burst rate limit reached. Please retry shortly."
        ),
      };
    }
  }

  const idempotencyKey = req.headers.get(IDEMPOTENCY_HEADER)?.trim() || null;
  if (idempotencyKey && idempotencyKey.length <= 128) {
    const [existing] = await db
      .select({ id: schema.submissions.id, createdAt: schema.submissions.createdAt })
      .from(schema.submissions)
      .where(
        and(
          eq(schema.submissions.formId, form.id),
          eq(schema.submissions.idempotencyKey, idempotencyKey)
        )
      )
      .limit(1);
    if (existing) {
      return {
        status: 200,
        headers: responseHeaders,
        json: {
          id: existing.id,
          status: "accepted",
          deduplicated: true,
          createdAt: existing.createdAt.toISOString(),
        },
      };
    }
  }

  const parsedBody = await parseSubmissionRequest(req);
  if (!parsedBody.ok) {
    const httpStatus = parsedBody.code === "PAYLOAD_TOO_LARGE" ? 413 : 400;
    params.scheduleBackground(
      recordRejection({
        db,
        formId: form.id,
        reasonCode: parsedBody.code,
        httpStatus,
        origin: verifiedOrigin,
        ip: clientIp,
      })
    );
    return {
      status: httpStatus,
      headers: responseHeaders,
      json: buildErrorJson(parsedBody.code, parsedBody.message),
    };
  }

  if (!form.activeSchemaVersionId) {
    return {
      status: 500,
      headers: responseHeaders,
      json: buildErrorJson(
        ERROR_CODES.INTERNAL_ERROR,
        "Form has no active schema version configured"
      ),
    };
  }

  const [schemaVersion] = await db
    .select()
    .from(schema.formSchemaVersions)
    .where(eq(schema.formSchemaVersions.id, form.activeSchemaVersionId))
    .limit(1);

  if (!schemaVersion) {
    return {
      status: 500,
      headers: responseHeaders,
      json: buildErrorJson(ERROR_CODES.INTERNAL_ERROR, "Active form schema version not found"),
    };
  }

  const antiBotInput: Parameters<typeof evaluateAntiBot>[0] = {
    honeypotField: form.honeypotField,
    captchaProvider: form.captchaProvider,
    captchaSecretEncrypted: form.captchaSecretEncrypted,
    rawFields: parsedBody.data.fields,
    headers: req.headers,
    ip: clientIp,
    masterKey: env.ENCRYPTION_MASTER_KEY,
    skipCaptchaForPlayground: Boolean(params.skipCaptchaForPlayground),
  };
  if (params.fetchImpl) {
    antiBotInput.fetchImpl = params.fetchImpl;
  }

  const antiBot = await evaluateAntiBot(antiBotInput);

  if (antiBot.verdict === "reject_captcha") {
    params.scheduleBackground(
      recordRejection({
        db,
        formId: form.id,
        reasonCode: ERROR_CODES.CAPTCHA_FAILED,
        httpStatus: 400,
        origin: verifiedOrigin,
        ip: clientIp,
      })
    );
    return {
      status: 400,
      headers: responseHeaders,
      json: buildErrorJson(ERROR_CODES.CAPTCHA_FAILED, antiBot.reason),
    };
  }

  const cleanRawFields = stripReservedBotFields(parsedBody.data.fields, form.honeypotField);
  const storedIp = form.gdprAnonymizeIp ? anonymizeIp(clientIp) : clientIp;
  const country = req.headers.get("cf-ipcountry") ?? null;
  const userAgent = req.headers.get("user-agent")?.slice(0, 500) ?? null;
  const periodKey = currentPeriodKey();

  const safeRedirectUrl = wantsHtmlRedirect(req)
    ? validateSafeRedirectUrl(
        parsedBody.data.redirectCandidate,
        form.redirectUrl,
        form.allowedOrigins
      )
    : null;

  if (parsedBody.data.redirectCandidate && wantsHtmlRedirect(req) && !safeRedirectUrl) {
    params.scheduleBackground(
      recordRejection({
        db,
        formId: form.id,
        reasonCode: ERROR_CODES.INVALID_REDIRECT_URL,
        httpStatus: 400,
        origin: verifiedOrigin,
        ip: clientIp,
      })
    );
    return {
      status: 400,
      headers: responseHeaders,
      json: buildErrorJson(
        ERROR_CODES.INVALID_REDIRECT_URL,
        "Redirect target is not permitted. Add its origin to Allowed Origins."
      ),
    };
  }

  if (antiBot.verdict === "quarantine_spam") {
    const [spamRow] = await db
      .insert(schema.submissions)
      .values({
        formId: form.id,
        schemaVersionId: schemaVersion.id,
        status: "spam",
        payload: cleanRawFields,
        encryptedFields: {},
        searchText: buildSearchText(cleanRawFields),
        spamScore: antiBot.spamScore,
        spamReasons: antiBot.spamReasons,
        submitterIp: storedIp,
        country,
        userAgent,
        origin: verifiedOrigin,
        idempotencyKey,
      })
      .returning({ id: schema.submissions.id, createdAt: schema.submissions.createdAt });

    params.scheduleBackground(
      db
        .insert(schema.usagePeriods)
        .values({
          userId: form.userId,
          periodKey,
          acceptedCount: 0,
          spamCount: 1,
          storageBytes: 0,
        })
        .onConflictDoUpdate({
          target: [schema.usagePeriods.userId, schema.usagePeriods.periodKey],
          set: {
            spamCount: sql`${schema.usagePeriods.spamCount} + 1`,
            updatedAt: new Date(),
          },
        })
        .catch(() => undefined)
    );

    if (safeRedirectUrl) {
      return { status: 303, headers: responseHeaders, redirectUrl: safeRedirectUrl };
    }
    return {
      status: 200,
      headers: responseHeaders,
      json: {
        id: spamRow?.id ?? "accepted",
        status: "accepted",
        createdAt: (spamRow?.createdAt ?? new Date()).toISOString(),
      },
    };
  }

  const validation = validateSubmissionPayload(
    schemaVersion.fields,
    form.validationMode,
    cleanRawFields,
    parsedBody.data.fileCounts
  );

  if (!validation.success) {
    params.scheduleBackground(
      recordRejection({
        db,
        formId: form.id,
        reasonCode: ERROR_CODES.VALIDATION_FAILED,
        httpStatus: 422,
        fieldErrors: validation.fieldErrors,
        origin: verifiedOrigin,
        ip: clientIp,
      })
    );
    return {
      status: 422,
      headers: responseHeaders,
      json: buildErrorJson(
        ERROR_CODES.VALIDATION_FAILED,
        "Submission failed schema validation",
        validation.fieldErrors
      ),
    };
  }

  await db
    .insert(schema.usagePeriods)
    .values({
      userId: form.userId,
      periodKey,
      acceptedCount: 0,
      spamCount: 0,
      storageBytes: 0,
    })
    .onConflictDoNothing();

  const [quotaRow] = await db
    .update(schema.usagePeriods)
    .set({
      acceptedCount: sql`${schema.usagePeriods.acceptedCount} + 1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.usagePeriods.userId, form.userId),
        eq(schema.usagePeriods.periodKey, periodKey),
        sql`${schema.usagePeriods.acceptedCount} < ${plan.monthlySubmissions}`
      )
    )
    .returning();

  if (!quotaRow) {
    const [warnClaim] = await db
      .update(schema.usagePeriods)
      .set({ warned100At: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(schema.usagePeriods.userId, form.userId),
          eq(schema.usagePeriods.periodKey, periodKey),
          isNull(schema.usagePeriods.warned100At)
        )
      )
      .returning({ acceptedCount: schema.usagePeriods.acceptedCount });

    if (warnClaim) {
      params.scheduleBackground(
        db
          .insert(schema.outboxJobs)
          .values({
            jobType: "quota_email",
            payload: {
              userId: form.userId,
              percent: 100,
              used: warnClaim.acceptedCount,
              planTier,
            },
            status: "pending",
          })
          .catch(() => undefined)
      );
    }

    params.scheduleBackground(
      recordRejection({
        db,
        formId: form.id,
        reasonCode: ERROR_CODES.PLAN_QUOTA_EXCEEDED,
        httpStatus: 429,
        origin: verifiedOrigin,
        ip: clientIp,
      })
    );

    return {
      status: 429,
      headers: responseHeaders,
      json: buildErrorJson(
        ERROR_CODES.PLAN_QUOTA_EXCEEDED,
        `Monthly submission quota of ${plan.monthlySubmissions.toLocaleString()} reached for ${plan.name} plan`
      ),
    };
  }

  const submissionId = crypto.randomUUID();

  let uploadedFiles: Awaited<ReturnType<typeof validateAndPrepareFiles>> | null = null;
  if (parsedBody.data.files.length > 0) {
    uploadedFiles = await validateAndPrepareFiles({
      files: parsedBody.data.files,
      schemaFields: schemaVersion.fields,
      planTier,
      currentStorageBytes: quotaRow.storageBytes,
      formId: form.id,
      submissionId,
    });

    if (!uploadedFiles.ok) {
      await db
        .update(schema.usagePeriods)
        .set({
          acceptedCount: sql`GREATEST(0, ${schema.usagePeriods.acceptedCount} - 1)`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.usagePeriods.userId, form.userId),
            eq(schema.usagePeriods.periodKey, periodKey)
          )
        );

      const status = uploadedFiles.code === "STORAGE_QUOTA_EXCEEDED" ? 429 : 400;
      params.scheduleBackground(
        recordRejection({
          db,
          formId: form.id,
          reasonCode: uploadedFiles.code,
          httpStatus: status,
          fieldErrors: { [uploadedFiles.fieldKey]: [uploadedFiles.message] },
          origin: verifiedOrigin,
          ip: clientIp,
        })
      );
      return {
        status,
        headers: responseHeaders,
        json: buildErrorJson(uploadedFiles.code, uploadedFiles.message, {
          [uploadedFiles.fieldKey]: [uploadedFiles.message],
        }),
      };
    }

    try {
      await uploadFilesToR2(env.FILES_BUCKET, uploadedFiles.files);
    } catch {
      await db
        .update(schema.usagePeriods)
        .set({
          acceptedCount: sql`GREATEST(0, ${schema.usagePeriods.acceptedCount} - 1)`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.usagePeriods.userId, form.userId),
            eq(schema.usagePeriods.periodKey, periodKey)
          )
        );
      return {
        status: 500,
        headers: responseHeaders,
        json: buildErrorJson(ERROR_CODES.INTERNAL_ERROR, "Failed to store uploaded attachments"),
      };
    }
  }

  const sensitiveKeys = new Set(
    schemaVersion.fields.filter((f) => f.sensitive).map((f) => f.key)
  );
  const publicPayload: Record<string, unknown> = {};
  const encryptedFields: Record<string, EncryptedEnvelope> = {};

  for (const [key, value] of Object.entries(validation.data)) {
    if (sensitiveKeys.has(key)) {
      const serialized = typeof value === "string" ? value : JSON.stringify(value);
      encryptedFields[key] = await encryptAesGcm(serialized, env.ENCRYPTION_MASTER_KEY);
      continue;
    }
    publicPayload[key] = value;
  }

  const createdAt = new Date();
  try {
    await db.insert(schema.submissions).values({
      id: submissionId,
      formId: form.id,
      schemaVersionId: schemaVersion.id,
      status: "unread",
      payload: publicPayload,
      encryptedFields,
      searchText: buildSearchText(publicPayload),
      spamScore: antiBot.spamScore,
      spamReasons: antiBot.spamReasons,
      submitterIp: storedIp,
      country,
      userAgent,
      origin: verifiedOrigin,
      idempotencyKey,
      createdAt,
    });

    if (uploadedFiles && uploadedFiles.ok && uploadedFiles.files.length > 0) {
      await db.insert(schema.submissionFiles).values(
        uploadedFiles.files.map((f) => ({
          submissionId,
          formId: form.id,
          fieldKey: f.fieldKey,
          r2ObjectKey: f.r2ObjectKey,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          sha256Checksum: f.sha256Checksum,
        }))
      );
      await db
        .update(schema.usagePeriods)
        .set({
          storageBytes: sql`${schema.usagePeriods.storageBytes} + ${uploadedFiles.totalBytes}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.usagePeriods.userId, form.userId),
            eq(schema.usagePeriods.periodKey, periodKey)
          )
        );
    }
  } catch (err) {
    if (uploadedFiles && uploadedFiles.ok) {
      await deleteFilesFromR2(
        env.FILES_BUCKET,
        uploadedFiles.files.map((f) => f.r2ObjectKey)
      );
    }
    await db
      .update(schema.usagePeriods)
      .set({
        acceptedCount: sql`GREATEST(0, ${schema.usagePeriods.acceptedCount} - 1)`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.usagePeriods.userId, form.userId),
          eq(schema.usagePeriods.periodKey, periodKey)
        )
      );
    throw err;
  }

  if (
    quotaRow.acceptedCount >= Math.floor(plan.monthlySubmissions * 0.8) &&
    !quotaRow.warned80At
  ) {
    params.scheduleBackground(
      (async () => {
        const [warned] = await db
          .update(schema.usagePeriods)
          .set({ warned80At: new Date(), updatedAt: new Date() })
          .where(
            and(
              eq(schema.usagePeriods.userId, form.userId),
              eq(schema.usagePeriods.periodKey, periodKey),
              isNull(schema.usagePeriods.warned80At)
            )
          )
          .returning({ id: schema.usagePeriods.id });
        if (warned) {
          await db.insert(schema.outboxJobs).values({
            jobType: "quota_email",
            payload: {
              userId: form.userId,
              percent: 80,
              used: quotaRow.acceptedCount,
              planTier,
            },
            status: "pending",
          });
        }
      })().catch(() => undefined)
    );
  }

  params.scheduleBackground(
    Promise.allSettled([
      dispatchFormWebhooks({
        db,
        masterKey: env.ENCRYPTION_MASTER_KEY,
        formId: form.id,
        submissionId,
      }),
      handleOwnerNotificationAfterSubmission({
        db,
        env,
        formId: form.id,
        submissionPayload: publicPayload,
        encryptedFieldCount: Object.keys(encryptedFields).length,
      }),
    ])
  );

  if (safeRedirectUrl) {
    return {
      status: 303,
      headers: responseHeaders,
      redirectUrl: safeRedirectUrl,
    };
  }

  return {
    status: 200,
    headers: responseHeaders,
    json: {
      id: submissionId,
      status: "accepted",
      createdAt: createdAt.toISOString(),
    },
  };
}
