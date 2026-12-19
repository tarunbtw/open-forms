import { eq } from "drizzle-orm";
import type { Context, Next } from "hono";
import {
  ERROR_CODES,
  KEY_PREFIXES,
  PUBLISHABLE_KEY_HEADER,
  SECRET_KEY_HEADER,
} from "@formsy/shared";
import type { AppDatabase } from "../db/client";
import { schema } from "../db/client";
import { sha256Hex, timingSafeEqualStrings } from "../crypto";
import { validateAllowedOrigin } from "../security";
import type { WorkerBindings } from "../env";
import type { AuthInstance } from "./better-auth";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  image: string | null;
}

export interface AppVariables {
  db: AppDatabase;
  auth: AuthInstance;
  user: SessionUser | null;
}

export type AppContext = Context<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>;

export async function requireSession(c: AppContext, next: Next): Promise<Response | void> {
  const auth = c.get("auth");
  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  });
  if (!session?.user) {
    return c.json(
      {
        error: {
          code: ERROR_CODES.UNAUTHORIZED,
          message: "Authentication required",
        },
      },
      401
    );
  }
  c.set("user", {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    emailVerified: session.user.emailVerified,
    image: session.user.image ?? null,
  });
  await next();
}

export type IngestionAuthResult =
  | {
      ok: true;
      mode: "secret_key";
      apiKeyId: string;
      origin: string | null;
    }
  | {
      ok: true;
      mode: "browser";
      origin: string;
    }
  | {
      ok: false;
      status: 401 | 403;
      code:
        | typeof ERROR_CODES.INVALID_API_KEY
        | typeof ERROR_CODES.API_KEY_EXPIRED
        | typeof ERROR_CODES.API_KEY_SCOPE_DENIED
        | typeof ERROR_CODES.ORIGIN_NOT_ALLOWED;
      message: string;
      origin: string | null;
    };

export function extractSecretKey(headers: Headers): string | null {
  const authHeader = headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const direct = headers.get(SECRET_KEY_HEADER);
  return direct?.trim() || null;
}

export async function resolveIngestionAuth(params: {
  db: AppDatabase;
  headers: Headers;
  formId: string;
  formUserId: string;
  formPublishableKey: string;
  allowedOrigins: readonly string[];
}): Promise<IngestionAuthResult> {
  const originHeader = params.headers.get("origin");
  const refererHeader = params.headers.get("referer");
  const secretKey = extractSecretKey(params.headers);

  if (secretKey) {
    if (!secretKey.startsWith(KEY_PREFIXES.secret)) {
      return {
        ok: false,
        status: 401,
        code: ERROR_CODES.INVALID_API_KEY,
        message: "Invalid secret API key format",
        origin: originHeader,
      };
    }
    const keyHash = await sha256Hex(secretKey);
    const [apiKeyRow] = await params.db
      .select()
      .from(schema.apiKeys)
      .where(eq(schema.apiKeys.keyHash, keyHash))
      .limit(1);

    if (!apiKeyRow || apiKeyRow.revokedAt || apiKeyRow.userId !== params.formUserId) {
      return {
        ok: false,
        status: 401,
        code: ERROR_CODES.INVALID_API_KEY,
        message: "Secret API key is invalid or revoked",
        origin: originHeader,
      };
    }
    if (apiKeyRow.expiresAt && apiKeyRow.expiresAt.getTime() <= Date.now()) {
      return {
        ok: false,
        status: 401,
        code: ERROR_CODES.API_KEY_EXPIRED,
        message: "Secret API key has expired",
        origin: originHeader,
      };
    }
    if (
      apiKeyRow.scopedFormIds &&
      apiKeyRow.scopedFormIds.length > 0 &&
      !apiKeyRow.scopedFormIds.includes(params.formId)
    ) {
      return {
        ok: false,
        status: 403,
        code: ERROR_CODES.API_KEY_SCOPE_DENIED,
        message: "Secret API key is not scoped to this form",
        origin: originHeader,
      };
    }

    return {
      ok: true,
      mode: "secret_key",
      apiKeyId: apiKeyRow.id,
      origin: originHeader,
    };
  }

  const publishableKey = params.headers.get(PUBLISHABLE_KEY_HEADER)?.trim();
  if (publishableKey && !timingSafeEqualStrings(publishableKey, params.formPublishableKey)) {
    return {
      ok: false,
      status: 401,
      code: ERROR_CODES.INVALID_API_KEY,
      message: "Publishable key does not match this form",
      origin: originHeader,
    };
  }

  const originCheck = validateAllowedOrigin(originHeader, refererHeader, params.allowedOrigins);
  if (!originCheck.allowed || !originCheck.origin) {
    return {
      ok: false,
      status: 403,
      code: ERROR_CODES.ORIGIN_NOT_ALLOWED,
      message: originCheck.origin
        ? `Origin "${originCheck.origin}" is not in this form's Allowed Origins`
        : "Browser requests must include an allowed Origin or Referer header, or authenticate with a secret API key",
      origin: originCheck.origin,
    };
  }

  return {
    ok: true,
    mode: "browser",
    origin: originCheck.origin,
  };
}
