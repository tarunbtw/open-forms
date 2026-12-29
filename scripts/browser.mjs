import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { chromium, webkit, devices } from "playwright";
import { build, createServer as vite } from "vite";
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
    { forms: 1, submissions: 2, mail: 10 },
  );
  api.on("request", getRequestListener(app.fetch));
  process.chdir("apps/web");
  web = await vite({
    cacheDir,
    server: { host, port: 5175, strictPort: true },
  });
  await web.listen();
  const mobile = process.env.BROWSER === "webkit";
  browser = await (mobile ? webkit : chromium).launch();
  const page = await browser.newPage({
    ...(mobile ? devices["iPhone 13"] : {}),
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(10000);
  await page.route("https://**/*", (route) => route.abort());
  const horizontalOverflow = () =>
    page.evaluate(() => {
      const root = document.scrollingElement;
      root.scrollLeft = root.scrollWidth;
      const overflow = root.scrollLeft;
      root.scrollLeft = 0;
      return overflow;
    });
  const checkDialog = async (name) => {
    const dialog = page.getByRole("dialog", { name, exact: true });
    await dialog.waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await dialog.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return (
          rect.top >= 0 &&
          rect.bottom <= innerHeight &&
          el.scrollWidth === el.clientWidth &&
          [...el.querySelectorAll("button,a,input,select")].every((control) => {
            const box = control.getBoundingClientRect();
            return box.left >= rect.left && box.right <= rect.right;
          })
        );
      }),
      name,
    );
  };
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const visible = (text) =>
    page.getByText(text, { exact: true }).first().waitFor();
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(origin + "/unknown-page");
  await visible("404");
  await page.getByRole("link", { name: "Back home" }).click();
  await page.waitForURL(origin + "/");
  await page.locator(".hero").waitFor();
  assert.equal(await horizontalOverflow(), 0, "Home");
  await page.evaluate(() => {
    const wide = document.createElement("div");
    wide.id = "overflow-probe";
    wide.style.width = "150vw";
    wide.style.height = "1px";
    document.body.append(wide);
  });
  assert.ok(
    (await horizontalOverflow()) > 0,
    "Detect genuine horizontal scrolling",
  );
  await page.locator("#overflow-probe").evaluate((node) => node.remove());
  await page.evaluate(() => document.fonts.ready);
  const panel = page.locator(".landing .examples");
  const height = await panel.evaluate((el) => el.offsetHeight);
  for (const language of ["React", "Fetch", "cURL", "HTML"]) {
    await click(language);
    assert.equal(await panel.evaluate((el) => el.offsetHeight), height, language);
    assert.equal(await horizontalOverflow(), 0, language);
  }
  await page.goto(origin + "/docs");
  await page.locator(".guide-index select").waitFor();
  assert.equal(await horizontalOverflow(), 0, "Docs");
  await page.goto(origin + "/");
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
    assert.equal(await horizontalOverflow(), 0, title);
  }
  await page.getByText(/Copyright \(c\) 2026/).waitFor();
  await page.setViewportSize(
    mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
  );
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
  await page.locator(".board").waitFor();
  await page.goto(origin + "/dashboard/new");
  await page.getByPlaceholder("e.g. Newsletter signup").fill("Waitlist test");
  await click("Contact");
  await click("Validation rules 1");
  assert.equal(await horizontalOverflow(), 0, "Schema editor");
  await click("Waitlist");
  await click("Create endpoint");
  const endpoint = await page.locator(".address code").innerText();
  assert.equal(new URL(endpoint).origin, process.env.VITE_API_URL);
  await click("React");
  const example = await page.locator(".snippet code").innerText();
  await verifyReact(browser, origin, endpoint, example);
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
  assert.equal(await horizontalOverflow(), 0);
  await page.getByText("alex@example.com", { exact: true }).first().click();
  await checkDialog("Submission");
  await click("Close");
  await click("Form actions");
  await click("Regenerate endpoint");
  await checkDialog("Regenerate endpoint?");
  await click("Close");
  await page.setViewportSize({ width: 320, height: 568 });
  await click("Export");
  await checkDialog("Export submissions");
  const download = page.waitForEvent("download");
  await page.getByText("Download JSON").click();
  const entries = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  assert.deepEqual(entries.map((entry) => entry.values.email).sort(), [
    "alex@example.com",
    "react@example.com",
  ]);
  await page.goto(origin + "/dashboard");
  await visible("Forms: 1/1 · Submissions this month: 2/2");
  await page.getByText(/Monthly submission limit reached/).waitFor();
  assert.equal(await horizontalOverflow(), 0);
  await page.goto(origin + "/dashboard/new");
  await page.getByText(/Form limit reached/).waitFor();
  await click("Open navigation");
  await checkDialog("Workspace");
  const links = page.locator("dialog .bottom-links a");
  assert.ok(
    await links.evaluateAll(
      ([archive, docs]) =>
        archive.getBoundingClientRect().bottom <=
        docs.getBoundingClientRect().top,
    ),
    "Navigation links must have separate rows",
  );
  await click("Close");
  await click("Find a form");
  await checkDialog("Find a form");
  await click("Close");
  await click("Account");
  await checkDialog("Account");
  await click("Delete account");
  await page.setViewportSize({ width: 844, height: 390 });
  await checkDialog("Delete account?");
  await page.locator("dialog input[type=password]").fill(password);
  if (!mobile) await page.setViewportSize({ width: 1280, height: 800 });
  await click("Verify password");
  await page.locator("dialog input:not([type=password])").fill("DELETE");
  const requestsAfterDeletion = [];
  await page.route(origin + "/", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  page.on("request", (request) => {
    if (request.url() === origin + "/api/account/deletion-summary")
      requestsAfterDeletion.push(request.url());
  });
  await click("Delete permanently");
  await page.waitForURL(origin + "/");
  await page.locator(".hero").waitFor();
  assert.deepEqual(requestsAfterDeletion, []);
  assert.equal(
    (await page.request.post(endpoint, { data: { email } })).status(),
    404,
  );
  console.log(
    "Verified signup, React validation and replay, submission, mobile inbox, export and deletion.",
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

async function verifyReact(browser, origin, endpoint, example) {
  const entry = join(process.cwd(), "example.jsx");
  const [bundle] = await build({
    configFile: false,
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [
      {
        name: "dashboard-example",
        resolveId(id) {
          if (id === entry) return entry;
        },
        load(id) {
          if (id === entry)
            return `import React from "react";
          import { createRoot } from "react-dom/client";
          ${example}
          createRoot(document.getElementById("root")).render(<Signup />);`;
        },
      },
    ],
    build: {
      write: false,
      lib: { entry, formats: ["es"], fileName: "example" },
    },
  });
  const client = await browser.newPage();
  client.setDefaultTimeout(10000);
  await client.goto(origin + "/@vite/client");
  await client.setContent('<div id="root"></div>');
  await client.evaluate(() => {
    const send = window.fetch.bind(window);
    let drop = true;
    window.fetch = async (...args) => {
      const response = await send(...args);
      if (drop && response.status === 201) {
        drop = false;
        throw Error("Lost response");
      }
      return response;
    };
  });
  await client.addScriptTag({ type: "module", content: bundle.output[0].code });
  const input = client.locator("input");
  const button = client.getByRole("button", { name: "Send" });
  const post = () =>
    client.waitForResponse(
      (r) => r.url() === endpoint && r.request().method() === "POST",
    );
  await input.fill("bad@address");
  const invalid = post();
  await button.click();
  assert.equal((await invalid).status(), 422);
  await client.getByRole("alert").waitFor();
  await input.fill("react@example.com");
  const first = post();
  await button.click();
  const original = await first;
  assert.equal(original.status(), 201);
  await client.getByText(/Could not confirm submission/).waitFor();
  const retry = post();
  await button.click();
  const replay = await retry;
  assert.equal(replay.headers()["idempotency-replayed"], "true");
  assert.deepEqual(await replay.json(), await original.json());
  await client.getByText("Sent", { exact: true }).waitFor();
  await client.close();
}
