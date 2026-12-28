import { afterEach, expect, test, vi } from "vitest";
import { deployment, gateway } from "../src/deployment";
import { proxy } from "../../../deploy/pages";

const site = "https://forms.pages.dev";
const env = {
  APP_URL: site,
  BETTER_AUTH_URL: site,
  DEPLOYMENT_MODE: "render",
  NODE_ENV: "production",
  DATABASE_URL: "postgres://localhost/forms",
  BREVO_API_KEY: "test",
  SMTP_HOST: "smtp.example.org",
  EMAIL_FROM: "forms@example.org",
  BETTER_AUTH_SECRET: "a".repeat(64),
  PROXY_SECRET: "b".repeat(64),
  API_ORIGIN: "https://forms.onrender.com",
};

afterEach(() => vi.unstubAllGlobals());

test("only explicit production Render can bind publicly", () => {
  expect(deployment({}).hostname).toBe("127.0.0.1");
  expect(
    deployment({ ...env, DEPLOYMENT_MODE: "self-hosted", PROXY_SECRET: "" })
      .hostname,
  ).toBe("127.0.0.1");
  expect(deployment({ ...env, PORT: "3017" })).toMatchObject({
    hostname: "0.0.0.0",
    port: 3017,
  });
  expect(() => deployment({ HOST: "0.0.0.0" })).toThrow();
  for (const invalid of [
    { PORT: "65536" },
    { DEPLOYMENT_MODE: "typo" },
    { NODE_ENV: "development" },
    { PROXY_SECRET: "" },
    { PROXY_SECRET: env.BETTER_AUTH_SECRET },
    { APP_URL: "https://different.example.org" },
    { DATABASE_URL: "" },
    { BREVO_API_KEY: "" },
    { BETTER_AUTH_SECRET: "weak" },
  ])
    expect(() => deployment({ ...env, ...invalid })).toThrow();
});

test("only liveness is public and it never touches Postgres", async () => {
  const ready = vi
    .fn()
    .mockResolvedValueOnce(true)
    .mockRejectedValueOnce(Error("private details"));
  const route = gateway(deployment(env), ready);
  const check = (path: string, key = "") =>
    route(
      new Request(env.API_ORIGIN + path, {
        headers: { "x-open-forms-proxy": key },
      }),
    );
  expect(await check("/health")).toHaveProperty("status", 200);
  for (const path of ["/api/auth/config", "/v1/f/id", "/ready"]) {
    expect(await check(path)).toHaveProperty("status", 403);
    expect(await check(path, "c".repeat(64))).toHaveProperty("status", 403);
  }
  expect(ready).not.toHaveBeenCalled();
  expect(await check("/ready", env.PROXY_SECRET)).toHaveProperty("status", 200);
  const failed = await check("/ready", env.PROXY_SECRET);
  expect(failed).toHaveProperty("status", 503);
  expect(await failed.text()).toBe("");
  expect(await check("/api/auth/config", env.PROXY_SECRET)).toHaveProperty(
    "status",
    400,
  );
});

test("Pages forwards streams, reconstructs public URLs and replaces spoofed headers", async () => {
  const route = gateway(deployment(env), async () => {});
  const response = new Response(null, {
    status: 302,
    headers: {
      location: "https://accounts.google.com",
      "set-cookie": "state=1",
    },
  });
  const upstream = vi.fn(async (url: string, init: RequestInit) => {
    expect(init.redirect).toBe("manual");
    expect(url).toBe(env.API_ORIGIN + "/api/test?foo=1");
    const req = await route(new Request(url, init));
    if (req instanceof Response) throw Error("unexpected rejection");
    expect(req.url).toBe(site + "/api/test?foo=1");
    expect(req.headers.get("host")).toBe("forms.pages.dev");
    expect(req.headers.get("x-real-ip")).toBe("2001:db8::1");
    expect(req.headers.get("x-forwarded-for")).toBeNull();
    expect(req.headers.get("x-open-forms-proxy")).toBeNull();
    expect(req.headers.get("cookie")).toBe("session=test");
    expect(req.headers.get("idempotency-key")).toBe("123");
    expect(await req.text()).toBe("payload");
    return response;
  });
  vi.stubGlobal("fetch", upstream);
  const request = new Request(site + "/api/test?foo=1", {
    method: "POST",
    body: "payload",
    headers: {
      "cf-connecting-ip": "2001:db8::1",
      "x-real-ip": "fake",
      "x-forwarded-for": "fake",
      "x-open-forms-client": "fake",
      "x-open-forms-proxy": "fake",
      cookie: "session=test",
      "idempotency-key": "123",
    },
  });
  expect(
    (
      await proxy({
        request,
        env: { ...env, API_ORIGIN: "https://evil.example" },
      })
    ).status,
  ).toBe(503);
  expect(
    (
      await proxy({
        request,
        env: { ...env, APP_URL: "https://other.example" },
      })
    ).status,
  ).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
  expect(await proxy({ request, env })).toBe(response);
});
