import { and, eq, inArray, lt, lte, or, isNull, sql } from "drizzle-orm";
import {
  getPlan,
  REJECTION_RETENTION_DAYS,
  SPAM_RETENTION_DAYS,
  type PlanTier,
} from "@formsy/shared";
import { createDb, currentPeriodKey, schema } from "../db/client";
import type { WorkerBindings } from "../env";
import { deleteFilesFromR2 } from "../storage/r2";
import { flushDueFormDigests, sendQuotaWarningEmail } from "./notifications";
import { dispatchWebhookDelivery } from "./webhooks";

export async function runScheduledMaintenance(env: WorkerBindings): Promise<void> {
  const { db, close } = createDb(env.DATABASE_URL);
  try {
    const now = new Date();
    const lockUntil = new Date(now.getTime() + 120_000);

    const dueJobs = await db
      .select()
      .from(schema.outboxJobs)
      .where(
        and(
          eq(schema.outboxJobs.status, "pending"),
          lte(schema.outboxJobs.nextRunAt, now),
          or(
            isNull(schema.outboxJobs.lockedUntil),
            lte(schema.outboxJobs.lockedUntil, now)
          )
        )
      )
      .limit(50);

    for (const job of dueJobs) {
      const [locked] = await db
        .update(schema.outboxJobs)
        .set({ status: "processing", lockedUntil: lockUntil, updatedAt: now })
        .where(
          and(
            eq(schema.outboxJobs.id, job.id),
            eq(schema.outboxJobs.status, "pending")
          )
        )
        .returning();

      if (!locked) continue;

      try {
        if (locked.jobType === "webhook_deliver") {
          const webhookEndpointId = String(locked.payload["webhookEndpointId"] ?? "");
          const submissionId = String(locked.payload["submissionId"] ?? "");
          const deliveryId = String(locked.payload["deliveryId"] ?? "");
          const attemptNumber = Number(locked.payload["attemptNumber"] ?? locked.attempts + 1);
          await dispatchWebhookDelivery({
            db,
            masterKey: env.ENCRYPTION_MASTER_KEY,
            webhookEndpointId,
            submissionId,
            deliveryId,
            attemptNumber,
          });
        } else if (locked.jobType === "quota_email") {
          const userId = String(locked.payload["userId"] ?? "");
          const percent = locked.payload["percent"] === 100 ? 100 : 80;
          const used = Number(locked.payload["used"] ?? 0);
          const planTier = (String(locked.payload["planTier"] ?? "free") as PlanTier);
          await sendQuotaWarningEmail({
            db,
            env,
            userId,
            percent,
            used,
            planTier,
          });
        }

        await db
          .update(schema.outboxJobs)
          .set({ status: "completed", lockedUntil: null, updatedAt: new Date() })
          .where(eq(schema.outboxJobs.id, locked.id));
      } catch (err) {
        const message = err instanceof Error ? err.message : "Outbox processing failed";
        const nextAttempts = locked.attempts + 1;
        await db
          .update(schema.outboxJobs)
          .set({
            status: nextAttempts >= locked.maxAttempts ? "dead" : "pending",
            attempts: nextAttempts,
            lockedUntil: null,
            lastError: message,
            nextRunAt: new Date(Date.now() + 300_000),
            updatedAt: new Date(),
          })
          .where(eq(schema.outboxJobs.id, locked.id));
      }
    }

    await flushDueFormDigests(db, env);

    const spamCutoff = new Date(now.getTime() - SPAM_RETENTION_DAYS * 86_400_000);
    const oldSpam = await db
      .select({ id: schema.submissions.id, formId: schema.submissions.formId })
      .from(schema.submissions)
      .where(
        and(
          eq(schema.submissions.status, "spam"),
          lt(schema.submissions.createdAt, spamCutoff)
        )
      )
      .limit(200);

    if (oldSpam.length > 0) {
      const spamIds = oldSpam.map((s) => s.id);
      const files = await db
        .select({ r2ObjectKey: schema.submissionFiles.r2ObjectKey })
        .from(schema.submissionFiles)
        .where(inArray(schema.submissionFiles.submissionId, spamIds));
      await deleteFilesFromR2(
        env.FILES_BUCKET,
        files.map((f) => f.r2ObjectKey)
      );
      await db.delete(schema.submissions).where(inArray(schema.submissions.id, spamIds));
    }

    const rejectionCutoff = new Date(now.getTime() - REJECTION_RETENTION_DAYS * 86_400_000);
    await db
      .delete(schema.submissionRejections)
      .where(lt(schema.submissionRejections.createdAt, rejectionCutoff));

    const allForms = await db
      .select({
        id: schema.forms.id,
        userId: schema.forms.userId,
        retentionDays: schema.forms.retentionDays,
      })
      .from(schema.forms);

    const userIds = Array.from(new Set(allForms.map((f) => f.userId)));
    const subs =
      userIds.length > 0
        ? await db
            .select({ userId: schema.subscriptions.userId, planTier: schema.subscriptions.planTier })
            .from(schema.subscriptions)
            .where(inArray(schema.subscriptions.userId, userIds))
        : [];
    const tierByUser = new Map(subs.map((s) => [s.userId, s.planTier]));

    const periodKey = currentPeriodKey(now);
    for (const form of allForms) {
      const planTier = tierByUser.get(form.userId) ?? "free";
      const planRetention = getPlan(planTier).retentionDays;
      const effectiveDays =
        form.retentionDays && planRetention
          ? Math.min(form.retentionDays, planRetention)
          : (form.retentionDays ?? planRetention);
      if (!effectiveDays) continue;

      const cutoff = new Date(now.getTime() - effectiveDays * 86_400_000);
      const expired = await db
        .select({ id: schema.submissions.id })
        .from(schema.submissions)
        .where(
          and(
            eq(schema.submissions.formId, form.id),
            lt(schema.submissions.createdAt, cutoff)
          )
        )
        .limit(100);

      if (expired.length === 0) continue;
      const ids = expired.map((r) => r.id);
      const attachedFiles = await db
        .select({
          r2ObjectKey: schema.submissionFiles.r2ObjectKey,
          sizeBytes: schema.submissionFiles.sizeBytes,
        })
        .from(schema.submissionFiles)
        .where(inArray(schema.submissionFiles.submissionId, ids));

      if (attachedFiles.length > 0) {
        const freedBytes = attachedFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
        await deleteFilesFromR2(
          env.FILES_BUCKET,
          attachedFiles.map((f) => f.r2ObjectKey)
        );
        await db
          .update(schema.usagePeriods)
          .set({
            storageBytes: sql`GREATEST(0, ${schema.usagePeriods.storageBytes} - ${freedBytes})`,
            updatedAt: now,
          })
          .where(
            and(
              eq(schema.usagePeriods.userId, form.userId),
              eq(schema.usagePeriods.periodKey, periodKey)
            )
          );
      }

      await db.delete(schema.submissions).where(inArray(schema.submissions.id, ids));
    }
  } finally {
    await close();
  }
}
