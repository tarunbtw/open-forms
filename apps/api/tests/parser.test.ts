import { test, expect } from "vitest";
import { parseSubmissionRequest } from "../src/ingestion/parser";
import { sanitizePayloadObject } from "../src/ingestion/sanitize";

const parse = (body: BodyInit, type?: string) =>
  parseSubmissionRequest(
    new Request("https://forms.example.org/v1/f/test", {
      method: "POST",
      body,
      headers: type ? { "content-type": type } : {},
    }),
  );

test("accepts JSON objects and rejects malformed and non-object JSON", async () => {
  expect(await parse('{"name":"Ada"}', "application/json")).toEqual({
    ok: true,
    fields: { name: "Ada" },
  });
  for (const body of ["null", "[]", "{"])
    expect(await parse(body, "application/json")).toMatchObject({
      ok: false,
      status: 400,
    });
});
test("retains repeated keys in both HTML form encodings", async () => {
  for (const data of [new URLSearchParams(), new FormData()]) {
    data.append("topic", "api");
    data.append("topic", "ui");
    expect(await parse(data)).toEqual({
      ok: true,
      fields: { topic: ["api", "ui"] },
    });
  }
});
test("rejects file uploads and malformed multipart requests", async () => {
  const data = new FormData();
  data.append("attachment", new File(["file"], "notes.txt"));
  expect(await parse(data)).toMatchObject({ ok: false, status: 415 });
  expect(await parse("broken", "multipart/form-data")).toMatchObject({
    ok: false,
    status: 400,
  });
});
test("sanitizes prototype pollution, null bytes, and deep payloads", () => {
  const evil = JSON.parse(
    '{"__proto__":{"polluted":true},"name":"hi\\u0000there"}',
  );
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
