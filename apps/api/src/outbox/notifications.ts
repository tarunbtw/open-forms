import { and, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { getPlan, type EmailNotifyMode, type PlanTier } from "@formsy/shared";
import type { AppDatabase } from "../db/client";
import { schema } from "../db/client";
import { normalizeUrl, type WorkerBindings } from "../env";
import {
  renderDigestTemplate,
  renderQuotaWarningTemplate,
  renderSubmissionAlertTemplate,
  sendResendEmail,
} from "./mailer";

export type NotificationDecision =
  | { action: "skip" }
  | { action: "send_instant" }
  | { action: "queue_digest"; nextDigestAt: Date };

export function decideOwnerEmailAction(params: {
  mode: EmailNotifyMode;
  recipients: readonly string[];
  cooldownMinutes: number;
  lastInstantEmailAt: Date | null;
  now?: Date;
}): NotificationDecision {
  const now = params.now ?? new Date();
  if (params.mode === "off" || params.recipients.length === 0) {
    return { action: "skip" };
  }
  if (params.mode === "instant_cooldown") {
    const cooldownMs = Math.max(1, params.cooldownMinutes) * 60_000;
    if (
      !params.lastInstantEmailAt ||
      now.getTime() - params.lastInstantEmailAt.getTime() >= cooldownMs
    ) {
      return { action: "send_instant" };
    }
    return {
      action: "queue_digest",
      nextDigestAt: new Date(params.lastInstantEmailAt.getTime() + cooldownMs),
    };
  }
  if (params.mode === "hourly_digest") {
    const next = new Date(now);
    next.setUTCMinutes(0, 0, 0);
    next.setUTCHours(next.getUTCHours() + 1);
    return { action: "queue_digest", nextDigestAt: next };
  }
  const next = new Date(now);
  next.setUTCHours(0, 0, 0, 0);
  next.setUTCDate(next.getUTCDate() + 1);
  return { action: "queue_digest", nextDigestAt: next };
}

function formatSubmissionSummary(payload: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(payload)) {
    if (parts.length >= 3) break;
    const str = typeof v === "string" ? v : JSON.stringify(v);
    if (str) {
      parts.push(`${k}: ${str.slice(0, 60)}`);
    }
  }
  return parts.join(" · ") || "Submission received";
}

export async function handleOwnerNotificationAfterSubmission(params: {
  db: AppDatabase;
  env: Pick<WorkerBindings, "RESEND_API_KEY" | "RESEND_FROM_EMAIL" | "APP_URL">;
  formId: string;
  submissionPayload: Record<string, unknown>;
  encryptedFieldCount: number;
}): Promise<void> {
  const [form] = await params.db
    .select()
    .from(schema.forms)
    .where(eq(schema.forms.id, params.formId))
    .limit(1);

  if (!form) return;
  const now = new Date();
  const decision = decideOwnerEmailAction({
    mode: form.emailNotifyMode,
    recipients: form.emailRecipients,
    cooldownMinutes: form.cooldownMinutes,
    lastInstantEmailAt: form.lastInstantEmailAt,
    now,
  });

  if (decision.action === "skip") {
    return;
  }

  if (decision.action === "send_instant") {
    const cooldownMs = Math.max(1, form.cooldownMinutes) * 60_000;
    const cutoff = new Date(now.getTime() - cooldownMs);
    const [claimed] = await params.db
      .update(schema.forms)
      .set({
        lastInstantEmailAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.forms.id, form.id),
          or(
            isNull(schema.forms.lastInstantEmailAt),
            lte(schema.forms.lastInstantEmailAt, cutoff)
          )
        )
      )
      .returning({
        id: schema.forms.id,
        name: schema.forms.name,
        emailRecipients: schema.forms.emailRecipients,
      });

    if (claimed) {
      const fields = Object.entries(params.submissionPayload).map(([label, val]) => ({
        label,
        value: typeof val === "string" ? val : JSON.stringify(val),
      }));
      const dashboardUrl = `${normalizeUrl(params.env.APP_URL)}/dashboard/forms/${form.id}`;
      const rendered = renderSubmissionAlertTemplate({
        formName: claimed.name,
        fields,
        dashboardUrl,
        encryptedFieldCount: params.encryptedFieldCount,
      });
      await sendResendEmail({
        apiKey: params.env.RESEND_API_KEY,
        from: params.env.RESEND_FROM_EMAIL,
        to: claimed.emailRecipients,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });
      return;
    }

    const fallbackNext = new Date(now.getTime() + cooldownMs);
    await params.db
      .update(schema.forms)
      .set({
        pendingDigestCount: sql`${schema.forms.pendingDigestCount} + 1`,
        nextDigestAt: sql`COALESCE(${schema.forms.nextDigestAt}, ${fallbackNext})`,
        updatedAt: now,
      })
      .where(eq(schema.forms.id, form.id));
    return;
  }

  await params.db
    .update(schema.forms)
    .set({
      pendingDigestCount: sql`${schema.forms.pendingDigestCount} + 1`,
      nextDigestAt: sql`COALESCE(${schema.forms.nextDigestAt}, ${decision.nextDigestAt})`,
      updatedAt: now,
    })
    .where(eq(schema.forms.id, form.id));
}

