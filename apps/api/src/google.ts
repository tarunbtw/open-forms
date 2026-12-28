import { APIError } from "better-auth/api";
import type { GoogleOptions } from "better-auth/social-providers";

export function googleOptions(
  env: NodeJS.ProcessEnv = process.env,
): GoogleOptions | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId && !clientSecret) return null;
  if (!clientId || !clientSecret)
    throw Error(
      "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET or leave both empty",
    );
  return {
    clientId,
    clientSecret,
    prompt: "select_account",
    includeGrantedScopes: false,
    getAccountFields(_tokens, profile) {
      if (!profile.email || profile.emailVerified !== true)
        throw new APIError("FORBIDDEN", {
          code: "GOOGLE_EMAIL_UNVERIFIED",
          message: "Choose a verified Google email.",
        });
      return undefined;
    },
  };
}

export function checkOrigins(
  origin: string,
  baseURL: string,
  production: boolean,
) {
  const web = new URL(origin),
    api = new URL(baseURL);
  if (web.origin !== origin || api.origin !== baseURL)
    throw Error(
      "APP_URL and BETTER_AUTH_URL must be origins without paths or trailing slashes",
    );
  const hosted = web.protocol === "https:" && origin === baseURL;
  const local =
    !production &&
    web.protocol === "http:" &&
    api.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(web.hostname) &&
    web.hostname === api.hostname;
  if (!hosted && !local)
    throw Error(
      "Use the same HTTPS origin for APP_URL and BETTER_AUTH_URL, or matching loopback hostnames in development",
    );
}
