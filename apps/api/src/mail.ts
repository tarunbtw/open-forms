import { createTransport } from "nodemailer";
import { z } from "zod";

const settings = z.object({
  SMTP_HOST: z.string().trim().min(1).default("127.0.0.1"),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
});
type Message = { to: string; subject: string; text: string; html: string };
export type MailOptions = {
  required: boolean;
  send: (mail: Message) => Promise<void>;
};
export function mailSettings(env: NodeJS.ProcessEnv) {
  const hosted = env.DEPLOYMENT_MODE === "render";
  const provider = env.EMAIL_PROVIDER ?? (hosted ? "brevo" : "smtp");
  if (provider !== "smtp" && provider !== "brevo" && provider !== "resend")
    throw Error("Use smtp, brevo or resend for EMAIL_PROVIDER");
  const verify = env.REQUIRE_EMAIL_VERIFICATION ?? "true";
  if (!["true", "false"].includes(verify) || (hosted && verify !== "true"))
    throw Error("Invalid REQUIRE_EMAIL_VERIFICATION");
  const external =
    provider !== "smtp" ||
    hosted ||
    env.NODE_ENV === "production" ||
    env.APP_URL?.startsWith("https://");
  const from =
    env.EMAIL_FROM ?? (external ? "" : "open-forms <noreply@open-forms.test>");
  const named = /^([^<>",;\r\n]+)\s*<([^<>]+)>$/.exec(from.trim());
  const email = named?.[2] ?? from.trim();
  const name = named?.[1]?.trim() ?? "open-forms";
  if (
    /[\r\n]/.test(from) ||
    !name ||
    !z.string().email().safeParse(email).success ||
    (external && /\.test$/i.test(email))
  )
    throw Error("Set EMAIL_FROM to a single verified sender");
  if (provider === "smtp") {
    if (hosted) throw Error("Use brevo or resend on Render");
    if (external && !env.SMTP_HOST?.trim())
      throw Error("Set SMTP_HOST for production");
    return {
      provider,
      required: verify === "true",
      sender: { name, email },
    } as const;
  }
  const keyName = provider === "brevo" ? "BREVO_API_KEY" : "RESEND_API_KEY";
  const key = env[keyName]?.trim();
  if (!key || /\s/.test(key)) throw Error("Set " + keyName);
  return {
    provider,
    key,
    required: verify === "true",
    sender: { name, email },
  } as const;
}

class DeliveryError extends Error {}

export function createMail(
  env: NodeJS.ProcessEnv = process.env,
  request: typeof fetch = fetch,
): MailOptions {
  const config = mailSettings(env);
  if (config.provider === "smtp") return smtp(env, config);
  const { provider, sender, key, required } = config;
  const brevo = provider === "brevo";
  return {
    required,
    async send({ to, subject, text, html }) {
      const url = brevo
        ? "https://api.brevo.com/v3/smtp/email"
        : "https://api.resend.com/emails";
      const headers = new Headers({
        "Content-Type": "application/json",
        Accept: "application/json",
      });
      if (brevo) headers.set("api-key", key);
      else headers.set("Authorization", "Bearer " + key);
      const body = brevo
        ? {
            sender,
            to: [{ email: to }],
            subject,
            textContent: text,
            htmlContent: html,
          }
        : {
            from: sender.name + " <" + sender.email + ">",
            to: [to],
            subject,
            text,
            html,
          };
      try {
        const response = await request(url, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw new DeliveryError(provider + " HTTP " + response.status);
        }
        const result = (await response.json()) as Record<string, unknown>;
        const id = result[brevo ? "messageId" : "id"];
        if (typeof id !== "string" || !id)
          throw new DeliveryError(provider + " missing message ID");
      } catch (error) {
        if (error instanceof DeliveryError) throw error;
        throw new DeliveryError(provider + " request failed");
      }
    },
  };
}

function smtp(
  env: NodeJS.ProcessEnv,
  { sender, required }: ReturnType<typeof mailSettings>,
): MailOptions {
  const config = settings.parse(env);
  const {
    SMTP_HOST: host,
    SMTP_PORT: port,
    SMTP_USER: user,
    SMTP_PASS: pass,
  } = config;
  if (!!user !== !!pass) throw Error("Set both SMTP_USER and SMTP_PASS");
  const secure = config.SMTP_SECURE === "true";
  const local = ["127.0.0.1", "localhost", "::1"].includes(host);
  const transport = createTransport({
    host,
    port,
    secure,
    requireTLS: !local && !secure,
    ...(user && pass ? { auth: { user, pass } } : {}),
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return {
    required,
    async send(mail) {
      await transport.sendMail({
        ...mail,
        from: { name: sender.name, address: sender.email },
      });
    },
  };
}

const messages = {
  verify: [
    "Verify your email",
    "Confirm your email address to open your dashboard. This link expires in one hour.",
    "Verify email",
    "verify-email",
  ],
  reset: [
    "Reset your password",
    "Choose a new password for your account. This link expires in 15 minutes and works once.",
    "Reset password",
    "reset-password",
  ],
  changed: [
    "Your password was changed",
    "Your open-forms password changed and all sessions were signed out. If this was unexpected, request a password reset immediately.",
    "",
    "",
  ],
} as const;

export function mailer(origin: string, options: MailOptions) {
  return (type: keyof typeof messages, to: string, token?: string) => {
    const [subject, body, action, path] = messages[type];
    const link = token
      ? new URL("/" + path + "#token=" + encodeURIComponent(token), origin).href
      : "";
    const footer = link
      ? "If you didn’t request this email, you can ignore it."
      : "";
    const text = [subject, body, link, footer].filter(Boolean).join("\n\n");
    const html = `<main style="max-width:440px;margin:36px auto;padding:24px;color:#282720;font:15px/1.6 system-ui,sans-serif">
  <strong>open-forms</strong><h1 style="font:normal 28px Georgia,serif">${subject}</h1><p>${body}</p>
  ${link ? `<p style="margin:32px 0"><a href="${link}" style="background:#bf4129;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">${action}</a></p><p style="color:#696861;font-size:13px">${footer}</p>` : ""}</main>`;
    void options
      .send({ to, subject, text, html })
      .catch((error: unknown) =>
        console.error(
          "Email delivery failed.",
          error instanceof DeliveryError
            ? error.message
            : "Check mail settings and sending limits.",
        ),
      );
  };
}
