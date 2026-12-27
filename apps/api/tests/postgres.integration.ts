import { beforeAll, afterAll, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { createApp, localOwner } from "../src/app";
import { connect } from "../src/db/client";
import { forms, owners } from "../src/db/schema";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const configured = process.env.DATABASE_URL;
for (const file of [".env", ".env.local"]) {
  if (existsSync(file))
    Object.assign(process.env, parseEnv(readFileSync(file, "utf8")));
}
if (configured) process.env.DATABASE_URL = configured;
const { db, pool } = connect();
const app = createApp(db, "http://127.0.0.1:5173", 3000);
const headers = {
  host: "127.0.0.1:3000",
  "x-open-forms": "local",
  "content-type": "application/json",
};
const email = { name: "email", type: "email", required: true };
const name = "integration-" + crypto.randomUUID();
let id: string;
let endpoint: string;
const api = (path: string, method = "GET", data?: unknown) =>
  app.request("/api/forms" + path, {
    method,
    headers,
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
const post = (data: unknown) =>
  app.request(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
async function inbox() {
  const result = await api("");
  const items = (await result.json()) as {
    id: string;
    entries: {
      id: string;
      version: number;
      read: boolean;
      values: Record<string, unknown>;
    }[];
  }[];
  return items.find((f) => f.id === id)!.entries;
}

beforeAll(async () => {
  await db.insert(owners).values({ id: localOwner }).onConflictDoNothing();
  const response = await api("", "POST", { name, fields: [email] });
  expect(response.status).toBe(201);
  const form = (await response.json()) as { id: string; publicId: string };
  id = form.id;
  endpoint = "/v1/f/" + form.publicId;
});
afterAll(async () => {
  try {
    if (id) await db.delete(forms).where(eq(forms.id, id));
  } finally {
    await pool.end();
  }
});
test("management calls require the local dashboard header", async () => {
  expect((await app.request("/api/forms")).status).toBe(403);
  expect(
    (
      await app.request("/api/forms", {
        headers: { ...headers, origin: "https://example.org" },
      })
    ).status,
  ).toBe(403);
});
test("invalid requests never reach the inbox", async () => {
  expect((await post({ email: "invalid" })).status).toBe(422);
  expect(
    (await post({ email: "a@example.com", other: "unknown" })).status,
  ).toBe(422);
  expect((await post({ email: "x".repeat(263000) })).status).toBe(413);
  expect(await inbox()).toHaveLength(0);
});
test("accepts HTML and multipart text submissions and persists read state", async () => {
  const multipart = new FormData();
  multipart.set("email", "test@example.com");
  for (const body of [
    new URLSearchParams({ email: "ada@example.com" }),
    multipart,
  ]) {
    expect((await app.request(endpoint, { method: "POST", body })).status).toBe(
      201,
    );
  }
  const rows = await inbox();
  expect(rows).toHaveLength(2);
  const path = "/" + id + "/submissions/" + rows[0]!.id + "/read";
  expect((await api(path, "PATCH")).status).toBe(200);
  expect((await inbox())[0]?.read).toBe(true);
});
test("concurrent schema edits preserve prior submissions and the public URL", async () => {
  const edit = () =>
    api("/" + id, "PATCH", {
      name,
      version: 1,
      fields: [
        email,
        { name: "score", type: "number", required: true, min: 1, max: 5 },
      ],
    });
  const results = await Promise.all([edit(), edit()]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await post({ email: "a@example.com" })).status).toBe(422);
  expect((await post({ email: "a@example.com", score: "4" })).status).toBe(201);
  const rows = await inbox();
  expect(rows.map((r) => r.version)).toEqual([2, 1, 1]);
  expect(rows[0]?.values.score).toBe(4);
});

test("dashboard accepts both loopback names only on its configured port", async () => {
  for (const origin of ["http://localhost:5173", "http://127.0.0.1:5173"]) {
    const response = await app.request("/api/forms", {
      headers: { ...headers, origin },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
  }
  const rejected = await app.request("/api/forms", {
    headers: { ...headers, origin: "http://localhost:5174" },
  });
  expect(rejected.status).toBe(403);
  expect(rejected.headers.has("access-control-allow-origin")).toBe(false);
});
