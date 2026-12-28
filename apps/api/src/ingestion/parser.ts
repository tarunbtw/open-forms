import { sanitizePayloadObject } from "./sanitize";

type Result =
  | { ok: true; fields: Record<string, unknown> }
  | { ok: false; status: 400 | 415; message: string };

export async function parseSubmissionRequest(req: Request): Promise<Result> {
  const json =
    req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ===
    "application/json";
  let payload: unknown;
  try {
    if (json) {
      payload = await req.json();
    } else {
      const fields: Record<string, unknown> = Object.create(null);
      for (const [key, value] of await req.formData()) {
        if (typeof value !== "string") {
          if (!value.size && !value.name) continue;
          return {
            ok: false,
            status: 415,
            message: "File uploads are not supported",
          };
        }
        const previous = fields[key];
        if (previous === undefined) fields[key] = value;
        else if (Array.isArray(previous)) previous.push(value);
        else fields[key] = [previous, value];
      }
      payload = fields;
    }
  } catch {
    return {
      ok: false,
      status: 400,
      message: json ? "Request body is not valid JSON" : "Malformed form data",
    };
  }
  const result = sanitizePayloadObject(payload);
  return result.ok
    ? { ok: true, fields: result.value }
    : { ok: false, status: 400, message: result.reason };
}
