import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { createApp } from "../apps/api/src/app.ts";
import { connect } from "../apps/api/src/db/client.ts";
import { forms, user, versions } from "../apps/api/src/db/schema.ts";

const database = new URL(process.env.TEST_DATABASE_URL ?? "");
assert.equal(database.hostname, "127.0.0.1", "Use a disposable local database");
assert.equal(database.search, "", "Use a plain local connection URL");
process.env.DATABASE_URL = database.href;
process.env.BETTER_AUTH_SECRET = crypto.randomUUID();
const { db, pool } = connect();
const owners = Array.from({ length: 25 }, () => crypto.randomUUID());
const paths = owners.map(
  () => "/v1/f/frm_" + randomBytes(15).toString("base64url"),
);
const origin = "https://example.test";
const app = createApp(
  db,
  origin,
  0,
  origin,
  undefined,
  {
    required: true,
    send: async () => {
      throw Error("Unexpected mail");
    },
  },
  null,
  { forms: 1, submissions: 50, mail: 250 },
);
const server = createServer(getRequestListener(app.fetch));
try {
  await db.transaction(async (tx) => {
    await tx
      .insert(user)
      .values(
        owners.map((id) => ({
          id,
          name: "Benchmark",
          email: id + "@example.test",
        })),
      );
    const created = await tx
      .insert(forms)
      .values(
        owners.map((ownerId, i) => ({
          ownerId,
          name: "Waitlist",
          publicId: paths[i].split("/").pop(),
        })),
      )
      .returning({ id: forms.id });
    await tx.insert(versions).values(
      created.map(({ id }) => ({
        formId: id,
        version: 1,
        fields: [{ name: "email", type: "email", required: true }],
      })),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const concurrency = 5;
  async function run(start, count) {
    const times = [];
    let cursor = start;
    const workers = Array.from({ length: concurrency }, async () => {
      while (cursor < start + count) {
        const i = cursor++;
        const options = {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
            "X-Real-IP": "192.0.2." + (1 + (i % 75)),
          },
          body: JSON.stringify({ email: "visitor" + i + "@example.test" }),
          signal: AbortSignal.timeout(10000),
        };
        const t = performance.now();
        const response = await fetch(base + paths[i % paths.length], options);
        const receipt = await response.json();
        times.push(performance.now() - t);
        assert.equal(response.status, 201, JSON.stringify(receipt));
        assert.equal(receipt.received, true);
      }
    });
    const results = await Promise.allSettled(workers);
    for (const result of results)
      if (result.status === "rejected") throw result.reason;
    return times.sort((a, b) => a - b);
  }
  await run(0, 50);
  const times = await run(50, 1000);
  const { rows } = await pool.query(
    "select count(*) from open_forms.submissions s join open_forms.forms f on f.id=s.form_id where f.owner_id=any($1)",
    [owners],
  );
  assert.equal(Number(rows[0].count), 1050);
  console.log({
    requests: times.length,
    concurrency,
    ...Object.fromEntries(
      [50, 95, 99].map((p) => [
        "p" + p + "Ms",
        Number(times[Math.ceil((times.length * p) / 100) - 1].toFixed(2)),
      ]),
    ),
  });
} finally {
  server.close();
  server.closeAllConnections();
  try {
    await pool.query("delete from open_forms.users where id=any($1)", [owners]);
  } finally {
    await pool.end();
  }
}
