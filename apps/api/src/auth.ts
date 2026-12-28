import { counters } from "./ingestion/limits";
import { APIError, createAuthMiddleware } from "better-auth/api";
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
  admit = counters(db),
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
      accountLinking: { enabled: false },
      updateAccountOnSignIn: false,
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/reset-password") {
          const token = ctx.body?.token || ctx.query?.token;
          if (typeof token !== "string") return;
          const reset = await ctx.context.internalAdapter.findVerificationValue(
            "reset-password:" + token,
          );
          if (
            reset &&
            !(await ctx.context.internalAdapter.findCredentialAccount(
              reset.value,
            ))
          )
            throw new APIError("BAD_REQUEST", {
              code: "INVALID_TOKEN",
              message: "Invalid reset link.",
            });
          return;
        }
        if (ctx.path !== "/sign-up/email" && ctx.path !== "/sign-in/email")
          return;
        const email = ctx.body?.email;
        if (typeof email !== "string" || email.length > 320) return;
        const existing = await ctx.context.internalAdapter.findUserByEmail(
          email.trim().toLowerCase(),
          { includeAccounts: true },
        );
        if (!existing) return;
        if (ctx.path === "/sign-up/email")
          throw new APIError("CONFLICT", {
            code: "EMAIL_IN_USE",
            message: "Email already in use. Please sign in.",
          });
        if (existing.accounts.some((a) => a.providerId === "google"))
          throw new APIError("FORBIDDEN", {
            code: google ? "GOOGLE_REQUIRED" : "GOOGLE_DISABLED",
            message: google
              ? "This account uses Google. Continue with Google."
              : "Ask the administrator to enable Google sign-in.",
          });
      }),
    },
    databaseHooks: {
      verification: {
        create: {
          async before(data, ctx) {
            if (ctx?.path !== "/request-password-reset") return;
            const [method] = await db
              .select({ provider: account.providerId })
              .from(account)
              .where(eq(account.userId, data.value));
            if (method?.provider !== "credential") return false;
          },
        },
      },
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
      customStorage: {
        async consume(key, rule) {
          const retry = await admit({ ["auth:" + key]: rule.max }, rule.window);
          return { allowed: retry === 0, retryAfter: retry || null };
        },
      },
      customRules: {
        "/reset-password": { window: 60, max: 10 },
        "/verify-email": { window: 60, max: 10 },
      },
    },
  });
}
