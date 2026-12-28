import { expect, test } from "vitest";
import { checkOrigins, googleOptions } from "../src/google";

test("Google is optional and rejects incomplete credentials", () => {
  expect(googleOptions({})).toBeNull();
  expect(() => googleOptions({ GOOGLE_CLIENT_ID: "example" })).toThrow();
  expect(() => googleOptions({ GOOGLE_CLIENT_SECRET: "example" })).toThrow();
});
test("OAuth redirects share a cookie host and require HTTPS in production", () => {
  const local = "http://127.0.0.1:5173",
    api = "http://127.0.0.1:3000",
    site = "https://forms.example.org";
  checkOrigins(local, api, false);
  checkOrigins(site, site, true);
  expect(() => checkOrigins(local, api, true)).toThrow();
  expect(() => checkOrigins(local, "http://localhost:3000", false)).toThrow();
  expect(() => checkOrigins(site, site + "/path", true)).toThrow();
  expect(() => checkOrigins(site, "https://other.example.org", true)).toThrow();
});
