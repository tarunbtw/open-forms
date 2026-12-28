import { createHash } from "node:crypto";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import type { Database } from "../db/client";

const flag = z
  .enum(["true", "false"])
  .optional()
  .transform((v) => v === "true");
const search = z.string().trim().max(200).default("");
const size = z.coerce.number().int().min(1).max(100).default(25);
const paging = {
  q: search,
  limit: size,
  cursor: z.string().max(512).optional(),
};
const formQuery = z.object({ ...paging, archived: flag }).strict();
const inboxQuery = z
  .object({ ...paging, unread: flag, since: z.string().max(512).optional() })
  .strict();
export const exportQuery = z
  .object({ q: search, unread: flag, format: z.enum(["json", "csv"]) })
  .strict();
const point = z.tuple([
  z.string(),
  z.string().datetime({ precision: 6 }),
  z.string().uuid(),
]);
type Row = { id: string; stamp: string };
function invalid(): never {
  throw new HTTPException(400, { message: "Invalid query or cursor" });
}
function cursor(scope: unknown[], token?: string) {
  const tag = createHash("sha256")
    .update(JSON.stringify(scope))
    .digest("base64url");
  const encode = (row: Row) =>
    Buffer.from(JSON.stringify([tag, row.stamp, row.id])).toString("base64url");
  if (token === undefined) return { time: null, id: null, encode };
  try {
    const bytes = Buffer.from(token, "base64url");
    const [key, time, id] = point.parse(JSON.parse(bytes.toString()));
    if (
      key !== tag ||
      bytes.toString("base64url") !== token ||
      !Number.isFinite(Date.parse(time)) ||
      new Date(time).toISOString().slice(0, 19) !== time.slice(0, 19) ||
      time.startsWith("0000")
    )
      invalid();
    return { time, id, encode };
  } catch {
    return invalid();
  }
}
const stamp = (col: string) =>
  "to_char(" +
  col +
  " at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')";
const summaries = `f.id,f.name,f.status,f.public_id as "publicId",f.version,
 f.archived_at as "archivedAt",f.updated_at as "updatedAt",f.endpoint_rotated_at as "endpointRotatedAt",
 jsonb_array_length(v.fields) as "fieldCount",
 (select count(*)::int from open_forms.submissions s where s.form_id=f.id) as "submissionCount",
 (select max(s.created_at) from open_forms.submissions s where s.form_id=f.id) as "lastResponse"`;
const formSource = `from open_forms.forms f join open_forms.schema_versions v on (v.form_id,v.version)=(f.id,f.version)`;
export async function detail(db: Database, owner: string, id: string) {
  if (!z.string().uuid().safeParse(id).success) invalid();
  const { rows } = await db.$client.query(
    `select ${summaries},v.fields ${formSource} where f.owner_id=$1 and f.id=$2`,
    [owner, id],
  );
  if (!rows[0]) throw new HTTPException(404, { message: "Form not found" });
  return rows[0];
}
export async function formPage(db: Database, owner: string, raw: unknown) {
  const parsed = formQuery.safeParse(raw);
  if (!parsed.success) invalid();
  const { limit, q, archived, cursor: token } = parsed.data;
  const pos = cursor(["forms", owner, archived, q], token);
  const { rows } = await db.$client.query(
    `select ${summaries},${stamp("f.created_at")} stamp ${formSource}
 where f.owner_id=$1 and (f.status='archived')=$2 and strpos(lower(f.name),lower($3))>0
 and ($4::timestamptz is null or (f.created_at,f.id)<($4,$5::uuid))
 order by f.created_at desc,f.id desc limit $6`,
    [owner, archived, q, pos.time, pos.id, limit + 1],
  );
  return {
    items: rows.slice(0, limit).map(({ stamp, ...row }) => row),
    nextCursor: rows.length > limit ? pos.encode(rows[limit - 1]) : null,
  };
}
export const ownerFilter =
  "f.owner_id=$1 and (($2::uuid is null and f.status<>'archived') or f.id=$2)";
export const entryFilter = `(not $4::boolean or s.read_at is null) and
 ($3::text='' or strpos(lower(f.name),lower($3))>0 or exists
 (select 1 from jsonb_each_text(s.payload) x where strpos(lower(x.value),lower($3))>0))`;
export type SubmissionRow = Row & {
  form_id: string;
  name: string;
  created_at: Date;
  read_at: Date | null;
  version: number;
  payload: Record<string, unknown>;
};
export function entry(row: SubmissionRow) {
  return {
    id: row.id,
    time: row.created_at.getTime(),
    read: !!row.read_at,
    version: row.version,
    values: row.payload,
  };
}
export function pageSql(newer = false) {
  return `select f.id form_id,f.name,r.*,${stamp("r.created_at")} stamp from open_forms.forms f
 cross join lateral (
 select s.id,s.created_at,s.read_at,s.version,s.payload from open_forms.submissions s
 where s.form_id=f.id and ${entryFilter}
 and ($5::timestamptz is null or (s.created_at,s.id)${newer ? ">" : "<"}($5,$6::uuid))
 order by s.created_at desc nulls last,s.id desc nulls last limit $7
 ) r where ${ownerFilter} order by r.created_at desc nulls last,r.id desc nulls last limit $7`;
}
export async function inboxPage(
  db: Database,
  owner: string,
  form: string | null,
  raw: unknown,
) {
  const parsed = inboxQuery.safeParse(raw);
  if (!parsed.success) invalid();
  const { limit, q, unread, cursor: token, since } = parsed.data;
  if (since !== undefined && token !== undefined) invalid();
  const pos = cursor(["entries", owner, form, q, unread], since ?? token);
  if (form !== null) {
    if (!z.string().uuid().safeParse(form).success) invalid();
    const check = await db.$client.query(
      "select 1 from open_forms.forms where owner_id=$1 and id=$2",
      [owner, form],
    );
    if (!check.rowCount)
      throw new HTTPException(404, { message: "Form not found" });
  }
  const { rows } = await db.$client.query<SubmissionRow>(
    pageSql(since !== undefined),
    [owner, form, q, unread, pos.time, pos.id, limit + 1],
  );
  return {
    items: rows
      .slice(0, limit)
      .map((row) => ({
        form: { id: row.form_id, name: row.name },
        entry: entry(row),
      })),
    head: rows[0] ? pos.encode(rows[0]) : null,
    nextCursor: rows.length > limit ? pos.encode(rows[limit - 1]!) : null,
  };
}
export async function overview(db: Database, owner: string, zone: string) {
  if (zone.length > 100) invalid();
  try {
    if (!/^[A-Za-z][A-Za-z0-9_+./-]*$/.test(zone)) invalid();
    zone = new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions()
      .timeZone;
  } catch {
    invalid();
  }
  const [counts, recent] = await Promise.all([
    db.$client.query(
      `select (select count(*)::int from open_forms.forms where owner_id=$1) as "totalForms",
 (select case when usage_month=to_char(now() at time zone 'UTC','YYYY-MM') then monthly_submissions else 0 end from open_forms.users where id=$1) as "monthlySubmissions",
 (select count(*)::int from open_forms.forms where owner_id=$1 and status<>'archived') forms,count(*)::int submissions,
 count(s.id) filter(where s.read_at is null)::int unread,
 count(s.id) filter(where s.created_at>=date_trunc('day',now(),$2))::int today
 from open_forms.forms f join open_forms.submissions s on f.id=s.form_id
 where f.owner_id=$1 and f.status<>'archived'`,
      [owner, zone],
    ),
    inboxPage(db, owner, null, { limit: 5 }),
  ]);
  return { ...counts.rows[0], recent: recent.items };
}
