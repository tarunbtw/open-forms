import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { submissions } from "../db/schema";

export function fingerprint(fields: Record<string, unknown>) {
  const canonical = JSON.stringify(fields, (_, value: unknown) => {
    if (value === null || typeof value !== "object" || Array.isArray(value))
      return value;
    return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export async function previousSubmission(
  db: Pick<Database,"select">,
  formId: string,
  key: string,
) {
  const [row] = await db
    .select({
      id: submissions.id,
      version: submissions.version,
      requestHash: submissions.requestHash,
    })
    .from(submissions)
    .where(
      and(eq(submissions.formId, formId), eq(submissions.idempotencyKey, key)),
    );
  return row;
}
