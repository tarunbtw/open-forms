import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { Database } from "./db/client";
import { user, session, account, verification } from "./db/schema";

export function createAuth(
  db: Database,
  trustedOrigins: string[],
  baseURL: string,
) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32)
    throw Error("Set BETTER_AUTH_SECRET to at least 32 random characters.");
  return betterAuth({
    baseURL,
    secret,
    trustedOrigins,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      requireEmailVerification: false,
      autoSignIn: true,
    },
    session: { expiresIn: 7 * 86400, updateAge: 86400 },
    advanced: {
      cookiePrefix: "open-forms",
      ipAddress: { ipAddressHeaders: ["x-open-forms-ip"] },
    },
    rateLimit: { enabled: true, storage: "memory" },
  });
}
