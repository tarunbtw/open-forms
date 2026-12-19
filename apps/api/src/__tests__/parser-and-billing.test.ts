import { describe, expect, test } from "bun:test";
import { parseSubmissionRequest } from "../ingestion/parser";
import { buildNextRetryDate } from "../outbox/webhooks";
import { renderSubmissionAlertTemplate } from "../outbox/mailer";
import { normalizeUrl } from "../env";

describe("submission request parser", () => {
  test("parses JSON payloads and rejects invalid JSON or non-objects", async () => {
    const req = new Request("https://api.formsy.test/v1/f/abc", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Ada", email: "ada@example.com" }),
    });
    const parsed = await parseSubmissionRequest(req);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.fields["name"]).toBe("Ada");
    }

    const arrReq = new Request("https://api.formsy.test/v1/f/abc", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(["bad"]),
    });
    const arrParsed = await parseSubmissionRequest(arrReq);
    expect(arrParsed.ok).toBe(false);
  });

  test("parses URL-encoded forms collapsing duplicate keys to arrays", async () => {
    const body = new URLSearchParams();
    body.append("name", "Grace");
    body.append("topics", "api");
    body.append("topics", "security");
    body.append("_redirect", "https://acme.com/thanks");
    const req = new Request("https://api.formsy.test/v1/f/abc", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const parsed = await parseSubmissionRequest(req);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.fields["topics"]).toEqual(["api", "security"]);
      expect(parsed.data.redirectCandidate).toBe("https://acme.com/thanks");
    }
  });

  test("parses multipart form data separating uploaded files", async () => {
    const fd = new FormData();
    fd.append("name", "Linus");
    fd.append(
      "resume",
      new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], "resume.pdf", {
        type: "application/pdf",
      })
    );
    const req = new Request("https://api.formsy.test/v1/f/abc", {
      method: "POST",
      body: fd,
    });
    const parsed = await parseSubmissionRequest(req);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.files.length).toBe(1);
      expect(parsed.data.fileCounts["resume"]).toBe(1);
    }
  });
});

describe("helpers and templates", () => {
  test("computes exponential webhook backoff accurately", () => {
    const now = new Date("2026-12-19T12:00:00Z");
    expect(buildNextRetryDate(1, now).toISOString()).toBe("2026-12-19T12:01:00.000Z");
    expect(buildNextRetryDate(2, now).toISOString()).toBe("2026-12-19T12:05:00.000Z");
    expect(buildNextRetryDate(5, now).toISOString()).toBe("2026-12-19T18:00:00.000Z");
  });

  test("escapes HTML in owner alert emails and redacts encrypted field count", () => {
    const rendered = renderSubmissionAlertTemplate({
      formName: "<script>alert(1)</script>",
      fields: [{ label: "Message", value: "<b>Hi</b>" }],
      dashboardUrl: "https://formsy.pages.dev/dashboard/forms/123",
      encryptedFieldCount: 2,
    });
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain("&lt;b&gt;Hi&lt;/b&gt;");
    expect(rendered.html).toContain("2 sensitive encrypted field(s)");
  });

  test("normalizes URLs without protocols cleanly", () => {
    expect(normalizeUrl("formsy-api.workers.dev/")).toBe("https://formsy-api.workers.dev");
    expect(normalizeUrl("localhost:8787/")).toBe("http://localhost:8787");
  });
});
