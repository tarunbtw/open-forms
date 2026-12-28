import { expect, test } from "vitest";
import { quotas } from "../src/ingestion/limits";
import { fingerprint } from "../src/ingestion/idempotency";

test("hosted limits are fixed and self-hosting is opt-in", () => {
  expect(quotas({ DEPLOYMENT_MODE: "render", MAX_FORMS: "0" })).toEqual({
    forms: 1,
    submissions: 50,
    mail: 250,
  });
  expect(quotas({})).toEqual({ forms: 0, submissions: 0, mail: 0 });
  expect(quotas({ MAX_FORMS: "4" }).forms).toBe(4);
  expect(() => quotas({ DAILY_EMAILS: "-1" })).toThrow();
});
test("fingerprints ignore object order and preserve types and array order", () => {
  const key = fingerprint({ x: [1, 2], y: { a: 1, b: 2 } });
  expect(fingerprint({ y: { b: 2, a: 1 }, x: [1, 2] })).toBe(key);
  expect(fingerprint({ x: [2, 1], y: { a: 1, b: 2 } })).not.toBe(key);
  expect(fingerprint({ x: ["1", 2], y: { a: 1, b: 2 } })).not.toBe(key);
});
