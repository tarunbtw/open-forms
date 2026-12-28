import type { googleOptions } from "./google";
import { eq } from "drizzle-orm";
import { mailer, type MailOptions } from "./mail";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { Database } from "./db/client";
import { user, session, account, verification } from "./db/schema";

const noTokens = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
};

export function createAuth(
  db: Database,
  trustedOrigins: string[],
  baseURL: string,
  mail: MailOptions,
  google: ReturnType<typeof googleOptions>,
) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32)
    throw Error("Set BETTER_AUTH_SECRET to at least 32 random characters.");
  const notify = mailer(trustedOrigins[0]!, mail);
  return betterAuth({
    baseURL,
    secret,
    trustedOrigins,
    socialProviders: google ? { google } : {},
    onAPIError: { errorURL: trustedOrigins[0] + "/login" },
    account: {
      accountLinking: {
        enabled: true,
        disableImplicitLinking: true,
        allowDifferentEmails: false,
      },
      updateAccountOnSignIn: false,
    },
    databaseHooks: {
      account: {
        create: {
          async before(data) {
            if (data.providerId !== "google") return;
            return { data: { ...data, ...noTokens } };
          },
        },
        update: {
          async before(data) {
            return { data: { ...data, ...noTokens } };
          },
        },
      },
    },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      requireEmailVerification: mail.required,
      resetPasswordTokenExpiresIn: 900,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) =>
        notify("reset", user.email, token),
      onPasswordReset: async ({ user }) => {
        await db.delete(verification).where(eq(verification.value, user.id));
        notify("changed", user.email);
      },
      autoSignIn: true,
    },
    verification: { storeIdentifier: "hashed" },
    emailVerification: {
      sendOnSignUp: mail.required,
      sendOnSignIn: false,
      autoSignInAfterVerification: true,
      expiresIn: 3600,
      sendVerificationEmail: async ({ user, token }) =>
        notify("verify", user.email, token),
      beforeEmailVerification: async (user) => {
        await db.delete(session).where(eq(session.userId, user.id));
      },
    },
    session: { expiresIn: 7 * 86400, updateAge: 86400 },
    advanced: {
      cookiePrefix: "open-forms",
      ipAddress: { ipAddressHeaders: ["x-open-forms-ip"] },
    },
    rateLimit: {
      enabled: true,
      storage: "memory",
      customRules: {
        "/reset-password": { window: 60, max: 10 },
        "/verify-email": { window: 60, max: 10 },
      },
    },
  });
}
