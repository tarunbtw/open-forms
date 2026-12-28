import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { checkOrigins } from "./google";

export function deployment(env: NodeJS.ProcessEnv) {
  const render = env.DEPLOYMENT_MODE === "render";
  if (
    env.DEPLOYMENT_MODE !== undefined &&
    !render &&
    env.DEPLOYMENT_MODE !== "self-hosted"
  )
    throw Error("Invalid DEPLOYMENT_MODE");
  const production = env.NODE_ENV === "production";
  if (
    env.NODE_ENV &&
    !["production", "development", "test"].includes(env.NODE_ENV)
  )
    throw Error("Invalid NODE_ENV");
  if ((render || env.RENDER === "true") && !(render && production))
    throw Error(
      "Render requires DEPLOYMENT_MODE=render and NODE_ENV=production",
    );
  const hostname = render ? "0.0.0.0" : "127.0.0.1";
  if (env.HOST !== undefined && env.HOST !== hostname)
    throw Error("Invalid HOST for deployment mode");
  const port = Number(env.PORT ?? (render ? 10000 : 3000));
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("Invalid PORT");
  const origin = env.APP_URL ?? "http://127.0.0.1:5173";
  const baseURL = env.BETTER_AUTH_URL ?? "http://127.0.0.1:" + port;
  checkOrigins(origin, baseURL, production);
  const secret = env.PROXY_SECRET ?? "";
  if (
    render &&
    (!/^[a-f0-9]{64}$/.test(secret) || secret === env.BETTER_AUTH_SECRET)
  )
    throw Error("Generate a separate PROXY_SECRET with openssl rand -hex 32");
  if (production || baseURL.startsWith("https://")) {
    if (
      !env.DATABASE_URL ||
      !URL.canParse(env.DATABASE_URL) ||
      !/^postgres(ql)?:$/.test(new URL(env.DATABASE_URL).protocol) ||
      !new URL(env.DATABASE_URL).hostname
    )
      throw Error("Set a PostgreSQL DATABASE_URL");
    if ((env.BETTER_AUTH_SECRET?.trim().length ?? 0) < 32)
      throw Error("Set a random BETTER_AUTH_SECRET");
    if (
      !env.SMTP_HOST?.trim() ||
      !env.EMAIL_FROM?.includes("@") ||
      /\.test>?$/i.test(env.EMAIL_FROM.trim())
    )
      throw Error("Configure SMTP_HOST and EMAIL_FROM for production mail");
  }
  return {
    hostname,
    port,
    origin,
    baseURL,
    proxySecret: render ? secret : null,
  };
}

export function gateway(
  config: ReturnType<typeof deployment>,
  ready: () => Promise<unknown>,
) {
  const { proxySecret, baseURL } = config;
  const status = (code: number) =>
    new Response(null, {
      status: code,
      headers: { "Cache-Control": "no-store" },
    });
  return async (request: Request): Promise<Request | Response> => {
    const url = new URL(request.url);
    const probe = request.method === "GET" || request.method === "HEAD";
    if (probe && url.pathname === "/health") return status(200);
    if (proxySecret) {
      const key = request.headers.get("x-open-forms-proxy") ?? "";
      if (
        !/^[a-f0-9]{64}$/.test(key) ||
        !timingSafeEqual(Buffer.from(key), Buffer.from(proxySecret))
      )
        return status(403);
    }
    if (probe && url.pathname === "/ready") {
      try {
        await ready();
        return status(200);
      } catch {
        return status(503);
      }
    }
    if (!proxySecret) return request;
    const ip = request.headers.get("x-open-forms-client") ?? "";
    if (!isIP(ip)) return status(400);
    const headers = new Headers(request.headers);
    for (const name of [...headers.keys()]) {
      if (/^(x-forwarded-|forwarded$|x-open-forms-|cf-)/i.test(name))
        headers.delete(name);
    }
    headers.set("host", new URL(baseURL).host);
    headers.set("x-real-ip", ip);
    return new Request(baseURL + url.pathname + url.search, {
      method: request.method,
      headers,
      body: request.body,
      duplex: "half",
      signal: request.signal,
    } as RequestInit);
  };
}
