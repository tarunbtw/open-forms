import { createAuth } from "../src/auth";
import { removeAccount } from "../src/modules/deletion";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { createHash } from "node:crypto";
import { googleOptions } from "../src/google";
import { createMail, type MailOptions } from "../src/mail";
import { submissionLimiter, counters, quotas } from "../src/ingestion/limits";
import { vi, beforeAll, afterAll, expect, test } from "vitest";
import { inArray } from "drizzle-orm";
import { createApp } from "../src/app";
import { connect } from "../src/db/client";
import { forms, user, verification } from "../src/db/schema";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { getRequestListener } from "@hono/node-server";
import { parseEnv } from "node:util";

const useMailpit = process.env.MAILPIT_TEST === "1";
const configured = process.env.DATABASE_URL;
for (const file of [".env", ".env.local"]) {
  if (existsSync(file))
    Object.assign(process.env, parseEnv(readFileSync(file, "utf8")));
}
if (configured) process.env.DATABASE_URL = configured;
process.env.BETTER_AUTH_SECRET = crypto.randomUUID();
const { db, pool } = connect();
let now = 0;
const server = createServer();
const origin = "http://127.0.0.1:5173";
let base: string;
const request = (path: string, init?: RequestInit) => fetch(base + path, init);
const headers = { origin, cookie: "", "content-type": "application/json" };
const accounts = ["alice", "bob"].map((name) => ({
  name,
  email: crypto.randomUUID() + "@example.com",
  password: crypto.randomUUID(),
}));
const captured: Parameters<MailOptions["send"]>[0][] = [];
const mail = useMailpit
  ? createMail({})
  : {
      required: true,
      send: async (message: Parameters<MailOptions["send"]>[0]) => {
        captured.push(message);
      },
    };
