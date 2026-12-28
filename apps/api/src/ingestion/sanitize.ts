const MAX_JSON_DEPTH = 8;
const MAX_PAYLOAD_KEYS = 200;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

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
  maxKeys = MAX_PAYLOAD_KEYS,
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
    if (
      value === null ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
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
