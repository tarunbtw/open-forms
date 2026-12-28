import { createTransport } from "nodemailer";
import { z } from "zod";

const settings = z.object({
  SMTP_HOST: z.string().trim().min(1).default("127.0.0.1"),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z
    .string()
    .trim()
    .min(1)
    .regex(/^[^\r\n]+$/)
    .default("open-forms <noreply@open-forms.test>"),
  REQUIRE_EMAIL_VERIFICATION: z.enum(["true", "false"]).default("true"),
});
type Message = { to: string; subject: string; text: string; html: string };
export type MailOptions = {
  required: boolean;
  send: (mail: Message) => Promise<void>;
};
export function smtp(env: NodeJS.ProcessEnv = process.env): MailOptions {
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
    required: config.REQUIRE_EMAIL_VERIFICATION === "true",
    async send(mail) {
      await transport.sendMail({ ...mail, from: config.EMAIL_FROM });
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
      .catch(() =>
        console.error("SMTP delivery failed. Check Mailpit or SMTP settings."),
      );
  };
}
