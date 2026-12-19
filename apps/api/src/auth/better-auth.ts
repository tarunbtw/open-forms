import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { currentPeriodKey, nextMonthStart, schema, type AppDatabase } from "../db/client";
import { normalizeUrl, parseTrustedOrigins, type WorkerBindings } from "../env";
import { renderAuthEmailTemplate, sendResendEmail } from "../outbox/mailer";

export function createAuth(db: AppDatabase, env: WorkerBindings) {
  const baseURL = normalizeUrl(env.BETTER_AUTH_URL);
  const appUrl = normalizeUrl(env.APP_URL);
  const isHttps = baseURL.startsWith("https://");
  const trustedOrigins = parseTrustedOrigins(env);

  const socialProviders: {
    github?: { clientId: string; clientSecret: string };
    google?: { clientId: string; clientSecret: string };
  } = {};

  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    socialProviders.github = {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
    };
  }

  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    };
  }

  return betterAuth({
    baseURL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    user: {
      additionalFields: {
        defaultPlan: {
          type: "string",
          required: false,
          defaultValue: "free",
          input: false,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      sendResetPassword: async ({ user, url }) => {
        const rendered = renderAuthEmailTemplate({
          heading: "Reset your Formsy password",
          body: "We received a request to reset the password for your Formsy account. This link expires shortly.",
          ctaLabel: "Reset Password",
          ctaUrl: url,
        });
        await sendResendEmail({
          apiKey: env.RESEND_API_KEY,
          from: env.RESEND_FROM_EMAIL,
          to: [user.email],
          subject: "Reset your Formsy password",
          html: rendered.html,
          text: rendered.text,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        const verifyUrl = url.includes("callbackURL=")
          ? url
          : `${url}${url.includes("?") ? "&" : "?"}callbackURL=${encodeURIComponent(`${appUrl}/dashboard`)}`;
        const rendered = renderAuthEmailTemplate({
          heading: "Verify your email address",
          body: "Confirm your email to activate your Formsy account, create form endpoints, and start receiving submissions.",
          ctaLabel: "Verify Email",
          ctaUrl: verifyUrl,
        });
        await sendResendEmail({
          apiKey: env.RESEND_API_KEY,
          from: env.RESEND_FROM_EMAIL,
          to: [user.email],
          subject: "Verify your Formsy email",
          html: rendered.html,
          text: rendered.text,
        });
      },
    },
    socialProviders,
    advanced: {
      useSecureCookies: isHttps,
      defaultCookieAttributes: isHttps
        ? {
            sameSite: "none",
            secure: true,
            partitioned: true,
          }
        : {
            sameSite: "lax",
            secure: false,
          },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            const now = new Date();
            await db
              .insert(schema.subscriptions)
              .values({
                userId: user.id,
                planTier: "free",
                status: "active",
                currentPeriodStart: now,
                currentPeriodEnd: nextMonthStart(now),
              })
              .onConflictDoNothing();
            await db
              .insert(schema.usagePeriods)
              .values({
                userId: user.id,
                periodKey: currentPeriodKey(now),
                acceptedCount: 0,
                spamCount: 0,
                storageBytes: 0,
              })
              .onConflictDoNothing();
          },
        },
      },
    },
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;
