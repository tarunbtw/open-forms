type Context = {
  request: Request;
  env: { API_ORIGIN: string; PROXY_SECRET: string; APP_URL: string };
};

export async function proxy({ request, env }: Context) {
  const url = new URL(request.url);
  if (url.origin !== env.APP_URL || !/^\/(api|v1)\//.test(url.pathname))
    return new Response(null, { status: 403 });
  const ip = request.headers.get("cf-connecting-ip");
  if (
    !ip ||
    !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(env.API_ORIGIN) ||
    !/^[a-f0-9]{64}$/.test(env.PROXY_SECRET)
  )
    return new Response(null, { status: 503 });
  const headers = new Headers();
  for (const key of [
    "accept",
    "content-type",
    "origin",
    "cookie",
    "x-workspace-user",
    "user-agent",
    "idempotency-key",
    "access-control-request-method",
    "access-control-request-headers",
    "sec-fetch-site",
    "sec-fetch-mode",
    "sec-fetch-dest",
    "sec-fetch-user",
  ]) {
    const value = request.headers.get(key);
    if (value !== null) headers.set(key, value);
  }
  headers.set("x-open-forms-client", ip);
  headers.set("x-open-forms-proxy", env.PROXY_SECRET);
  try {
    return await fetch(env.API_ORIGIN + url.pathname + url.search, {
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual",
      duplex: "half",
    } as RequestInit);
  } catch {
    return new Response(null, { status: 502 });
  }
}
