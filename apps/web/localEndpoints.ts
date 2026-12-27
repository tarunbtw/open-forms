import type { Connect, Plugin } from "vite";
import { createHash } from "node:crypto";
import { z } from "zod";
import { shape, validate, type Field } from "./src/lib/localSchema";
import type { Entry } from "./src/lib/preview";

const registration = z.object({
  scope: z.string().uuid(),
  forms: z
    .array(
      z.object({
        id: z.string().max(64),
        fields: shape,
        version: z.number().int().nonnegative(),
      }),
    )
    .max(100),
});
function middleware(): Connect.NextHandleFunction {
  const endpoints = new Map<
    string,
    { fields: Field[]; version: number; entries: Entry[] }
  >();
  return async (req, res, next) => {
    const path = req.url?.split("?")[0];
    if (!path || !(path === "/__demo/forms" || path.startsWith("/v1/f/")))
      return next();
    function reply(status: number, data: unknown) {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    }
    if (
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress ?? "",
      )
    )
      return reply(403, { error: "Local requests only" });
    const origin = req.headers.origin;
    if (
      path.startsWith("/v1/f/") &&
      origin &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
    ) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "POST");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }
    }
    if (req.method !== "POST") return reply(405, { error: "Use POST" });
    const json =
      req.headers["content-type"]?.split(";")[0] === "application/json";
    if (
      !json &&
      req.headers["content-type"]?.split(";")[0] !==
        "application/x-www-form-urlencoded"
    )
      return reply(415, { error: "Use JSON or URL-encoded fields" });
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        if (raw.length > 65536) return reply(413, { error: "Body too large" });
      }
      const data = json
        ? JSON.parse(raw)
        : Object.fromEntries(new URLSearchParams(raw));
      if (path === "/__demo/forms") {
        if (!json || req.headers["x-open-forms"] !== "local")
          return reply(400, { error: "Invalid registration" });
        const { scope, forms } = registration.parse(data);
        const result = forms.map(({ id, fields, version }) => {
          const key = createHash("sha256")
            .update(scope + "/" + id)
            .digest("hex")
            .slice(0, 24);
          const existing = endpoints.get(key);
          const entries = existing?.entries ?? [];
          if (!existing || existing.version < version)
            endpoints.set(key, { fields, version, entries });
          return { id, path: "/v1/f/" + key, entries };
        });
        return reply(200, result);
      }
      const endpoint = endpoints.get(path.slice("/v1/f/".length));
      if (!endpoint)
        return reply(404, {
          error: "Open your local dashboard to register this form.",
        });
      const { body, status } = validate(endpoint.fields, data);
      if (body.entry) {
        endpoint.entries.unshift(body.entry);
        endpoint.entries.length = Math.min(endpoint.entries.length, 100);
        return reply(status, { id: body.entry.id, received: true });
      }
      return reply(status, body);
    } catch {
      return reply(400, { error: "Invalid request body" });
    }
  };
}
export const localEndpoints: Plugin = {
  name: "open-forms-local",
  configureServer(server) {
    server.middlewares.use(middleware());
  },
  configurePreviewServer(server) {
    server.middlewares.use(middleware());
  },
};
