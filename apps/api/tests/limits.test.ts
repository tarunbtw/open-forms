import { expect, test } from "vitest";
import { submissionLimiter } from "../src/ingestion/limits";
import { fingerprint } from "../src/ingestion/idempotency";

test("a rolling window expires individual requests without a boundary burst", () => {
  let now = 0;
  const admit = submissionLimiter({ perAddressAndForm: 2 }, () => now);
  expect(admit("a", "x")).toBe(0);
  now = 59000;
  expect(admit("a", "x")).toBe(0);
  expect(admit("a", "x")).toBe(1);
  now = 60000;
  expect(admit("a", "x")).toBe(0);
  expect(admit("a", "x")).toBe(59);
});
test("address and form quotas work across pairs without charging rejected attempts", () => {
  const admit = submissionLimiter(
    { perAddress: 2, perForm: 2, perAddressAndForm: 1 },
    () => 0,
  );
  expect(admit("a", "x")).toBe(0);
  expect(admit("a", "x")).toBe(60);
  expect(admit("a", "y")).toBe(0);
  expect(admit("a", "z")).toBe(60);
  expect(admit("b", "x")).toBe(0);
  expect(admit("c", "x")).toBe(60);
  expect(admit("b", "z")).toBe(0);
  expect(admit("c", "z")).toBe(0);
  expect(admit("c", "y")).toBe(0);
});
test("the bucket cap protects active quotas and releases idle ones", () => {
  let now = 0;
  const admit = submissionLimiter(
    { maxBuckets: 3, perAddressAndForm: 2 },
    () => now,
  );
  expect(admit("a", "x")).toBe(0);
  expect(admit("b", "y")).toBe(60);
  expect(admit("a", "x")).toBe(0);
  expect(admit("a", "x")).toBe(60);
  now = 60000;
  expect(admit("b", "y")).toBe(0);
});
test("fingerprints ignore object order and preserve types and array order", () => {
  const key = fingerprint({ x: [1, 2], y: { a: 1, b: 2 } });
  expect(fingerprint({ y: { b: 2, a: 1 }, x: [1, 2] })).toBe(key);
  expect(fingerprint({ x: [2, 1], y: { a: 1, b: 2 } })).not.toBe(key);
  expect(fingerprint({ x: ["1", 2], y: { a: 1, b: 2 } })).not.toBe(key);
});
