import {
  DISALLOWED_EXECUTABLE_EXTENSIONS,
  MAX_JSON_DEPTH,
  MAX_PAYLOAD_KEYS,
} from "@open-forms/shared";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export interface OriginCheckResult {
  allowed: boolean;
  origin: string | null;
}

export function extractRequestOrigin(
  originHeader: string | null | undefined,
  refererHeader: string | null | undefined
): string | null {
  if (originHeader && originHeader !== "null") {
    try {
      return new URL(originHeader).origin;
    } catch {
      return null;
    }
  }
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin;
    } catch {
      return null;
    }
  }
  return null;
}

export function validateAllowedOrigin(
  originHeader: string | null | undefined,
  refererHeader: string | null | undefined,
  allowedOrigins: readonly string[]
): OriginCheckResult {
  const origin = extractRequestOrigin(originHeader, refererHeader);
  if (!origin) {
    return { allowed: false, origin: null };
  }
  if (allowedOrigins.length === 0) {
    return { allowed: false, origin };
  }
  const normalizedSet = new Set(
    allowedOrigins.map((entry) => {
      try {
        return new URL(entry).origin.toLowerCase();
      } catch {
        return entry.trim().toLowerCase();
      }
    })
  );
  return {
    allowed: normalizedSet.has(origin.toLowerCase()),
    origin,
  };
}

export function validateSafeRedirectUrl(
  candidateUrl: string | null | undefined,
  configuredRedirectUrl: string | null | undefined,
  allowedOrigins: readonly string[]
): string | null {
  const target = candidateUrl?.trim() || configuredRedirectUrl?.trim() || "";
  if (!target) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }
  if (configuredRedirectUrl) {
    try {
      const configured = new URL(configuredRedirectUrl);
      if (parsed.href === configured.href) {
        return parsed.href;
      }
    } catch {
      return null;
    }
  }
  const allowedOriginSet = new Set(
    allowedOrigins.map((entry) => {
      try {
        return new URL(entry).origin.toLowerCase();
      } catch {
        return "";
      }
    })
  );
  if (allowedOriginSet.has(parsed.origin.toLowerCase())) {
    return parsed.href;
  }
  return null;
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a = 0, b = 0] = nums;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (nums[2] ?? 0) === 2) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(host: string): boolean {
  const normalized = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (normalized === "::1" || normalized === "::" || normalized === "0:0:0:0:0:0:0:1") {
    return true;
  }
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return true;
  }
  if (
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb")
  ) {
    return true;
  }
  if (normalized.startsWith("::ffff:")) {
    const v4 = normalized.slice(7);
    if (isPrivateIpv4(v4)) {
      return true;
    }
  }
  return false;
}

export function assertSafeWebhookUrl(rawUrl: string): { safe: true; url: URL } | { safe: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { safe: false, reason: "Webhook URL is not a valid URL" };
  }
  if (parsed.protocol !== "https:") {
    return { safe: false, reason: "Webhook URL must use HTTPS" };
  }
  if (parsed.username || parsed.password) {
    return { safe: false, reason: "Webhook URL must not contain embedded credentials" };
  }
  if (parsed.port && parsed.port !== "443") {
    return { safe: false, reason: "Webhook URL must use port 443" };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) {
    return { safe: false, reason: "Webhook URL is missing hostname" };
  }
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "metadata.google.internal" ||
    hostname === "metadata"
  ) {
    return { safe: false, reason: "Webhook URL points to a blocked internal hostname" };
  }
  if (hostname.includes(":") && isPrivateIpv6(hostname)) {
    return { safe: false, reason: "Webhook URL points to a private or loopback IPv6 address" };
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) && isPrivateIpv4(hostname)) {
    return { safe: false, reason: "Webhook URL points to a private or reserved IPv4 address" };
  }
  return { safe: true, url: parsed };
}

export interface SanitizeResult {
  ok: true;
  value: Record<string, unknown>;
}

export interface SanitizeError {
  ok: false;
  reason: string;
}

export function sanitizePayloadObject(
  input: unknown,
  maxDepth = MAX_JSON_DEPTH,
  maxKeys = MAX_PAYLOAD_KEYS
): SanitizeResult | SanitizeError {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, reason: "Payload must be a JSON object" };
  }
  let totalKeys = 0;

  const clean = (value: unknown, depth: number): unknown => {
    if (depth > maxDepth) {
      throw new Error("Payload nesting exceeds maximum allowed depth");
    }
    if (typeof value === "string") {
      return value.replaceAll("\u0000", "");
    }
    if (value === null || typeof value === "number" || typeof value === "boolean") {
      return value;
    }
    if (Array.isArray(value)) {
      if (value.length > maxKeys) {
        throw new Error("Payload array exceeds maximum allowed length");
      }
      return value.map((item) => clean(item, depth + 1));
    }
    if (typeof value === "object") {
      const out: Record<string, unknown> = Object.create(null);
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (FORBIDDEN_KEYS.has(k)) {
          continue;
        }
        totalKeys += 1;
        if (totalKeys > maxKeys) {
          throw new Error("Payload exceeds maximum allowed key count");
        }
        const safeKey = k.replaceAll("\u0000", "");
        out[safeKey] = clean(v, depth + 1);
      }
      return { ...out };
    }
    return undefined;
  };

  try {
    return { ok: true, value: clean(input, 0) as Record<string, unknown> };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "Invalid payload structure",
    };
  }
}

export function anonymizeIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const trimmed = ip.trim();
  if (!trimmed) return null;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(trimmed)) {
    const parts = trimmed.split(".");
    return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
  }
  if (trimmed.includes(":")) {
    const expanded = trimmed.split(":");
    return `${expanded.slice(0, 3).join(":")}::`;
  }
  return null;
}

export function sanitizeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? "file";
  const cleaned = base
    .replaceAll("\u0000", "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, ".")
    .slice(0, 120);
  return cleaned || "file";
}

export function hasDisallowedExtension(filename: string): boolean {
  const lower = filename.toLowerCase();
  return DISALLOWED_EXECUTABLE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function startsWithBytes(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[i] !== signature[i]) return false;
  }
  return true;
}

export function detectMimeFromMagicBytes(bytes: Uint8Array, declaredMime: string): string | null {
  if (bytes.length === 0) {
    return null;
  }
  if (startsWithBytes(bytes, [0x4d, 0x5a])) return null;
  if (startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46])) return null;
  if (startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xce])) return null;
  if (startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xcf])) return null;
  if (startsWithBytes(bytes, [0xcf, 0xfa, 0xed, 0xfe])) return null;
  if (startsWithBytes(bytes, [0x23, 0x21])) return null;

  if (startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return "application/pdf";
  }
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }
  if (startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38])) {
    return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    if (
      declaredMime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      declaredMime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      declaredMime === "application/zip"
    ) {
      return declaredMime;
    }
    return "application/zip";
  }

  const normalizedDeclared = declaredMime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedDeclared === "text/plain" || normalizedDeclared === "text/csv") {
    const sample = bytes.slice(0, Math.min(bytes.length, 2048));
    let binaryControlCount = 0;
    for (let i = 0; i < sample.length; i += 1) {
      const b = sample[i] ?? 0;
      if (b === 0) return null;
      if (b < 0x09 || (b > 0x0d && b < 0x20)) {
        binaryControlCount += 1;
      }
    }
    if (binaryControlCount === 0) {
      return normalizedDeclared;
    }
    return null;
  }

  return null;
}

export function escapeCsvCell(value: unknown): string {
  const raw =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? value
        : JSON.stringify(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replaceAll('"', '""');
  return `"${escaped}"`;
}
