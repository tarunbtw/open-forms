import { and, desc, eq, gte, sql } from "drizzle-orm";
import { Hono } from "hono";
import { ERROR_CODES, getPlan, type PlanTier } from "@formsy/shared";
import { requireSession, type AppVariables } from "../auth/middleware";
import { currentPeriodKey, schema } from "../db/client";
import type { WorkerBindings } from "../env";

function buildDaySeries(days: number): string[] {
  const result: string[] = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86_400_000);
    result.push(d.toISOString().slice(0, 10));
  }
  return result;
}

export const analyticsRoutes = new Hono<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>()
  .use("*", requireSession)
  .get("/overview", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const periodKey = currentPeriodKey();

    const [sub] = await db
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, user.id))
      .limit(1);
    const tier: PlanTier = sub && sub.status === "active" ? sub.planTier : "free";
    const plan = getPlan(tier);

    const [usage] = await db
      .select()
      .from(schema.usagePeriods)
      .where(
        and(eq(schema.usagePeriods.userId, user.id), eq(schema.usagePeriods.periodKey, periodKey))
      )
      .limit(1);

    const [totals] = await db
      .select({
        formCount: sql<number>`count(distinct ${schema.forms.id})::int`,
      })
      .from(schema.forms)
      .where(eq(schema.forms.userId, user.id));

    const since = new Date(Date.now() - 14 * 86_400_000);
    const dailyRows = await db
      .select({
        day: sql<string>`to_char(${schema.submissions.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
        clean: sql<number>`count(*) filter (where ${schema.submissions.status} != 'spam')::int`,
        spam: sql<number>`count(*) filter (where ${schema.submissions.status} = 'spam')::int`,
      })
      .from(schema.submissions)
      .innerJoin(schema.forms, eq(schema.submissions.formId, schema.forms.id))
      .where(and(eq(schema.forms.userId, user.id), gte(schema.submissions.createdAt, since)))
      .groupBy(sql`to_char(${schema.submissions.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`);

    const byDay = new Map(dailyRows.map((r) => [r.day, r]));
    const timeseries = buildDaySeries(14).map((day) => ({
      day,
      clean: byDay.get(day)?.clean ?? 0,
      spam: byDay.get(day)?.spam ?? 0,
    }));

    return c.json({
      plan: {
        tier,
        name: plan.name,
        monthlySubmissions: plan.monthlySubmissions,
        maxForms: plan.maxForms,
        maxStorageBytes: plan.maxStorageBytes,
      },
      usage: {
        periodKey,
        acceptedCount: usage?.acceptedCount ?? 0,
        spamCount: usage?.spamCount ?? 0,
        storageBytes: usage?.storageBytes ?? 0,
        activeForms: totals?.formCount ?? 0,
      },
      timeseries,
    });
  })
  .get("/forms/:id/rejections", async (c) => {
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

    const rejections = await db
      .select()
      .from(schema.submissionRejections)
      .where(eq(schema.submissionRejections.formId, form.id))
      .orderBy(desc(schema.submissionRejections.createdAt))
      .limit(100);

    return c.json({ rejections });
  })
  .get("/forms/:id/summary", async (c) => {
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

    const [counts] = await db
      .select({
        inbox: sql<number>`count(*) filter (where ${schema.submissions.status} in ('unread', 'read'))::int`,
        unread: sql<number>`count(*) filter (where ${schema.submissions.status} = 'unread')::int`,
        archived: sql<number>`count(*) filter (where ${schema.submissions.status} = 'archived')::int`,
        spam: sql<number>`count(*) filter (where ${schema.submissions.status} = 'spam')::int`,
      })
      .from(schema.submissions)
      .where(eq(schema.submissions.formId, form.id));

    return c.json({
      counts: counts ?? { inbox: 0, unread: 0, archived: 0, spam: 0 },
    });
  });
