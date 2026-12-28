import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { chromium } from "playwright";
import { createServer as vite } from "vite";
import { createApp } from "../apps/api/src/app.ts";
import { connect } from "../apps/api/src/db/client.ts";

const database = new URL(process.env.TEST_DATABASE_URL ?? "");
assert.equal(
  database.hostname,
  "127.0.0.1",
  "Use a disposable local test database",
);
process.env.DATABASE_URL = database.href;
process.env.BETTER_AUTH_SECRET = crypto.randomUUID();
const { db, pool } = connect();
const api = createServer();
const cacheDir = await mkdtemp(join(tmpdir(), "open-forms-"));
const email = crypto.randomUUID() + "@example.com";
const host = "127.0.0.1";
const origin = "http://" + host + ":5175";
let web, browser, verification;
try {
  api.listen(0, host);
  await once(api, "listening");
  const port = api.address().port;
  process.env.VITE_API_URL = "http://" + host + ":" + port;
  const app = createApp(
    db,
    origin,
    port,
    undefined,
    undefined,
    {
      required: true,
      send: async (message) => {
        assert.equal(message.to, email);
        verification = message.text
          .split(/\s+/)
          .find((s) => s.startsWith(origin + "/verify-email#"));
      },
    },
    null,
    { forms: 1, submissions: 1, mail: 10 },
  );
  api.on("request", getRequestListener(app.fetch));
  process.chdir("apps/web");
  web = await vite({
    cacheDir,
    server: { host, port: 5175, strictPort: true },
  });
  await web.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(10000);
  await page.route("https://**/*", (route) => route.abort());
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const visible = (text) =>
    page.getByText(text, { exact: true }).first().waitFor();
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(origin + "/unknown-page");
  await visible("404");
  await page.getByRole("link", { name: "Back home" }).click();
  await page.waitForURL(origin + "/");
  for (const [name, title] of [
    ["About", "About open-forms"],
    ["Terms", "Terms of use"],
    ["Privacy", "Privacy policy"],
    ["Security", "Security"],
    ["MIT license", "MIT license"],
  ]) {
    await page
      .locator("footer")
      .getByRole("link", { name, exact: true })
      .click();
    await page
      .getByRole("heading", { level: 1, name: title, exact: true })
      .waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
      0,
      title,
    );
  }
  await page.getByText(/Copyright \(c\) 2026/).waitFor();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(origin + "/dashboard");
  await page.waitForURL(origin + "/login");
  await page.goto(origin + "/signup");
  const password = crypto.randomUUID();
  for (const [key, value] of Object.entries({
    name: "Test owner",
    email,
    password,
  }))
    await page.locator("[name=" + key + "]").fill(value);
  await click("Create account");
  await visible("Check your email");
  assert.ok(verification);
  await page.goto(verification);
  await click("Verify email");
  await page.waitForURL(origin + "/dashboard");
  await page.goto(origin + "/dashboard/new");
  await page.getByPlaceholder("e.g. Newsletter signup").fill("Waitlist test");
  await click("Waitlist");
  await click("Create endpoint");
  const endpoint = await page.locator(".address code").innerText();
  assert.equal(new URL(endpoint).origin, process.env.VITE_API_URL);
  await page
    .locator(".tabs")
    .getByRole("button", { name: "Test form" })
    .click();
  await click("Fill sample");
  await click("Send test submission");
  await visible("201 Created");
  await click("View inbox");
  await visible("alex@example.com");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
    0,
  );
  await click("Export");
  const download = page.waitForEvent("download");
  await page.getByText("Download JSON").click();
  const entries = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].values.email, "alex@example.com");
  await page.goto(origin + "/dashboard");
  await visible("Forms: 1/1 · Submissions this month: 1/1");
  await page.getByText(/Monthly submission limit reached/).waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
    0,
  );
  await page.goto(origin + "/dashboard/new");
  await page.getByText(/Form limit reached/).waitFor();
  await page.setViewportSize({ width: 1280, height: 800 });
  await click("Account");
  await click("Delete account");
  await page.locator("dialog input[type=password]").fill(password);
  await click("Verify password");
  await page.locator("dialog input:not([type=password])").fill("DELETE");
  await click("Delete permanently");
  await page.waitForURL(origin + "/");
  assert.equal(
    (await page.request.post(endpoint, { data: { email } })).status(),
    404,
  );
  console.log(
    "Verified signup, submission, mobile inbox, export and deletion.",
  );
} finally {
  await browser?.close();
  await web?.close();
  api.close();
  api.closeAllConnections();
  await rm(cacheDir, { recursive: true, force: true });
  try {
    await pool.query("delete from open_forms.users where email=$1", [email]);
  } finally {
    await pool.end();
  }
}
