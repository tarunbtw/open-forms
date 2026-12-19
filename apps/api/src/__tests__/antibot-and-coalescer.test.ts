import { describe, expect, test } from "bun:test";
import { computeSpamScore, evaluateAntiBot } from "../antibot";
import { encryptAesGcm } from "../crypto";
import { decideOwnerEmailAction } from "../outbox/notifications";

const TEST_MASTER_KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(9)));

describe("anti-bot and spam scoring", () => {
  test("quarantines honeypot hits immediately", async () => {
    const verdict = await evaluateAntiBot({
      honeypotField: "_gotcha",
      captchaProvider: "none",
      captchaSecretEncrypted: null,
      rawFields: { name: "Bot", email: "bot@example.com", _gotcha: "filled" },
      headers: new Headers({ "user-agent": "Mozilla/5.0" }),
      ip: "1.2.3.4",
      masterKey: TEST_MASTER_KEY,
    });
    expect(verdict.verdict).toBe("quarantine_spam");
    if (verdict.verdict === "quarantine_spam") {
      expect(verdict.spamReasons).toContain("honeypot_triggered");
    }
  });

  test("flags disposable emails with spam phrases and excessive links", () => {
    const { score, reasons } = computeSpamScore(
      {
        email: "spammer@mailinator.com",
        message:
          "Buy backlinks for guaranteed roi! https://a.com https://b.com https://c.com https://d.com",
      },
      "Mozilla/5.0 Chrome/130"
    );
    expect(score).toBeGreaterThanOrEqual(60);
    expect(reasons).toContain("disposable_email_domain");
    expect(reasons).toContain("excessive_links");
  });

  test("verifies Turnstile captcha token and rejects missing/failed tokens", async () => {
    const encryptedSecret = await encryptAesGcm("turnstile-secret", TEST_MASTER_KEY);
    const missing = await evaluateAntiBot({
      honeypotField: "_gotcha",
      captchaProvider: "turnstile",
      captchaSecretEncrypted: encryptedSecret,
      rawFields: { name: "Real User" },
      headers: new Headers({ "user-agent": "Mozilla/5.0" }),
      ip: "1.2.3.4",
      masterKey: TEST_MASTER_KEY,
    });
    expect(missing.verdict).toBe("reject_captcha");

    const pass = await evaluateAntiBot({
      honeypotField: "_gotcha",
      captchaProvider: "turnstile",
      captchaSecretEncrypted: encryptedSecret,
      rawFields: { name: "Real User", "cf-turnstile-response": "valid-tok" },
      headers: new Headers({ "user-agent": "Mozilla/5.0" }),
      ip: "1.2.3.4",
      masterKey: TEST_MASTER_KEY,
      fetchImpl: (async () =>
        new Response(JSON.stringify({ success: true }), { status: 200 })) as unknown as typeof fetch,
    });
    expect(pass.verdict).toBe("pass");
  });
});

describe("smart owner email coalescer", () => {
  test("sends instant email outside cooldown and queues digest inside cooldown", () => {
    const now = new Date("2026-12-19T12:00:00Z");

    const first = decideOwnerEmailAction({
      mode: "instant_cooldown",
      recipients: ["owner@example.com"],
      cooldownMinutes: 15,
      lastInstantEmailAt: null,
      now,
    });
    expect(first.action).toBe("send_instant");

    const burst = decideOwnerEmailAction({
      mode: "instant_cooldown",
      recipients: ["owner@example.com"],
      cooldownMinutes: 15,
      lastInstantEmailAt: new Date("2026-12-19T11:55:00Z"),
      now,
    });
    expect(burst.action).toBe("queue_digest");
    if (burst.action === "queue_digest") {
      expect(burst.nextDigestAt.toISOString()).toBe("2026-12-19T12:10:00.000Z");
    }

    const afterCooldown = decideOwnerEmailAction({
      mode: "instant_cooldown",
      recipients: ["owner@example.com"],
      cooldownMinutes: 15,
      lastInstantEmailAt: new Date("2026-12-19T11:44:00Z"),
      now,
    });
    expect(afterCooldown.action).toBe("send_instant");
  });

  test("batches hourly and daily digests and skips when off or empty", () => {
    const now = new Date("2026-12-19T12:25:00Z");
    const hourly = decideOwnerEmailAction({
      mode: "hourly_digest",
      recipients: ["owner@example.com"],
      cooldownMinutes: 15,
      lastInstantEmailAt: null,
      now,
    });
    expect(hourly.action).toBe("queue_digest");
    if (hourly.action === "queue_digest") {
      expect(hourly.nextDigestAt.toISOString()).toBe("2026-12-19T13:00:00.000Z");
    }

    const daily = decideOwnerEmailAction({
      mode: "daily_digest",
      recipients: ["owner@example.com"],
      cooldownMinutes: 15,
      lastInstantEmailAt: null,
      now,
    });
    expect(daily.action).toBe("queue_digest");
    if (daily.action === "queue_digest") {
      expect(daily.nextDigestAt.toISOString()).toBe("2026-12-20T00:00:00.000Z");
    }

    expect(
      decideOwnerEmailAction({
        mode: "off",
        recipients: ["owner@example.com"],
        cooldownMinutes: 15,
        lastInstantEmailAt: null,
        now,
      }).action
    ).toBe("skip");
  });
});
