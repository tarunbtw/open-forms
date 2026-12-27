import { sanitizePayloadObject } from "../security";
export interface ParsedUploadedFile {
  fieldKey: string;
  originalName: string;
  declaredMimeType: string;
  sizeBytes: number;
  bytes: Uint8Array;
}

export interface ParsedSubmissionBody {
  fields: Record<string, unknown>;
  files: ParsedUploadedFile[];
  fileCounts: Record<string, number>;
  redirectCandidate: string | null;
}

export type ParseBodyResult =
  | { ok: true; data: ParsedSubmissionBody }
  | { ok: false; code: "PAYLOAD_TOO_LARGE" | "PAYLOAD_INVALID"; message: string };

const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;
const MAX_FORM_BODY_BYTES = 2 * 1024 * 1024;
const MAX_MULTIPART_BODY_BYTES = 105 * 1024 * 1024;

function appendFormValue(target: Record<string, unknown>, key: string, value: string): void {
  const existing = target[key];
  if (existing === undefined) {
    target[key] = value;
    return;
  }
  if (Array.isArray(existing)) {
    existing.push(value);
    return;
  }
  target[key] = [existing, value];
}

export async function parseSubmissionRequest(req: Request): Promise<ParseBodyResult> {
  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  const contentLengthHeader = req.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : null;

  if (contentType.includes("application/json")) {
    if (contentLength !== null && contentLength > MAX_JSON_BODY_BYTES) {
      return {
        ok: false,
        code: "PAYLOAD_TOO_LARGE",
        message: "JSON body exceeds 2 MB limit",
      };
    }
    const rawText = await req.text();
    if (rawText.length > MAX_JSON_BODY_BYTES) {
      return {
        ok: false,
        code: "PAYLOAD_TOO_LARGE",
        message: "JSON body exceeds 2 MB limit",
      };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        code: "PAYLOAD_INVALID",
        message: "Request body is not valid JSON",
      };
    }
    const sanitized = sanitizePayloadObject(parsed);
    if (!sanitized.ok) {
      return { ok: false, code: "PAYLOAD_INVALID", message: sanitized.reason };
    }
    const redirectCandidate =
      typeof sanitized.value["_redirect"] === "string" ? sanitized.value["_redirect"] : null;
    return {
      ok: true,
      data: {
        fields: sanitized.value,
        files: [],
        fileCounts: {},
        redirectCandidate,
      },
    };
  }

  if (contentType.includes("application/x-www-form-urlencoded")) {
    if (contentLength !== null && contentLength > MAX_FORM_BODY_BYTES) {
      return {
        ok: false,
        code: "PAYLOAD_TOO_LARGE",
        message: "Form body exceeds 2 MB limit",
      };
    }
    const rawText = await req.text();
    if (rawText.length > MAX_FORM_BODY_BYTES) {
      return {
        ok: false,
        code: "PAYLOAD_TOO_LARGE",
        message: "Form body exceeds 2 MB limit",
      };
    }
    const params = new URLSearchParams(rawText);
    const rawFields: Record<string, unknown> = Object.create(null);
    for (const [k, v] of params.entries()) {
      appendFormValue(rawFields, k, v);
    }
    const sanitized = sanitizePayloadObject(rawFields);
    if (!sanitized.ok) {
      return { ok: false, code: "PAYLOAD_INVALID", message: sanitized.reason };
    }
    const redirectCandidate =
      typeof sanitized.value["_redirect"] === "string" ? sanitized.value["_redirect"] : null;
    return {
      ok: true,
      data: {
        fields: sanitized.value,
        files: [],
        fileCounts: {},
        redirectCandidate,
      },
    };
  }

  if (contentType.includes("multipart/form-data")) {
    if (contentLength !== null && contentLength > MAX_MULTIPART_BODY_BYTES) {
      return {
        ok: false,
        code: "PAYLOAD_TOO_LARGE",
        message: "Multipart payload exceeds maximum allowed size",
      };
    }
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return {
        ok: false,
        code: "PAYLOAD_INVALID",
        message: "Malformed multipart/form-data payload",
      };
    }
    const rawFields: Record<string, unknown> = Object.create(null);
    const files: ParsedUploadedFile[] = [];
    const fileCounts: Record<string, number> = {};

    for (const [key, entry] of formData.entries()) {
      if (typeof entry === "string") {
        appendFormValue(rawFields, key, entry);
        continue;
      }
      const fileEntry = entry as File;
      if (fileEntry.size === 0 && !fileEntry.name) {
        continue;
      }
      const buffer = new Uint8Array(await fileEntry.arrayBuffer());
      files.push({
        fieldKey: key,
        originalName: fileEntry.name || "upload",
        declaredMimeType: fileEntry.type || "application/octet-stream",
        sizeBytes: buffer.byteLength,
        bytes: buffer,
      });
      fileCounts[key] = (fileCounts[key] ?? 0) + 1;
    }

    const sanitized = sanitizePayloadObject(rawFields);
    if (!sanitized.ok) {
      return { ok: false, code: "PAYLOAD_INVALID", message: sanitized.reason };
    }
    const redirectCandidate =
      typeof sanitized.value["_redirect"] === "string" ? sanitized.value["_redirect"] : null;
    return {
      ok: true,
      data: {
        fields: sanitized.value,
        files,
        fileCounts,
        redirectCandidate,
      },
    };
  }

  return {
    ok: false,
    code: "PAYLOAD_INVALID",
    message:
      "Unsupported Content-Type. Use application/json, application/x-www-form-urlencoded, or multipart/form-data",
  };
}
