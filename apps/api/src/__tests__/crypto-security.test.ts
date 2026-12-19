import { describe, expect, test } from "bun:test";
import {
  decryptAesGcm,
  encryptAesGcm,
  generateApiKey,
  hmacSha256Base64,
  sha256Hex,
  signDownloadToken,
  signWebhookPayload,
  verifyDownloadToken,
  verifyStandardWebhookSignature,
  verifyWebhookSignature,
} from "../crypto";
import {
  anonymizeIp,
  assertSafeWebhookUrl,
  detectMimeFromMagicBytes,
  escapeCsvCell,
  hasDisallowedExtension,
  sanitizeFilename,
  sanitizePayloadObject,
  validateAllowedOrigin,
  validateSafeRedirectUrl,
} from "../security";

const TEST_MASTER_KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(42)));

describe("crypto primitives", () => {
  test("generates prefixed keys and hashes consistently", async () => {
    const sk = generateApiKey("secret");
    const pk = generateApiKey("publishable");
    const wh = generateApiKey("webhookSecret");
    expect(sk.startsWith("fms_sk_live_")).toBe(true);
    expect(pk.startsWith("fms_pk_live_")).toBe(true);
    expect(wh.startsWith("whsec_")).toBe(true);
    expect(await sha256Hex(sk)).toBe(await sha256Hex(sk));
    expect((await sha256Hex(sk)).length).toBe(64);
  });

  test("encrypts and decrypts AES-256-GCM envelopes and detects tampering", async () => {
    const envelope = await encryptAesGcm("ssn:123-45-6789", TEST_MASTER_KEY);
    expect(envelope.ciphertext).not.toContain("123-45-6789");
    const plain = await decryptAesGcm(envelope, TEST_MASTER_KEY);
    expect(plain).toBe("ssn:123-45-6789");

    const tampered = { ...envelope, ciphertext: envelope.ciphertext.slice(0, -2) + "AA" };
    let failed = false;
    try {
      await decryptAesGcm(tampered, TEST_MASTER_KEY);
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
  });

  test("signs and verifies Formsy HMAC webhook headers with replay tolerance", async () => {
    const body = '{"hello":"world"}';
    const now = 1_700_000_000;
    const header = await signWebhookPayload("whsec_test", now, body);
    expect(await verifyWebhookSignature("whsec_test", header, body, 300, now + 60)).toBe(true);
    expect(await verifyWebhookSignature("whsec_test", header, body, 300, now + 600)).toBe(false);
    expect(await verifyWebhookSignature("wrong_secret", header, body, 300, now)).toBe(false);
  });

  test("verifies Standard Webhooks signatures used by Dodo Payments", async () => {
    const rawKey = new Uint8Array(24).fill(7);
    const b64 = btoa(String.fromCharCode(...rawKey));
    const secret = `whsec_${b64}`;
    const id = "msg_123";
    const ts = "1700000000";
    const body = '{"type":"subscription.active"}';
    const sig = await hmacSha256Base64(rawKey, `${id}.${ts}.${body}`);
    expect(
      await verifyStandardWebhookSignature(secret, id, ts, `v1,${sig}`, body, 300, 1700000010)
    ).toBe(true);
    expect(
      await verifyStandardWebhookSignature(secret, id, ts, `v1,invalid`, body, 300, 1700000010)
    ).toBe(false);
  });

  test("signs and verifies expiring download tokens", async () => {
    const token = await signDownloadToken(
      { fileId: "file-1", userId: "user-1", exp: 1700000300 },
      "signing-secret-value-123456"
    );
    const valid = await verifyDownloadToken(token, "signing-secret-value-123456", 1700000100);
    expect(valid?.fileId).toBe("file-1");
    const expired = await verifyDownloadToken(token, "signing-secret-value-123456", 1700000400);
    expect(expired).toBeNull();
  });
});

describe("security guards", () => {
  test("validates allowed origins strictly with Referer fallback", () => {
    const origins = ["https://acme.com", "http://localhost:5173"];
    expect(validateAllowedOrigin("https://acme.com", null, origins).allowed).toBe(true);
    expect(validateAllowedOrigin(null, "https://acme.com/contact?ref=nav", origins).allowed).toBe(true);
    expect(validateAllowedOrigin("https://evil.com", null, origins).allowed).toBe(false);
    expect(validateAllowedOrigin("https://acme.com.evil.com", null, origins).allowed).toBe(false);
    expect(validateAllowedOrigin(null, null, origins).allowed).toBe(false);
  });

  test("blocks open redirects outside configured URL or allowed origins", () => {
    const origins = ["https://acme.com"];
    expect(
      validateSafeRedirectUrl("https://evil.com/phish", "https://acme.com/thanks", origins)
    ).toBeNull();
    expect(
      validateSafeRedirectUrl("https://acme.com/done", "https://acme.com/thanks", origins)
    ).toBe("https://acme.com/done");
    expect(
      validateSafeRedirectUrl(null, "https://acme.com/thanks", origins)
    ).toBe("https://acme.com/thanks");
    expect(
      validateSafeRedirectUrl("javascript:alert(1)", "https://acme.com/thanks", origins)
    ).toBeNull();
  });

  test("blocks SSRF private IPs, metadata hosts, non-HTTPS, and non-443 ports", () => {
    expect(assertSafeWebhookUrl("https://hooks.example.com/formsy").safe).toBe(true);
    expect(assertSafeWebhookUrl("http://hooks.example.com/formsy").safe).toBe(false);
    expect(assertSafeWebhookUrl("https://localhost/hook").safe).toBe(false);
    expect(assertSafeWebhookUrl("https://127.0.0.1/hook").safe).toBe(false);
    expect(assertSafeWebhookUrl("https://169.254.169.254/latest/meta-data").safe).toBe(false);
    expect(assertSafeWebhookUrl("https://10.0.0.5/hook").safe).toBe(false);
    expect(assertSafeWebhookUrl("https://192.168.1.10/hook").safe).toBe(false);
    expect(assertSafeWebhookUrl("https://[::1]/hook").safe).toBe(false);
    expect(assertSafeWebhookUrl("https://hooks.example.com:8080/hook").safe).toBe(false);
  });

  test("sanitizes prototype pollution, null bytes, and deep payloads", () => {
    const evil = JSON.parse('{"__proto__":{"polluted":true},"name":"hi\\u0000there"}');
    const clean = sanitizePayloadObject(evil);
    expect(clean.ok).toBe(true);
    if (clean.ok) {
      expect(clean.value["name"]).toBe("hithere");
      expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    }

    let deep: Record<string, unknown> = { leaf: true };
    for (let i = 0; i < 12; i += 1) {
      deep = { nested: deep };
    }
    expect(sanitizePayloadObject(deep).ok).toBe(false);
  });

  test("detects real magic bytes and rejects disguised executables", () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);
    const shebang = new TextEncoder().encode("#!/bin/sh\necho hi");
    expect(detectMimeFromMagicBytes(pdf, "application/pdf")).toBe("application/pdf");
    expect(detectMimeFromMagicBytes(png, "image/png")).toBe("image/png");
    expect(detectMimeFromMagicBytes(exe, "application/pdf")).toBeNull();
    expect(detectMimeFromMagicBytes(shebang, "text/plain")).toBeNull();
    expect(hasDisallowedExtension("invoice.pdf.exe")).toBe(true);
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
  });

  test("escapes CSV formula injection and anonymizes IPs", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe('"\'=CMD|\' /C calc\'!A0"');
    expect(escapeCsvCell("+123")).toBe('"\'+123"');
    expect(escapeCsvCell("normal")).toBe('"normal"');
    expect(anonymizeIp("203.0.113.45")).toBe("203.0.113.0");
    expect(anonymizeIp("2001:db8:85a3:0:0:8a2e:370:7334")).toBe("2001:db8:85a3::");
  });
});
