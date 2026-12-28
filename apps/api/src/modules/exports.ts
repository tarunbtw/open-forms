import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Database } from "../db/client";
import {
  entry,
  entryFilter,
  exportQuery,
  ownerFilter,
  type SubmissionRow,
} from "./pages";

function csv(value: unknown) {
  const text = String(value ?? "");
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export async function exportEntries(
  db: Database,
  owner: string,
  form: string | null,
  raw: unknown,
  signal: AbortSignal,
  includeArchived = false,
) {
  const scope = includeArchived
    ? "f.owner_id=$1 and $2::uuid is null"
    : ownerFilter;
  const parsed = exportQuery.safeParse(raw);
  if (
    !parsed.success ||
    (form !== null && !z.string().uuid().safeParse(form).success)
  )
    throw new HTTPException(400, { message: "Invalid export options" });
  const { q, unread, format } = parsed.data;
  const json = format === "json";
  const client = await db.$client.connect();
  let closed = false;
  function abort() {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", abort);
    client.release(true);
  }
  signal.addEventListener("abort", abort, { once: true });
  try {
    signal.throwIfAborted();
    await client.query("begin isolation level repeatable read read only");
    if (form) {
      const found = await client.query(
        "select 1 from open_forms.forms f where " + ownerFilter,
        [owner, form],
      );
      if (!found.rowCount)
        throw new HTTPException(404, { message: "Form not found" });
    }
    const names = json
      ? []
      : (
          await client.query<{ name: string }>(
            `select distinct field->>'name' as name from open_forms.forms f
     join open_forms.schema_versions v on v.form_id=f.id cross join lateral jsonb_array_elements(v.fields) field
     where ${scope} order by name`,
            [owner, form],
          )
        ).rows.map((x) => x.name);
    await client.query(
      `declare entries no scroll cursor for
     select s.id,s.form_id,s.version,s.payload,s.created_at,s.read_at,f.name from open_forms.submissions s
     join open_forms.forms f on f.id=s.form_id where ${scope} and ${entryFilter}
     order by s.created_at desc nulls last,s.id desc nulls last`,
      [owner, form, q, unread],
    );
    const encoder = new TextEncoder();
    let first = true;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            json
              ? "["
              : [
                  "Submitted at",
                  ...(!form ? ["Form ID", "Form name"] : []),
                  ...names,
                ]
                  .map(csv)
                  .join(",") + "\r\n",
          ),
        );
      },
      async pull(controller) {
        try {
          const { rows } = await client.query<SubmissionRow>(
            "fetch forward 500 from entries",
          );
          if (closed) return;
          let chunk = "";
          for (const row of rows) {
            if (json)
              chunk +=
                (first ? "" : ",") +
                JSON.stringify(
                  form
                    ? entry(row)
                    : {
                        ...entry(row),
                        formId: row.form_id,
                        formName: row.name,
                      },
                );
            else
              chunk +=
                [
                  row.created_at.toISOString(),
                  ...(!form ? [row.form_id, row.name] : []),
                  ...names.map((n) => row.payload[n]),
                ]
                  .map(csv)
                  .join(",") + "\r\n";
            first = false;
          }
          const done = rows.length < 500;
          if (done) {
            await client.query("commit");
            if (closed) return;
            closed = true;
            signal.removeEventListener("abort", abort);
            client.release();
            if (json) chunk += "]";
          }
          if (chunk) controller.enqueue(encoder.encode(chunk));
          if (done) controller.close();
        } catch (error) {
          abort();
          controller.error(error);
        }
      },
      cancel: abort,
    });
    return new Response(stream, {
      headers: {
        "Content-Type": json ? "application/json" : "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="' + (form ?? "inbox") + "." + format + '"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    abort();
    throw error;
  }
}