const mailpit = "http://127.0.0.1:8025/api/v1";
const disposable = new Set<string>();
async function messageFor(email: string, subject: string) {
  let text = "";
  await vi.waitFor(
    async () => {
      if (!useMailpit) {
        const index = captured.findIndex(
          (m) => m.to === email && m.subject === subject,
        );
        if (index >= 0) text = captured.splice(index, 1)[0]!.text;
      } else {
        const response = await fetch(
          mailpit + "/search?query=" + encodeURIComponent("to:" + email),
        );
        const { messages } = (await response.json()) as {
          messages: {
            ID: string;
            Subject: string;
            To: { Address: string }[];
          }[];
        };
        const match = messages.find(
          (m) =>
            !disposable.has(m.ID) &&
            m.Subject === subject &&
            m.To.some((t) => t.Address === email),
        );
        if (match) {
          disposable.add(match.ID);
          const mail = (await (
            await fetch(mailpit + "/message/" + match.ID)
          ).json()) as { Text: string; HTML: string };
          if (!mail.HTML.includes(subject)) throw Error("Missing HTML body");
          text = mail.Text;
        }
      }
      if (!text) throw Error("Email not received");
    },
    { timeout: 5000 },
  );
  return text;
}
async function tokenFor(email: string, verify: boolean) {
  const text = await messageFor(
    email,
    verify ? "Verify your email" : "Reset your password",
  );
  const link = text
    .split(/\s+/)
    .find((line) =>
      line.startsWith(
        origin + (verify ? "/verify-email#" : "/reset-password#"),
      ),
    );
  if (!link) throw Error("Missing action link");
  const token = new URLSearchParams(new URL(link).hash.slice(1)).get("token");
  if (!token) throw Error("Missing token");
  return token;
}
async function register(account: (typeof accounts)[number]) {
  const signup = await auth("sign-up/email", account);
  expect(signup.status).toBe(200);
  expect(signup.headers.has("set-cookie")).toBe(false);
  let token = await tokenFor(account.email, true);
  if (account === accounts[1]) {
    const email = account.email;
    const resend = await auth("send-verification-email", { email });
    expect(resend.status).toBe(429);
    expect(Number(resend.headers.get("Retry-After"))).toBeGreaterThan(0);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 3601000);
      const expired = await request(
        "/api/auth/verify-email?token=" + encodeURIComponent(token),
        { headers },
      );
      expect(expired.status).toBe(401);
      expect((await auth("send-verification-email", { email })).status).toBe(
        200,
      );
      token = await tokenFor(email, true);
    } finally {
      vi.useRealTimers();
    }
  }
  const verify = await request(
    "/api/auth/verify-email?token=" + encodeURIComponent(token),
    { headers: { ...headers, cookie: "" } },
  );
  return cookieFor(verify);
}
let bob = "";
function auth(path: string, data: unknown, cookie = "") {
  return request("/api/auth/" + path, {
    method: "POST",
    headers: { ...headers, cookie },
    body: JSON.stringify(data),
  });
}
async function cookieFor(response: Response) {
  expect(response.status).toBe(200);
  const cookies = response.headers.getSetCookie();
  expect(cookies.some((v) => /httponly/i.test(v))).toBe(true);
  await response.text();
  return cookies.map((v) => v.split(";")[0]).join("; ");
}
const email = { name: "email", type: "email", required: true };
const name = "integration-" + crypto.randomUUID();
let id: string;
let endpoint: string;
const api = (
  path: string,
  method = "GET",
  data?: unknown,
  cookie = headers.cookie,
) =>
  request("/api/forms" + path, {
    method,
    headers: { ...headers, cookie },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
const post = (data: unknown) =>
  request(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
const inbox = () => entriesFor(id);
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No test server");
  base = "http://127.0.0.1:" + address.port;
  app = createApp(
    db,
    origin,
    address.port,
    undefined,
    submissionLimiter(db, () => now),
    mail,
    googleOptions({
      GOOGLE_CLIENT_ID: "test-client",
      GOOGLE_CLIENT_SECRET: "test-secret",
    }),
    quotas({}),
    counters(db, () => Date.now() + now),
  );
  server.on("request", getRequestListener(app.fetch));
  headers.cookie = await register(accounts[0]!);
  bob = await register(accounts[1]!);
  const response = await api("", "POST", { name, fields: [email] });
  expect(response.status).toBe(201);
  const form = (await response.json()) as { id: string; publicId: string };
  id = form.id;
  endpoint = "/v1/f/" + form.publicId;
});
afterAll(async () => {
  try {
    server.close();
    const testUsers = inArray(
      user.email,
      accounts.map((u) => u.email),
    );
    await db.transaction(async (tx) => {
      await tx
        .delete(forms)
        .where(
          inArray(
            forms.ownerId,
            tx.select({ id: user.id }).from(user).where(testUsers),
          ),
        );
      await tx
        .delete(verification)
        .where(
          inArray(
            verification.value,
            tx.select({ id: user.id }).from(user).where(testUsers),
          ),
        );
      await tx.delete(user).where(testUsers);
    });
  } finally {
    await pool.end();
    if (disposable.size) {
      const response = await fetch(mailpit + "/messages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ IDs: [...disposable] }),
      });
      if (!response.ok) throw Error("Mailpit test cleanup failed");
    }
  }
});
test("management requires a session and rejects untrusted origins", async () => {
  expect(
    (await request("/api/forms", { headers: { "x-open-forms": "local" } }))
      .status,
  ).toBe(401);
  expect((await api("", "POST", {}, "")).status).toBe(401);
  expect(
    (await api("", "GET", undefined, headers.cookie + "tampered")).status,
  ).toBe(401);
  expect((await request("/api/auth/get-session", { headers })).status).toBe(
    200,
  );
  expect(
    (
      await request("/api/forms", {
        headers: { ...headers, "x-workspace-user": "other" },
      })
    ).status,
  ).toBe(401);
  expect(
    (
      await request("/api/forms", {
        headers: { ...headers, origin: "https://example.org" },
      })
    ).status,
  ).toBe(403);
});
test("invalid requests never reach the inbox", async () => {
  const upload = new FormData();
  upload.append("email", "test@example.com");
  upload.append("attachment", new File(["file"], "notes.txt"));
  expect(
    (await request(endpoint, { method: "POST", body: upload })).status,
  ).toBe(415);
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
    expect((await request(endpoint, { method: "POST", body })).status).toBe(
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

test("Google sign-in, single-provider enforcement and deletion", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  const original = globalThis.fetch;
  const provider = { provider: "google" };
  const fresh = crypto.randomUUID() + "@example.com";
  const alice = accounts[0]!;
  const sub = crypto.randomUUID();
  let claims = { email: alice.email, sub, email_verified: true };
  let nonce: string | null = null;
  let challenge = "";
  const intercept = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.startsWith(base + "/")) return original(input, init);
      if (url === "https://www.googleapis.com/oauth2/v3/certs")
        return Response.json({
          keys: [{ ...jwk, kid: "example", alg: "RS256" }],
        });
      if (url !== "https://oauth2.googleapis.com/token")
        throw Error("Unexpected provider request");
      const params = new URLSearchParams(String(init?.body));
      expect(params.get("redirect_uri")).toBe(
        base + "/api/auth/callback/google",
      );
      expect(
        createHash("sha256")
          .update(params.get("code_verifier")!)
          .digest("base64url"),
      ).toBe(challenge);
      const token = await new SignJWT({
        ...claims,
        name: "Google Example",
        ...(nonce ? { nonce } : {}),
      })
        .setProtectedHeader({ alg: "RS256", kid: "example" })
        .setIssuer("https://accounts.google.com")
        .setAudience("test-client")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);
      return Response.json({
        access_token: "test-access",
        id_token: token,
        token_type: "Bearer",
        expires_in: 3600,
        scope: "openid email profile",
      });
    });
  async function start() {
    const response = await auth("sign-in/social", provider);
    expect(response.status).toBe(200);
    const url = new URL((await response.json()).url);
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toBe(
      base + "/api/auth/callback/google",
    );
    nonce = url.searchParams.get("nonce");
    challenge = url.searchParams.get("code_challenge")!;
    const state = url.searchParams.get("state")!;
    const stateCookie = response.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
    expect(stateCookie).toBeTruthy();
    return async (query = "code=test") => {
      const result = await request(
        "/api/auth/callback/google?state=" +
          encodeURIComponent(state) +
          "&" +
          query,
        {
          redirect: "manual",
          headers: { cookie: stateCookie },
        },
      );
      expect(result.status).toBe(302);
      const redirect = new URL(result.headers.get("location")!);
      expect(redirect.origin).toBe(origin);
      return {
        error: redirect.searchParams.get("error"),
        url: redirect.href,
        cookie: result.headers
          .getSetCookie()
          .map((v) => v.split(";")[0])
          .join("; "),
      };
    };
  }
  try {
    expect((await auth("link-social", provider, headers.cookie)).status).toBe(
      404,
    );
    expect((await request("/api/auth/list-accounts", { headers })).status).toBe(
      404,
    );
    const duplicate = await auth("sign-up/email", {
      ...alice,
      email: alice.email.toUpperCase(),
    });
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ code: "EMAIL_IN_USE" });
    expect(
      (
        await auth("sign-in/social", {
          ...provider,
          callbackURL: "https://example.org",
        })
      ).status,
    ).toBe(400);
    expect((await (await start())("error=access_denied")).error).toBe(
      "access_denied",
    );
    expect((await (await start())()).error).toBe("account_not_linked");
    expect((await api("/" + id)).status).toBe(200);
    expect(
      (await manage(headers.cookie, "/reauthenticate/google", "POST", {}))
        .status,
    ).toBe(403);
    claims.email_verified = false;
    expect((await (await start())()).error).toBe("GOOGLE_EMAIL_UNVERIFIED");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 61000);
    claims = { email: fresh, sub: crypto.randomUUID(), email_verified: true };
    const signup = await (await start())();
    expect(signup.url).toBe(origin + "/dashboard");
    expect((await api("/" + id, "GET", undefined, signup.cookie)).status).toBe(
      404,
    );
    expect((await (await start())()).url).toBe(origin + "/dashboard");
    const current = signup.cookie;
    const stored = await pool.query(
      "select user_id,access_token,refresh_token,id_token from open_forms.accounts where provider_id='google' and account_id=$1",
      [claims.sub],
    );
    expect(stored.rows).toHaveLength(1);
    const uid = stored.rows[0].user_id;
    expect(stored.rows[0]).toMatchObject({
      access_token: null,
      id_token: null,
      refresh_token: null,
    });
    const attemptFromOtherClient = (
      path: string,
      data: unknown,
      serverApp = app,
    ) =>
      serverApp.request(
        base + "/api/auth/" + path,
        {
          method: "POST",
          headers: {
            origin,
            host: new URL(base).host,
            "content-type": "application/json",
          },
          body: JSON.stringify(data),
        },
        { incoming: { socket: { remoteAddress: "192.0.2.44" } } } as Parameters<
          typeof app.request
        >[2],
      );
    const credentials = { ...alice, email: fresh.toUpperCase() };
    expect(
      (await attemptFromOtherClient("sign-up/email", credentials)).status,
    ).toBe(409);
    const wrongMethod = await attemptFromOtherClient(
      "sign-in/email",
      credentials,
    );
    expect(wrongMethod.status).toBe(403);
    expect(await wrongMethod.json()).toMatchObject({ code: "GOOGLE_REQUIRED" });
    const emailOnly = createApp(
      db,
      origin,
      Number(new URL(base).port),
      undefined,
      undefined,
      mail,
      null,
    );
    const disabled = await attemptFromOtherClient(
      "sign-in/email",
      credentials,
      emailOnly,
    );
    expect(disabled.status).toBe(403);
    expect(await disabled.json()).toMatchObject({ code: "GOOGLE_DISABLED" });
    const recovery = await attemptFromOtherClient("request-password-reset", {
      email: fresh,
    });
    expect(recovery.status).toBe(200);
    expect(await recovery.json()).toMatchObject({ status: true });
    expect(
      (
        await pool.query(
          "select 1 from open_forms.verifications where value=$1",
          [uid],
        )
      ).rowCount,
    ).toBe(0);
    expect(captured.some((m) => m.to === fresh)).toBe(false);
    const legacy = crypto.randomUUID();
    const context = await createAuth(db, [origin], base, mail, null).$context;
    await context.internalAdapter.createVerificationValue({
      identifier: "reset-password:" + legacy,
      value: uid,
      expiresAt: new Date(Date.now() + 600000),
    });
    expect(
      (
        await attemptFromOtherClient("reset-password", {
          token: legacy,
          newPassword: crypto.randomUUID(),
        })
      ).status,
    ).toBe(400);
    expect((await api("", "GET", undefined, current)).status).toBe(200);
    await expect(
      pool.query(
        "insert into open_forms.accounts (id,user_id,provider_id,account_id) values ($1,$2,'credential',$2)",
        [crypto.randomUUID(), uid],
      ),
    ).rejects.toMatchObject({
      code: "23505",
      constraint: "account_user_unique_idx",
    });
    const begin = async () => {
      const start = await manage(current, "/reauthenticate/google", "POST", {});
      expect(start.status).toBe(200);
      const url = new URL((await start.json()).url);
      nonce = url.searchParams.get("nonce");
      expect(nonce).toBeTruthy();
      challenge = url.searchParams.get("code_challenge")!;
      const state = url.searchParams.get("state");
      expect(state).toMatch(/^delete\./);
      return (cookie = current) =>
        request("/api/auth/callback/google?code=test&state=" + state, {
          headers: { cookie },
          redirect: "manual",
        });
    };
    expect(
      await (await manage(current, "/deletion-summary")).json(),
    ).toMatchObject({ google: true, password: false, verifiedUntil: null });
    const originalSubject = claims.sub;
    const wrong = await begin();
    claims.sub = crypto.randomUUID();
    expect((await wrong()).headers.get("location")).toBe(
      origin + "/dashboard?deletion=failed",
    );
    claims.sub = originalSubject;
    expect((await wrong()).headers.get("location")).toBe(
      origin + "/dashboard?deletion=failed",
    );
    expect((await erase(current)).status).toBe(403);
    const badNonce = await begin();
    nonce = "wrong";
    expect((await badNonce()).headers.get("location")).toBe(
      origin + "/dashboard?deletion=failed",
    );
    const correct = await begin();
    expect((await correct(bob)).headers.get("location")).toBe(
      origin + "/dashboard?deletion=failed",
    );
    const success = await correct();
    expect(success.headers.get("location")).toBe(
      origin + "/dashboard?deletion=confirm",
    );
    const cookie = current + "; " + grantCookie(success);
    expect((await api("", "GET", undefined, current)).status).toBe(200);
    const responses = await Promise.all([erase(cookie), erase(cookie)]);
    expect(responses.filter((r) => r.status === 204)).toHaveLength(1);
    expect(responses.some((r) => [401, 403].includes(r.status))).toBe(true);
    expect((await api("", "GET", undefined, current)).status).toBe(401);
    expect((await api("/" + id)).status).toBe(200);
  } finally {
    vi.useRealTimers();
    intercept.mockRestore();
    await pool.query("delete from open_forms.users where email=$1", [fresh]);
  }
});
test("dashboard accepts both loopback names only on its configured port", async () => {
  for (const origin of ["http://localhost:5173", "http://127.0.0.1:5173"]) {
    const response = await request("/api/forms", {
      headers: { ...headers, origin },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
  }
  const rejected = await request("/api/forms", {
    headers: { ...headers, origin: "http://localhost:5174" },
  });
  expect(rejected.status).toBe(403);
  expect(rejected.headers.has("access-control-allow-origin")).toBe(false);
});

test("two users only see and manage their own forms and submissions", async () => {
  const draft = { name: "Bob", fields: [email] };
  const created = await api("", "POST", draft, bob);
  expect(created.status).toBe(201);
  const second = (await created.json()) as {
    id: string;
    publicId: string;
    ownerId: string;
  };
  expect(
    (await api("", "POST", { ...draft, ownerId: second.ownerId })).status,
  ).toBe(422);
  expect(
    (
      await request("/v1/f/" + second.publicId, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "second@example.com" }),
      })
    ).status,
  ).toBe(201);
  const list = (await (await api("", "GET", undefined, bob)).json()) as {
    items: { id: string; submissionCount: number }[];
  };
  expect(list.items.map((f) => f.id)).toEqual([second.id]);
  expect(list.items[0]!.submissionCount).toBe(1);
  const first = (await (await api("")).json()) as { items: { id: string }[] };
  expect(first.items.map((f) => f.id)).toEqual([id]);
  for (const suffix of [
    "",
    "/submissions",
    "/submissions/export?format=json",
  ]) {
    expect((await api("/" + id + suffix, "GET", undefined, bob)).status).toBe(
      404,
    );
  }
  expect(
    (await api("/" + id, "PATCH", { ...draft, version: 2 }, bob)).status,
  ).toBe(404);
  expect(
    (await api("/" + second.id, "PATCH", { ...draft, version: 1 })).status,
  ).toBe(404);
  const row = (await inbox())[0]!;
  for (const formId of [id, second.id]) {
    expect(
      (
        await api(
          "/" + formId + "/submissions/" + row.id + "/read",
          "PATCH",
          undefined,
          bob,
        )
      ).status,
    ).toBe(404);
  }
  expect((await inbox())[0]?.read).toBe(false);
});
async function newEndpoint() {
  const response = await api("", "POST", {
    name,
    fields: [email, { name: "score", type: "number", required: false }],
  });
  expect(response.status).toBe(201);
  const form = (await response.json()) as { publicId: string; id: string };
  return { path: "/v1/f/" + form.publicId, id: form.id };
}
function keyed(path: string, key: string, data: unknown, source = "192.0.2.1") {
  return request(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key,
      "X-Forwarded-For": source,
      origin: "https://example.org",
    },
    body: JSON.stringify(data),
  });
}
async function entriesFor(formId: string) {
  const result = await api("/" + formId + "/submissions");
  expect(result.status).toBe(200);
  const page = (await result.json()) as {
    items: {
      entry: {
        id: string;
        version: number;
        read: boolean;
        values: { email: string; score?: number };
      };
    }[];
  };
  return page.items.map((r) => r.entry);
}
test("a concurrent burst stores one row and throttled retries recover after the window", async () => {
  now += 60000;
  const { path, id } = await newEndpoint();
  const key = crypto.randomUUID();
  const payload = { email: "retry@example.com", score: 1 };
  const options = await request(path, {
    method: "OPTIONS",
    headers: {
      origin: "https://example.org",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Idempotency-Key",
    },
  });
  expect(options.headers.get("access-control-allow-headers")).toContain(
    "Idempotency-Key",
  );
  const results = await Promise.all(
    Array.from({ length: 24 }, (_, i) =>
      keyed(path, key, payload, "192.0.2." + i),
    ),
  );
  const ok = results.filter((r) => r.status === 201);
  expect(ok).toHaveLength(20);
  expect(
    ok.filter((r) => r.headers.get("Idempotency-Replayed") === "true"),
  ).toHaveLength(19);
  const receipts = await Promise.all(ok.map((r) => r.json()));
  expect(new Set(receipts.map((v) => JSON.stringify(v))).size).toBe(1);
  const blocked = results.filter((r) => r.status === 429);
  expect(blocked).toHaveLength(4);
  for (const r of blocked) {
    expect(r.headers.get("Retry-After")).toBe("60");
    expect(r.headers.get("Access-Control-Expose-Headers")).toContain(
      "Retry-After",
    );
  }
  now += 59999;
  const last = await keyed(path, "fresh", payload);
  expect(last.status).toBe(429);
  expect(last.headers.get("Retry-After")).toBe("1");
  now++;
  const retry = await keyed(path, key, { score: 1, email: payload.email });
  expect(await retry.json()).toEqual(receipts[0]);
  expect(await entriesFor(id)).toHaveLength(1);
  expect((await keyed(path, "fresh", payload)).status).toBe(201);
  expect(await entriesFor(id)).toHaveLength(2);
  const changed = await api("/" + id, "PATCH", {
    version: 1,
    name,
    fields: [email],
  });
  expect(changed.status).toBe(200);
  expect(await (await keyed(path, key, payload)).json()).toEqual(receipts[0]);
  expect((await keyed(path, key, { ...payload, score: 2 })).status).toBe(409);
});
test("different concurrent payloads have one winner, keys are scoped to a form, errors can be corrected", async () => {
  now += 60000;
  const { path, id } = await newEndpoint();
  const key = crypto.randomUUID();
  const data = [
    { email: "first@example.com" },
    { email: "second@example.com" },
  ];
  const race = await Promise.all(data.map((value) => keyed(path, key, value)));
  expect(race.map((r) => r.status).sort()).toEqual([201, 409]);
  const winner = race.findIndex((r) => r.status === 201);
  const rows = await entriesFor(id);
  expect(rows).toHaveLength(1);
  expect(rows[0]?.values.email).toBe(data[winner]?.email);
  expect((await keyed(path, key, data[winner])).status).toBe(201);
  expect((await keyed(path, key, data[1 - winner])).status).toBe(409);
  expect((await keyed(path, "invalid key", data[0])).status).toBe(400);
  expect((await keyed(path, "correctable", { email: "invalid" })).status).toBe(
    422,
  );
  const submit = () =>
    request(path, {
      method: "POST",
      headers: { "Idempotency-Key": "correctable" },
      body: new URLSearchParams({ email: "form@example.com" }),
    });
  const saved = await submit();
  expect(saved.status).toBe(201);
  expect(await (await submit()).json()).toEqual(await saved.json());
  expect(await entriesFor(id)).toHaveLength(2);
  expect(
    (await keyed(endpoint, key, { email: "other@example.com", score: 2 }))
      .status,
  ).toBe(201);
});
function manage(cookie: string, path: string, method = "GET", body?: unknown) {
  return request("/api/account" + path, {
    headers: { ...headers, cookie },
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
function grantCookie(response: Response) {
  const receipt = response.headers
    .getSetCookie()
    .find((c) => c.startsWith("open-forms.delete="));
  expect(receipt).toMatch(/HttpOnly/i);
  return receipt!.split(";")[0]!;
}
const erase = (cookie: string) =>
  manage(cookie, "", "DELETE", { confirmation: "DELETE" });

test("only owners can erase an archived form, once, including all versions", async () => {
  now += 60000;
  const { path, id } = await newEndpoint();
  const route = "/" + id;
  const data = { email: "archive@example.com" };
  expect((await keyed(path, "key", data)).status).toBe(201);
  expect(
    (await api(route, "PATCH", { name, version: 1, fields: [email] })).ok,
  ).toBe(true);
  const archive = async () => ({
    name,
    archivedAt: (await (await api(route + "/archive", "POST", {})).json())
      .archivedAt,
  });
  const first = await archive();
  expect((await api(route, "DELETE", first, bob)).status).toBe(404);
  expect((await api(route, "DELETE", { ...first, name: "wrong" })).status).toBe(
    409,
  );
  await api(route + "/restore", "POST", {});
  expect((await api(route, "DELETE", first)).status).toBe(409);
  const current = await archive();
  expect((await api(route, "DELETE", first)).status).toBe(409);
  const [a, b, ...writes] = await Promise.all([
    api(route, "DELETE", current),
    api(route, "DELETE", current),
    ...Array.from({ length: 5 }, (_, i) => keyed(path, "new" + i, data)),
  ]);
  expect([a!.status, b!.status].sort()).toEqual([204, 404]);
  expect(writes.every((w) => w.status === 404)).toBe(true);
  for (const table of ["schema_versions", "submissions"])
    expect(
      (
        await pool.query(
          "select 1 from open_forms." + table + " where form_id=$1",
          [id],
        )
      ).rowCount,
    ).toBe(0);
  expect((await keyed(path, "key", data)).status).toBe(404);
});

test("pause, archive and restore preserve entries and enforce ownership", async () => {
  now += 60000;
  const { path, id } = await newEndpoint();
  const action = (name: string, cookie = headers.cookie) =>
    api(
      "/" + id + "/" + name,
      "POST",
      name === "regenerate" ? { expectedPublicId: path.slice(6) } : {},
      cookie,
    );
  const data = { email: "lifecycle@example.com" };
  const saved = await keyed(path, "original", data);
  expect(saved.status).toBe(201);
  const receipt = await saved.json();
  for (const name of ["pause", "resume", "archive", "restore", "regenerate"])
    expect((await action(name, bob)).status).toBe(404);
  expect((await action("restore")).status).toBe(409);
  for (let i = 0; i < 2; i++)
    expect(await (await action("pause")).json()).toMatchObject({
      status: "paused",
    });
  const blocked = await keyed(path, "new", data);
  expect(blocked.status).toBe(403);
  expect(await blocked.json()).toMatchObject({ code: "FORM_PAUSED" });
  expect(await (await keyed(path, "original", data)).json()).toEqual(receipt);
  expect(
    (await keyed(path, "original", { email: "different@example.com" })).status,
  ).toBe(409);
  const edit = { version: 1, name, fields: [email] };
  expect((await api("/" + id, "PATCH", edit)).status).toBe(200);
  expect(await (await action("archive")).json()).toMatchObject({
    status: "archived",
    archivedAt: expect.any(String),
  });
  for (const name of ["pause", "resume", "archive", "regenerate"])
    expect((await action(name)).status).toBe(409);
  expect((await api("/" + id, "PATCH", { ...edit, version: 2 })).status).toBe(
    409,
  );
  expect((await keyed(path, "original", data)).status).toBe(404);
  expect((await keyed(path, "new", data)).status).toBe(404);
  expect(await entriesFor(id)).toHaveLength(1);
  expect(await (await action("restore")).json()).toMatchObject({
    status: "paused",
    archivedAt: null,
  });
  expect((await keyed(path, "new", data)).status).toBe(403);
  for (let i = 0; i < 2; i++)
    expect(await (await action("resume")).json()).toMatchObject({
      status: "active",
    });
  expect((await keyed(path, "new", data)).status).toBe(201);
  expect(await entriesFor(id)).toHaveLength(2);
  expect((await action("archive")).status).toBe(200);
});
test("concurrent submissions serialize with pause and competing endpoint rotations", async () => {
  now += 60000;
  const { path, id } = await newEndpoint();
  const data = { email: "race@example.com" };
  const first = await keyed(path, "initial", data);
  expect(first.status).toBe(201);
  const receipt = await first.json();
  const burst = (prefix: string) =>
    Promise.all(
      Array.from({ length: 5 }, (_, i) => keyed(path, prefix + i, data)),
    );
  const [paused, attempts] = await Promise.all([
    api("/" + id + "/pause", "POST"),
    burst("pause"),
  ]);
  expect(paused.status).toBe(200);
  for (const r of attempts) expect([201, 403]).toContain(r.status);
  expect((await keyed(path, "late", data)).status).toBe(403);
  expect((await api("/" + id + "/resume", "POST")).status).toBe(200);
  const rotate = () =>
    api("/" + id + "/regenerate", "POST", { expectedPublicId: path.slice(6) });
  expect((await api("/" + id + "/regenerate", "POST")).status).toBe(400);
  const [rotations, posts] = await Promise.all([
    Promise.all([rotate(), rotate(), rotate()]),
    burst("rotate"),
  ]);
  expect(rotations.map((r) => r.status).sort()).toEqual([200, 409, 409]);
  for (const r of posts) expect([201, 404]).toContain(r.status);
  const current = (await rotations.find((r) => r.status === 200)!.json()) as {
    publicId: string;
  };
  const next = "/v1/f/" + current.publicId;
  expect(next).not.toBe(path);
  expect((await rotate()).status).toBe(409);
  expect((await keyed(path, "initial", data)).status).toBe(404);
  expect((await keyed(path, "late", data)).status).toBe(404);
  expect(await (await keyed(next, "initial", data)).json()).toEqual(receipt);
  expect((await keyed(next, "new", data)).status).toBe(201);
  const accepted = [...attempts, ...posts].filter((r) => r.status === 201);
  const rows = await entriesFor(id);
  expect(rows).toHaveLength(2 + accepted.length);
  for (const r of accepted) {
    const { id } = (await r.json()) as { id: string };
    expect(rows.map((row) => row.id)).toContain(id);
  }
  expect((await api("/" + id + "/pause", "POST")).status).toBe(200);
  const rotated = await api("/" + id + "/regenerate", "POST", {
    expectedPublicId: current.publicId,
  });
  expect(rotated.status).toBe(200);
  const last = (await rotated.json()) as { publicId: string };
  expect((await keyed(next, "initial", data)).status).toBe(404);
  expect((await keyed("/v1/f/" + last.publicId, "other", data)).status).toBe(
    403,
  );
});
type InboxPage = {
  items: {
    form: { id: string };
    entry: { id: string; values: { email: string } };
  }[];
  nextCursor: string | null;
  head: string | null;
};
async function pageOf(path: string) {
  const response = await request("/api" + path, { headers });
  expect(response.status).toBe(200);
  return (await response.json()) as InboxPage;
}
async function seedEntries(formId: string, count: number) {
  await pool.query(
    `insert into open_forms.submissions (form_id,version,payload,created_at,read_at)
 select $1,1,jsonb_build_object('email','fixture-'||n||'@example.com','score',n),
 '2025-01-01 00:00:00.123456+00'::timestamptz+(n/40)*interval '1 microsecond',
 case when n%2=0 then now() end from generate_series(1,$2::int) n`,
    [formId, count],
  );
}
test("cursor ties, filters, ownership, and new entries during traversal", async () => {
  now += 60000;
  const { id, path } = await newEndpoint();
  await seedEntries(id, 82);
  const base = "/forms/" + id + "/submissions";
  const first = await pageOf(base);
  expect(first.items).toHaveLength(25);
  const combined = await pageOf("/submissions?q=fixture-");
  const receipt = await keyed(path, "later", {
    email: "fixture-later@example.com",
  });
  expect(receipt.status).toBe(201);
  const saved = (await receipt.json()) as { id: string };
  for (const [route, start] of [
    [base + "?", first],
    ["/submissions?q=fixture-&", combined],
  ] as const) {
    const newer = await pageOf(route + "since=" + start.head);
    expect(newer.items.map((r) => r.entry.id)).toEqual([saved.id]);
    let current = start;
    const seen = current.items.map((r) => r.entry.id);
    while (current.nextCursor) {
      current = await pageOf(route + "cursor=" + current.nextCursor);
      seen.push(...current.items.map((r) => r.entry.id));
      expect(seen.length).toBeLessThanOrEqual(82);
    }
    expect(seen).toHaveLength(82);
    expect(new Set(seen).size).toBe(82);
    expect(seen).not.toContain(saved.id);
  }
  const filtered = await pageOf(base + "?q=fixture-8&unread=true");
  expect(filtered.items.map((x) => x.entry.values.email)).toEqual([
    "fixture-81@example.com",
  ]);
  for (const suffix of [
    "cursor=bad",
    "limit=101",
    "limit=0",
    "q=x&cursor=" + first.nextCursor,
    "cursor=" + combined.nextCursor,
  ]) {
    expect((await api("/" + id + "/submissions?" + suffix)).status).toBe(400);
  }
  const overview = await request("/api/dashboard?zone=Asia%2FKolkata", {
    headers,
  });
  expect(overview.status).toBe(200);
  expect(
    ((await overview.json()) as { recent: unknown[] }).recent,
  ).toHaveLength(5);
  const listed = (await (await api("?limit=1")).json()) as {
    items: { id: string }[];
    nextCursor: string;
  };
  expect(listed.items).toHaveLength(1);
  expect(listed.items[0]).not.toHaveProperty("entries");
  expect(listed.items[0]).not.toHaveProperty("fields");
  const next = (await (
    await api("?limit=1&cursor=" + listed.nextCursor)
  ).json()) as { items: { id: string }[] };
  expect(next.items[0]?.id).not.toBe(listed.items[0]?.id);
  expect(
    (await api("?cursor=" + listed.nextCursor, "GET", undefined, bob)).status,
  ).toBe(400);
  const exported = await api(
    "/" + id + "/submissions/export?format=json&q=fixture-8&unread=true",
  );
  expect(await exported.json()).toEqual(filtered.items.map((r) => r.entry));
  const combinedExport = await request(
    "/api/submissions/export?format=json&q=fixture-",
    { headers: { ...headers, cookie: bob } },
  );
  expect(await combinedExport.json()).toEqual([]);
  expect(
    (await api("/" + id + "/submissions/export?format=csv&limit=1")).status,
  ).toBe(400);
  expect(
    (
      await api("/" + id, "PATCH", {
        version: 1,
        name,
        fields: [email, { name: "notes", type: "text", required: false }],
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await keyed(path, "csv", {
        email: "notes@example.com",
        notes: '=1,"quoted"',
      })
    ).status,
  ).toBe(201);
  const csv = await (
    await api("/" + id + "/submissions/export?format=csv")
  ).text();
  expect(csv.split("\r\n")[0]).toBe('"Submitted at","email","notes","score"');
  expect(csv).toContain(`"'=1,""quoted"""`);
  expect(csv.split("\r\n")).toHaveLength(86);
  expect((await api("/" + id + "/archive", "POST")).status).toBe(200);
  expect((await pageOf("/submissions?q=fixture-")).items).toHaveLength(0);
  expect((await pageOf(base)).items).toHaveLength(25);
  expect((await api("/" + id + "/submissions/export?format=json")).status).toBe(
    200,
  );
});
test.skipIf(process.env.LARGE_INBOX !== "1")(
  "100k rows, deep pages, snapshot export and cancellation",
  async () => {
    expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
    now += 60000;
    const { id, path } = await newEndpoint();
    await seedEntries(id, 100000);
    const route = "/forms/" + id + "/submissions";
    const expected = await pool.query(
      "select id from open_forms.submissions where form_id=$1 order by created_at desc,id desc",
      [id],
    );
    let cursor = "";
    const ids: string[] = [];
    for (let i = 0; i < 1000; i++) {
      const page = await pageOf(route + "?limit=100" + cursor);
      if (i === 0)
        expect(
          (await keyed(path, "incoming", { email: "fresh@example.com" }))
            .status,
        ).toBe(201);
      ids.push(...page.items.map((x) => x.entry.id));
      expect(page.items).toHaveLength(100);
      expect(page.nextCursor === null).toBe(i === 999);
      cursor = "&cursor=" + page.nextCursor;
    }
    expect(ids).toEqual(expected.rows.map((r) => r.id));
    const response = await api("/" + id + "/submissions/export?format=json");
    expect(response.status).toBe(200);
    expect(response.headers.has("content-length")).toBe(false);
    const reader = response.body!.getReader();
    const first = await reader.read();
    expect(first.done).toBe(false);
    expect(
      (await keyed(path, "during", { email: "during@example.com" })).status,
    ).toBe(201);
    const chunks = [Buffer.from(first.value!)];
    for (;;) {
      const batch = await reader.read();
      if (batch.done) break;
      chunks.push(Buffer.from(batch.value));
    }
    const records = JSON.parse(Buffer.concat(chunks).toString()) as {
      id: string;
      values: { email: string };
    }[];
    expect(records).toHaveLength(100001);
    expect(new Set(records.map((r) => r.id)).size).toBe(100001);
    expect(records[0]?.values.email).toBe("fresh@example.com");
    expect(records.some((r) => r.values.email === "during@example.com")).toBe(
      false,
    );
    const csv = await api("/" + id + "/submissions/export?format=csv");
    expect((await csv.text()).split("\r\n")).toHaveLength(100004);
    const interrupted = await api("/" + id + "/submissions/export?format=json");
    await interrupted.body!.cancel();
    await expect
      .poll(() => pool.totalCount - pool.idleCount, { timeout: 4000 })
      .toBe(0);
  },
  120000,
);
test("verification gates existing sessions, enforces cooldowns and rejects invalid links", async () => {
  const email = accounts[0]!.email;
  const invalid = await request("/api/auth/verify-email?token=invalid", {
    headers,
  });
  expect(invalid.status).toBe(401);
  await pool.query(
    "update open_forms.users set email_verified=false where email=$1",
    [email],
  );
  try {
    expect((await api("")).status).toBe(403);
    expect(
      (await api("/" + id + "/submissions/export?format=json")).status,
    ).toBe(403);
  } finally {
    await pool.query(
      "update open_forms.users set email_verified=true where email=$1",
      [email],
    );
  }
});
test("logout revokes both sessions and each user can sign in again", async () => {
  for (const [i, cookie] of [headers.cookie, bob].entries()) {
    expect((await auth("sign-out", {}, cookie)).ok).toBe(true);
    expect((await api("", "GET", undefined, cookie)).status).toBe(401);
    const { email, password } = accounts[i]!;
    if (!i)
      expect(
        (await auth("sign-in/email", { email, password: crypto.randomUUID() }))
          .status,
      ).toBe(401);
    const fresh = await cookieFor(
      await auth("sign-in/email", { email, password }),
    );
    const result = await request("/api/auth/get-session", {
      headers: { ...headers, cookie: fresh },
    });
    expect(
      ((await result.json()) as { user: { email: string } }).user.email,
    ).toBe(email);
    expect((await api("", "GET", undefined, fresh)).status).toBe(200);
  }
});

test("password reset hides account existence, consumes one token and revokes sessions", async () => {
  const email = accounts[0]!.email;
  const unknown = await auth("request-password-reset", {
    email: crypto.randomUUID() + "@example.com",
  });
  const known = await auth("request-password-reset", { email });
  expect(known.status).toBe(200);
  expect(unknown.status).toBe(known.status);
  expect(await known.json()).toEqual(await unknown.json());
  expect((await auth("request-password-reset", { email })).status).toBe(429);
  const token = await tokenFor(email, false);
  const reset = (token: string, newPassword: string) =>
    auth("reset-password", { token, newPassword });
  const password = crypto.randomUUID();
  expect((await reset("invalid", password)).status).toBe(400);
  expect((await reset(token, "short")).status).toBe(400);
  const results = await Promise.all([
    reset(token, password),
    reset(token, password),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
  expect((await reset(token, password)).status).toBe(400);
  expect(
    (
      await pool.query(
        "select count(*)::int n from open_forms.sessions s join open_forms.users u on u.id=s.user_id where u.email=$1",
        [email],
      )
    ).rows[0].n,
  ).toBe(0);
  const notice = await messageFor(email, "Your password was changed");
  expect(notice.includes(token)).toBe(false);
});
test("expired password links fail without signing anyone out", async () => {
  const email = accounts[1]!.email;
  const response = await auth("request-password-reset", { email });
  expect(response.status).toBe(200);
  const token = await tokenFor(email, false);
  const update = await pool.query(
    "update open_forms.verifications set expires_at=now()-interval '1 minute' where value=(select id from open_forms.users where email=$1) and expires_at between now()+interval '13 minutes' and now()+interval '16 minutes'",
    [email],
  );
  expect(update.rowCount).toBe(1);
  expect(
    (await auth("reset-password", { token, newPassword: crypto.randomUUID() }))
      .status,
  ).toBe(400);
  expect(
    (
      await pool.query(
        "select count(*)::int n from open_forms.sessions s join open_forms.users u on u.id=s.user_id where u.email=$1",
        [email],
      )
    ).rows[0].n,
  ).toBeGreaterThan(0);
});
test("self-hosted email only and HTTPS proxy Google settings", async () => {
  const site = "https://forms.example.org";
  const bindings = {
    incoming: { socket: { remoteAddress: "127.0.0.1" } },
  } as Parameters<ReturnType<typeof createApp>["request"]>[2];
  for (const google of [
    null,
    googleOptions({
      GOOGLE_CLIENT_ID: "demo",
      GOOGLE_CLIENT_SECRET: "demo-secret",
    }),
  ]) {
    const app = createApp(db, site, 3000, site, undefined, mail, google);
    const headers = {
      origin: site,
      host: "forms.example.org",
      "x-real-ip": "192.0.2.5",
      "content-type": "application/json",
    };
    const config = await app.request(
      site + "/api/auth/config",
      { headers },
      bindings,
    );
    expect(await config.json()).toMatchObject({
      googleEnabled: !!google,
      appOrigin: site,
    });
    const result = await app.request(
      site + "/api/auth/sign-in/social",
      { method: "POST", headers, body: JSON.stringify({ provider: "google" }) },
      bindings,
    );
    expect(result.status).toBe(google ? 200 : 404);
    if (google) {
      const url = new URL((await result.json()).url);
      expect(url.searchParams.get("redirect_uri")).toBe(
        site + "/api/auth/callback/google",
      );
      expect(result.headers.get("set-cookie")).toContain("Secure");
    } else {
      expect(
        (
          await app.request(
            site + "/api/auth/callback/google",
            { headers },
            bindings,
          )
        ).status,
      ).toBe(404);
    }
  }
});
test("password deletion is bound to a live session and serializes with ingestion", async () => {
  now += 60000;
  const person = {
    name: "Delete Test",
    email: crypto.randomUUID() + "@example.com",
    password: crypto.randomUUID(),
  };
  const cookie = await register(person);
  try {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 120000);
    const second = await cookieFor(await auth("sign-in/email", person)).finally(
      () => vi.useRealTimers(),
    );
    const verify = (password: string) =>
      manage(cookie, "/reauthenticate", "POST", { password });
    expect((await verify("wrong")).status).toBe(403);
    expect((await erase(cookie)).status).toBe(403);
    const make = async () =>
      (await api("", "POST", { name, fields: [email] }, cookie)).json();
    const f = await make(),
      archived = await make();
    const path = "/v1/f/" + f.publicId;
    const data = { email: "sample@example.com" };
    await keyed("/v1/f/" + archived.publicId, "previous", data);
    await api("/" + archived.id + "/archive", "POST", {}, cookie);
    expect(
      await (await manage(cookie, "/deletion-summary")).json(),
    ).toMatchObject({
      forms: 2,
      submissions: 1,
      password: true,
      google: false,
    });
    expect(await (await manage(cookie, "/export")).json()).toMatchObject([
      { formId: archived.id },
    ]);
    const proof = grantCookie(await verify(person.password));
    expect((await erase(second + "; " + proof)).status).toBe(403);
    expect(
      (
        await manage(cookie + "; " + proof, "", "DELETE", {
          confirmation: "delete",
        })
      ).status,
    ).toBe(400);
    const uid = (
      await pool.query("select id from open_forms.users where email=$1", [
        person.email,
      ])
    ).rows[0].id;
    await pool.query(
      "update open_forms.deletion_checks set expires_at=now() where session_id in(select id from open_forms.sessions where user_id=$1)",
      [uid],
    );
    expect((await erase(cookie + "; " + proof)).status).toBe(403);
    const cancelled = grantCookie(await verify(person.password));
    expect((await manage(cookie, "/reauthenticate", "DELETE")).status).toBe(
      204,
    );
    expect((await erase(cookie + "; " + cancelled)).status).toBe(403);
    const receipt = grantCookie(await verify(person.password));
    const valid = cookie + "; " + receipt;
    const sid = (
      await pool.query(
        "select session_id from open_forms.deletion_checks d join open_forms.sessions s on d.session_id=s.id where s.user_id=$1",
        [uid],
      )
    ).rows[0].session_id;
    await expect(
      db.transaction(async (tx) => {
        expect(await removeAccount(tx, uid, sid, receipt.split("=")[1]!)).toBe(
          true,
        );
        throw Error("rollback test");
      }),
    ).rejects.toThrow("rollback test");
    expect(
      await (await manage(valid, "/deletion-summary")).json(),
    ).toMatchObject({
      forms: 2,
      submissions: 1,
      verifiedUntil: expect.any(String),
    });

    const lock = await pool.connect();
    try {
      await lock.query("begin");
      await lock.query(
        "select id from open_forms.forms where id=$1 for update",
        [f.id],
      );
      const write = keyed(path, "concurrent", data);
      const blocked = async () =>
        Number(
          (
            await pool.query(
              "select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like '%forms%'",
            )
          ).rows[0].count,
        );
      await vi.waitFor(
        async () => expect(await blocked()).toBeGreaterThanOrEqual(1),
        { timeout: 3000 },
      );
      const deletion = erase(valid);
      await vi.waitFor(
        async () => expect(await blocked()).toBeGreaterThanOrEqual(2),
        { timeout: 3000 },
      );
      await lock.query("commit");
      expect((await write).status).toBe(201);
      const deleted = await deletion;
      expect(deleted.status).toBe(204);
      expect(
        deleted.headers
          .getSetCookie()
          .some((v) => v.includes("session_token=") && /max-age=0/i.test(v)),
      ).toBe(true);
    } finally {
      await lock.query("rollback");
      lock.release();
    }
    expect((await keyed(path, "concurrent", data)).status).toBe(404);
    expect((await erase(valid)).status).toBe(401);
    expect((await api("", "GET", undefined, second)).status).toBe(401);
    expect(
      (await pool.query("select 1 from open_forms.forms where id=$1", [id]))
        .rowCount,
    ).toBe(1);
    for (const table of ["sessions", "accounts", "forms", "verifications"]) {
      const key =
        table === "forms"
          ? "owner_id"
          : table === "verifications"
            ? "value"
            : "user_id";
      expect(
        (
          await pool.query(
            "select 1 from open_forms." + table + " where " + key + "=$1",
            [uid],
          )
        ).rowCount,
      ).toBe(0);
    }
    expect(
      (
        await pool.query(
          "select 1 from open_forms.submissions where form_id in ($1,$2)",
          [f.id, archived.id],
        )
      ).rowCount,
    ).toBe(0);
  } finally {
    await pool.query("delete from open_forms.users where email=$1", [
      person.email,
    ]);
  }
});

test("distributed rolling limits reject atomically, expire individually and keep blocked attempts free", async () => {
  let time = Date.now();
  const left = counters(db, () => time),
    right = counters(db, () => time);
  const id = crypto.randomUUID();
  const a = { [id]: 2 };
  expect(await left(a)).toBe(0);
  time += 59000;
  expect(await right(a)).toBe(0);
  const b = { ["other" + id]: 1 };
  expect(await left({ ...a, ...b })).toBe(1);
  expect(await right(b)).toBe(0);
  time += 1000;
  expect(await right(a)).toBe(0);
  expect(await left(a)).toBe(59);
  const budget = { ["mail" + id]: 5 };
  const concurrent = await Promise.all(
    Array.from({ length: 20 }, (_, i) => (i % 2 ? right : left)(budget, 86400)),
  );
  expect(concurrent.filter((n) => n === 0)).toHaveLength(5);
  expect(await counters(db, () => time)(budget, 86400, true)).toBe(86400);
  time += 86400000;
  expect(await left(budget, 86400)).toBe(0);
});

test("hosted quotas serialize form creation and monthly usage across instances", async () => {
  now += 120000;
  const person = {
    name: "Quota Test",
    email: crypto.randomUUID() + "@example.com",
    password: crypto.randomUUID(),
  };
  accounts.push(person);
  const cookie = await register(person);
  const site = "https://forms.example.org";
  const caps = quotas({ DEPLOYMENT_MODE: "render" });
  const make = () =>
    createApp(db, site, 3000, site, undefined, mail, null, caps);
  const instances = [make(), make()];
  let seq = 0;
  function call(
    path: string,
    data?: unknown,
    key?: string,
    method = data ? "POST" : "GET",
  ) {
    const n = seq++;
    return instances[n % 2]!.request(site + path, {
      method,
      headers: {
        host: "forms.example.org",
        origin: site,
        "x-real-ip": "192.0.2." + ((n % 180) + 1),
        "content-type": "application/json",
        cookie: cookie.replaceAll("open-forms.", "__Secure-open-forms."),
        ...(key ? { "idempotency-key": key } : {}),
      },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
  }
  const create = () => call("/api/forms", { name, fields: [email] });
  const attempts = await Promise.all(Array.from({ length: 8 }, create));
  expect(attempts.filter((r) => r.status === 409)).toHaveLength(7);
  const form = await attempts.find((r) => r.status === 201)!.json();
  const path = "/v1/f/" + form.publicId;
  const entry = { email: "a@example.org" };
  expect((await call(path, {})).status).toBe(422);
  const initial = await Promise.all(
    Array.from({ length: 49 }, (_, i) => call(path, entry, "first-" + i)),
  );
  expect(initial.every((r) => r.status === 201)).toBe(true);
  const race = await Promise.all(
    Array.from({ length: 10 }, (_, i) => call(path, entry, "race-" + i)),
  );
  const winner = race.findIndex((r) => r.status === 201);
  expect(winner).toBeGreaterThanOrEqual(0);
  expect(race.filter((r) => r.status === 429)).toHaveLength(9);
  const replay = await call(path, entry, "race-" + winner);
  expect(replay.headers.get("Idempotency-Replayed")).toBe("true");
  expect(await replay.json()).toEqual(await race[winner]!.json());
  expect(
    (await call(path, { email: "b@example.org" }, "race-" + winner)).status,
  ).toBe(409);
  const blocked = await call(path, entry);
  expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
  expect(await blocked.json()).toMatchObject({ code: "SUBMISSION_LIMIT" });
  expect(await (await call("/api/dashboard")).json()).toMatchObject({
    totalForms: 1,
    monthlySubmissions: 50,
    submissionLimit: 50,
    submissions: 50,
  });
  const route = "/api/forms/" + form.id;
  await call(route + "/archive", {});
  expect((await create()).status).toBe(409);
  const archived = await (await call(route)).json();
  expect(
    (
      await call(
        route,
        { name, archivedAt: archived.archivedAt },
        undefined,
        "DELETE",
      )
    ).status,
  ).toBe(204);
  const next = await (await create()).json();
  const updated = "/v1/f/" + next.publicId;
  expect((await call(updated, entry)).status).toBe(429);
  await pool.query(
    "update open_forms.users set usage_month='2000-01' where email=$1",
    [person.email],
  );
  expect((await call(updated, entry)).status).toBe(201);
  expect((await (await call("/api/dashboard")).json()).monthlySubmissions).toBe(
    1,
  );
});

test("mail attempts and recovery cooldowns persist across app restarts", async () => {
  const site = "https://forms.example.org";
  const sent: string[] = [];
  const restart = () =>
    createApp(
      db,
      site,
      3000,
      site,
      undefined,
      {
        required: true,
        send: async (m) => {
          sent.push(m.to);
        },
      },
      null,
      { forms: 0, submissions: 0, mail: 2 },
      counters(db, () => Date.now() + now + 120000),
    );
  const reset = (address: string) =>
    restart().request(site + "/api/auth/request-password-reset", {
      method: "POST",
      headers: {
        host: "forms.example.org",
        origin: site,
        "x-real-ip": "203.0.113.50",
        "content-type": "application/json",
      },
      body: JSON.stringify({ email: address }),
    });
  const a = accounts[0]!.email,
    b = accounts[1]!.email;
  expect((await reset(a)).status).toBe(200);
  await vi.waitFor(() => expect(sent).toEqual([a]));
  expect((await (await reset(a.toUpperCase())).json()).code).toBe(
    "EMAIL_COOLDOWN",
  );
  expect((await reset(b)).status).toBe(200);
  await vi.waitFor(() => expect(sent).toEqual([a, b]));
  const capped = await reset(crypto.randomUUID() + "@example.com");
  expect(capped.status).toBe(429);
  expect((await capped.json()).code).toBe("EMAIL_LIMIT");
  expect(sent).toHaveLength(2);
});

test.each(["brevo", "resend"])(
  "%s verification, password recovery and change notice over HTTPS",
  async (provider) => {
    const site = "https://forms.example.org";
    const person = {
      email: crypto.randomUUID() + "@example.com",
      name: "Mail test",
      password: crypto.randomUUID(),
    };
    accounts.push(person);
    const hosted = provider === "brevo";
    const outbox: { subject: string; text: string; html: string }[] = [];
    const adapter = createMail(
      {
        APP_URL: site,
        NODE_ENV: "production",
        DEPLOYMENT_MODE: hosted ? "render" : "self-hosted",
        EMAIL_PROVIDER: provider,
        EMAIL_FROM: "open-forms <mail@example.org>",
        BREVO_API_KEY: "fake",
        RESEND_API_KEY: "fake",
      },
      async (_, init) => {
        const body = JSON.parse(String(init?.body));
        if ((hosted ? body.to[0].email : body.to[0]) !== person.email)
          throw Error("Incorrect recipient");
        outbox.push({
          subject: body.subject,
          text: body.textContent ?? body.text,
          html: body.htmlContent ?? body.html,
        });
        return Response.json(hosted ? { messageId: "test" } : { id: "test" });
      },
    );
    const service = createApp(
      db,
      site,
      3000,
      site,
      undefined,
      adapter,
      null,
      { forms: 1, submissions: 50, mail: 250 },
      counters(db, () => Date.now() + now + 86400000),
    );
    const call = (route: string, data?: unknown) =>
      service.request(site + "/api/auth/" + route, {
        headers: {
          origin: site,
          host: "forms.example.org",
          "content-type": "application/json",
          "x-real-ip": hosted ? "192.0.2.55" : "192.0.2.56",
        },
        ...(data ? { method: "POST", body: JSON.stringify(data) } : {}),
      });
    async function action(index: number, path: string) {
      await vi.waitFor(() => expect(outbox.length).toBe(index + 1));
      const m = outbox[index]!;
      const link = m.text
        .split(/\s+/)
        .find((v) => v.startsWith(site + "/" + path + "#token="));
      expect(link).toBeTruthy();
      expect(m.html).toContain('href="' + link + '"');
      return new URLSearchParams(new URL(link!).hash.slice(1)).get("token")!;
    }
    expect((await call("sign-up/email", person)).status).toBe(200);
    const token = await action(0, "verify-email");
    expect(
      (await call("verify-email?token=" + encodeURIComponent(token))).status,
    ).toBe(200);
    expect(
      (await call("request-password-reset", { email: person.email })).status,
    ).toBe(200);
    const reset = await action(1, "reset-password"),
      password = crypto.randomUUID();
    expect(
      (await call("reset-password", { token: reset, newPassword: password }))
        .status,
    ).toBe(200);
    await vi.waitFor(() =>
      expect(outbox[2]?.subject).toBe("Your password was changed"),
    );
    expect(outbox[2]?.text).not.toContain(reset);
    expect(
      (await call("sign-in/email", { email: person.email, password })).status,
    ).toBe(200);
  },
);
