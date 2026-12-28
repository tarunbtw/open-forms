import { createHmac } from "node:crypto";
import type { Database } from "../db/client";

export function quotas(env: NodeJS.ProcessEnv = process.env) {
  const hosted = env.DEPLOYMENT_MODE === "render";
  function value(name: string, fallback: number) {
    if (hosted) return fallback;
    const raw = env[name] ?? "0";
    if (!/^\d+$/.test(raw) || Number(raw) > 2147483647)
      throw Error("Invalid " + name);
    return Number(raw);
  }
  return {
    forms: value("MAX_FORMS", 1),
    submissions: value("MONTHLY_SUBMISSIONS", 50),
    mail: value("DAILY_EMAILS", 250),
  };
}

export function counters(db: Database, clock?: () => number) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw Error("Missing BETTER_AUTH_SECRET");
  return async (rules: Record<string, number>, seconds = 60, peek = false) => {
    const keys = Object.keys(rules).map((key) =>
      createHmac("sha256", secret)
        .update("rate:" + key)
        .digest("hex"),
    );
    const result = await db.$client.query<{ retry: number }>(
      "select open_forms.admit($1,$2,$3,$4,$5) as retry",
      [keys, Object.values(rules), seconds * 1000, clock?.() ?? null, peek],
    );
    return result.rows[0]!.retry;
  };
}
export function submissionLimiter(db: Database, clock?: () => number) {
  const admit = counters(db, clock);
  return (address: string, form: string) =>
    admit({
      ["ip:" + address]: 60,
      ["form:" + form]: 120,
      ["pair:" + address + "/" + form]: 20,
    });
}