export async function sendQuotaWarningEmail(params: {
  db: AppDatabase;
  env: Pick<WorkerBindings, "RESEND_API_KEY" | "RESEND_FROM_EMAIL" | "APP_URL">;
  userId: string;
  percent: 80 | 100;
  used: number;
  planTier: PlanTier;
}): Promise<void> {
  const [user] = await params.db
    .select({ email: schema.users.email })
    .from(schema.users)
    .where(eq(schema.users.id, params.userId))
    .limit(1);
  if (!user) return;
  const plan = getPlan(params.planTier);
  const billingUrl = `${normalizeUrl(params.env.APP_URL)}/dashboard/billing`;
  const rendered = renderQuotaWarningTemplate({
    percent: params.percent,
    used: params.used,
    limit: plan.monthlySubmissions,
    planName: plan.name,
    billingUrl,
  });
  await sendResendEmail({
    apiKey: params.env.RESEND_API_KEY,
    from: params.env.RESEND_FROM_EMAIL,
    to: [user.email],
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

export async function flushDueFormDigests(
  db: AppDatabase,
  env: Pick<WorkerBindings, "RESEND_API_KEY" | "RESEND_FROM_EMAIL" | "APP_URL">
): Promise<number> {
  const now = new Date();
  const dueForms = await db
    .select()
    .from(schema.forms)
    .where(
      and(
        sql`${schema.forms.pendingDigestCount} > 0`,
        lte(schema.forms.nextDigestAt, now)
      )
    )
    .limit(50);

  let sentCount = 0;
  for (const form of dueForms) {
    if (form.emailNotifyMode === "off" || form.emailRecipients.length === 0) {
      await db
        .update(schema.forms)
        .set({ pendingDigestCount: 0, nextDigestAt: null, updatedAt: now })
        .where(eq(schema.forms.id, form.id));
      continue;
    }

    const recentSubmissions = await db
      .select({ payload: schema.submissions.payload })
      .from(schema.submissions)
      .where(
        and(
          eq(schema.submissions.formId, form.id),
          sql`${schema.submissions.status} != 'spam'`
        )
      )
      .orderBy(desc(schema.submissions.createdAt))
      .limit(Math.min(10, Math.max(1, form.pendingDigestCount)));

    const windowLabel =
      form.emailNotifyMode === "daily_digest"
        ? "Daily Summary"
        : form.emailNotifyMode === "hourly_digest"
          ? "Hourly Summary"
          : `${form.cooldownMinutes}m Cooldown Summary`;

    const dashboardUrl = `${normalizeUrl(env.APP_URL)}/dashboard/forms/${form.id}`;
    const rendered = renderDigestTemplate({
      formName: form.name,
      count: form.pendingDigestCount,
      windowLabel,
      previews: recentSubmissions.map((s) => formatSubmissionSummary(s.payload)),
      dashboardUrl,
    });

    const result = await sendResendEmail({
      apiKey: env.RESEND_API_KEY,
      from: env.RESEND_FROM_EMAIL,
      to: form.emailRecipients,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    if (result.ok) {
      await db
        .update(schema.forms)
        .set({
          pendingDigestCount: 0,
          nextDigestAt: null,
          lastInstantEmailAt: now,
          updatedAt: now,
        })
        .where(eq(schema.forms.id, form.id));
      sentCount += 1;
    }
  }
  return sentCount;
}
