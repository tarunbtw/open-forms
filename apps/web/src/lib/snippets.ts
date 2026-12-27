import type { FormFieldDefinition } from "@open-forms/shared";
import { API_BASE_URL } from "./config";

function buildExampleValue(field: FormFieldDefinition): unknown {
  switch (field.type) {
    case "email":
      return "alex@acme.dev";
    case "url":
      return "https://acme.dev";
    case "phone":
      return "+1 555 234 5678";
    case "number":
      return field.constraints?.min ?? 10;
    case "boolean":
      return true;
    case "select":
      return field.constraints?.options?.[0] ?? "option";
    case "multiselect":
      return field.constraints?.options?.slice(0, 1) ?? ["option"];
    case "date":
      return "2027-01-15";
    case "json":
      return { source: "website" };
    case "textarea":
      return "Interested in upgrading our team.";
    default:
      return "Alex Mercer";
  }
}

export function buildEnvSnippet(publicId: string, publishableKey: string): string {
  return `VITE_FORMSY_ENDPOINT=${API_BASE_URL}/v1/f/${publicId}
VITE_FORMSY_PUBLISHABLE_KEY=${publishableKey}

FORMSY_ENDPOINT=${API_BASE_URL}/v1/f/${publicId}
FORMSY_SECRET_KEY=fms_sk_live_your_secret_key`;
}

export function buildHtmlSnippet(
  publicId: string,
  fields: readonly FormFieldDefinition[],
  honeypotField: string
): string {
  const inputs = fields
    .map((f) => {
      if (f.type === "textarea") {
        return `  <textarea name="${f.key}" placeholder="${f.label}"${f.required ? " required" : ""}></textarea>`;
      }
      if (f.type === "file") {
        return `  <input type="file" name="${f.key}"${f.required ? " required" : ""} />`;
      }
      const htmlType =
        f.type === "email"
          ? "email"
          : f.type === "number"
            ? "number"
            : f.type === "url"
              ? "url"
              : f.type === "date"
                ? "date"
                : f.type === "boolean"
                  ? "checkbox"
                  : "text";
      return `  <input type="${htmlType}" name="${f.key}" placeholder="${f.label}"${f.required ? " required" : ""} />`;
    })
    .join("\n");

  const hasFile = fields.some((f) => f.type === "file");
  const enc = hasFile ? ' enctype="multipart/form-data"' : "";

  return `<form action="${API_BASE_URL}/v1/f/${publicId}" method="POST"${enc}>
${inputs || '  <input type="email" name="email" placeholder="you@company.com" required />'}
  <input type="text" name="${honeypotField}" style="display:none" tabindex="-1" autocomplete="off" />
  <button type="submit">Send</button>
</form>`;
}

export function buildReactFetchSnippet(
  publicId: string,
  publishableKey: string,
  fields: readonly FormFieldDefinition[]
): string {
  const sampleObj: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.type === "file") continue;
    sampleObj[field.key] = buildExampleValue(field);
  }
  const rawJson =
    Object.keys(sampleObj).length > 0
      ? JSON.stringify(sampleObj, null, 2)
      : JSON.stringify({ email: "alex@acme.dev", message: "Hello!" }, null, 2);
  const payloadStr = rawJson
    .split("\n")
    .map((line, idx) => (idx === 0 ? line : `  ${line}`))
    .join("\n");

  return `const response = await fetch("${API_BASE_URL}/v1/f/${publicId}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Formsy-Publishable-Key": import.meta.env.VITE_FORMSY_PUBLISHABLE_KEY ?? "${publishableKey}",
  },
  body: JSON.stringify(${payloadStr}),
});

if (!response.ok) {
  const { error } = await response.json();
  console.error(error.code, error.fieldErrors);
}`;
}

export function buildServerProxySnippet(
  publicId: string,
  fields: readonly FormFieldDefinition[]
): string {
  const sampleObj: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.type === "file") continue;
    sampleObj[field.key] = buildExampleValue(field);
  }
  const payloadStr =
    Object.keys(sampleObj).length > 0
      ? JSON.stringify(sampleObj, null, 2)
      : JSON.stringify({ email: "alex@acme.dev" }, null, 2);

  return `export async function POST(request: Request) {
  const body = await request.json();

  const upstream = await fetch(process.env.FORMSY_ENDPOINT ?? "${API_BASE_URL}/v1/f/${publicId}", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": \`Bearer \${process.env.FORMSY_SECRET_KEY}\`,
      "X-Formsy-Visitor-Ip": request.headers.get("x-forwarded-for") ?? "",
    },
    body: JSON.stringify(body),
  });

  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}

const examplePayload = ${payloadStr};`;
}

export const WEBHOOK_VERIFY_SNIPPET = `import crypto from "node:crypto";

export function verifyFormsyWebhook(rawBody: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest("hex");
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1 ?? ""));
}`;
