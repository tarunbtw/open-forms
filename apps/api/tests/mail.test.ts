import { expect, test, vi } from "vitest";
import { createMail, mailer, mailSettings } from "../src/mail";

const config = {
  EMAIL_FROM: "sender@example.org",
  BREVO_API_KEY: "sample-brevo",
  RESEND_API_KEY: "sample-resend",
};
const msg = {
  to: "recipient@example.org",
  subject: "Verify your email",
  text: "plain",
  html: "<p>html</p>",
};

test("development uses Mailpit by default and Render requires a verified sender and HTTPS provider", () => {
  expect(mailSettings(config).provider).toBe("smtp");
  expect(mailSettings({ ...config, DEPLOYMENT_MODE: "render" }).provider).toBe(
    "brevo",
  );
  for (const change of [
    { EMAIL_PROVIDER: "other" },
    { EMAIL_PROVIDER: "smtp" },
    { BREVO_API_KEY: "" },
    { EMAIL_FROM: "noreply@example.test" },
    { EMAIL_FROM: "Alice <a@example.org>, Bob <b@example.org>" },
    { EMAIL_FROM: "name\r\nBcc: someone@example.org" },
    { REQUIRE_EMAIL_VERIFICATION: "false" },
  ]) {
    expect(() =>
      createMail({ ...config, DEPLOYMENT_MODE: "render", ...change }),
    ).toThrow();
  }
  expect(() =>
    createMail({ EMAIL_PROVIDER: "resend", EMAIL_FROM: config.EMAIL_FROM }),
  ).toThrow("RESEND_API_KEY");
});

test.each(["brevo", "resend"])(
  "%s maps sender, credentials and both message parts",
  async (provider) => {
    const request = vi.fn<typeof fetch>(async () =>
      Response.json(provider === "brevo" ? { messageId: "a" } : { id: "b" }),
    );
    const brevo = provider === "brevo";
    await createMail(
      {
        ...config,
        EMAIL_PROVIDER: provider,
        EMAIL_FROM: brevo ? config.EMAIL_FROM : "My forms <sender@example.org>",
      },
      request,
    ).send(msg);
    expect(request).toHaveBeenCalledWith(
      brevo
        ? "https://api.brevo.com/v3/smtp/email"
        : "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        redirect: "error",
        signal: expect.any(AbortSignal),
      }),
    );
    const [, init] = request.mock.calls[0]!;
    const headers = new Headers(init!.headers);
    expect(headers.get("api-key")).toBe(brevo ? config.BREVO_API_KEY : null);
    expect(headers.get("authorization")).toBe(
      brevo ? null : "Bearer " + config.RESEND_API_KEY,
    );
    expect(JSON.parse(String(init!.body))).toEqual(
      brevo
        ? {
            sender: { name: "open-forms", email: config.EMAIL_FROM },
            subject: msg.subject,
            to: [{ email: msg.to }],
            textContent: msg.text,
            htmlContent: msg.html,
          }
        : { ...msg, from: "My forms <sender@example.org>", to: [msg.to] },
    );
  },
);

test.each([401, 429, 500, 200, 0])(
  "provider failure %i is sanitized, without duplicate sends",
  async (status) => {
    const request = vi.fn(async () => {
      if (!status) throw Error("private transport detail");
      return Response.json({ message: "private provider detail" }, { status });
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      mailer(
        "https://forms.example.org",
        createMail({ ...config, EMAIL_PROVIDER: "brevo" }, request),
      )("reset", msg.to, "secret-token");
      await vi.waitFor(() => expect(log).toHaveBeenCalled());
      expect(request).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(log.mock.calls)).not.toMatch(
        /private|secret-token|sample-brevo|recipient/,
      );
    } finally {
      log.mockRestore();
    }
  },
);
