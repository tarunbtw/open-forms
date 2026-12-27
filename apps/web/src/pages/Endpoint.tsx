import { useState } from "react";
import { ArrowRight, Send, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { Snippet } from "./LandingPage";
import type { Form, Field, Entry } from "../lib/preview";
import { validate } from "../lib/localSchema";
const example = {
  email: "alex@example.com",
  text: "Alex",
  number: 42,
  boolean: true,
  date: "2026-12-01",
  url: "https://example.com",
  phone: "+14155550123",
  textarea: "Hello from open-forms!",
};
function sample(f: Field) {
  if (f.type === "number")
    return Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, 42));
  if (f.type === "text" || f.type === "textarea")
    return example[f.type].padEnd(f.min ?? 0, "x").slice(0, f.max);
  return example[f.type];
}
function markup(f: Field) {
  let attrs = 'name="' + f.name + '"' + (f.required ? " required" : "");
  for (const k of ["min", "max"] as const)
    if (f[k] !== undefined)
      attrs +=
        " " + k + (f.type === "number" ? "" : "length") + '="' + f[k] + '"';
  if (f.type === "textarea") return "<textarea " + attrs + "></textarea>";
  if (f.type === "boolean")
    return (
      "<select " +
      attrs +
      "><option>true</option><option>false</option></select>"
    );
  return (
    '<input type="' +
    (f.type === "phone" ? "tel" : f.type) +
    '" ' +
    attrs +
    (f.type === "number" ? ' step="any"' : "") +
    ">"
  );
}
export function Endpoint({
  form,
  url,
  test,
}: {
  form: Form;
  url: string;
  test: () => void;
}) {
  const [copied, set] = useState(false);
  const payload = JSON.stringify(
    Object.fromEntries(form.fields.map((f) => [f.name, sample(f)])),
    null,
    2,
  );
  const samples = {
    HTML:
      '<form action="' +
      url +
      '" method="post">\n' +
      form.fields.map((f) => "  " + markup(f)).join("\n") +
      '\n  <button type="submit">Send</button>\n</form>',
    cURL:
      "curl -i '" +
      url +
      "' -H 'Content-Type: application/json' -d '" +
      payload +
      "'",
    Fetch:
      'const response = await fetch("' +
      url +
      '", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(' +
      payload.split("\n").join("\n  ") +
      ")\n});\nconsole.log(await response.json());",
  };
  const [language, choose] = useState<keyof typeof samples>("HTML");
  return (
    <>
      <section className="panel">
        <h3>Form endpoint</h3>
        {url ? (
          <>
            <p>
              Accepts JSON and URL-encoded forms while your local server is
              running. Use sample data only.
            </p>
            <div className="address">
              <b>POST</b>
              <code>{url}</code>
              <button
                className="icon"
                aria-label="Copy endpoint"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    set(true);
                    setTimeout(() => set(false), 1600);
                  } catch {
                    toast.error("Select the URL to copy it manually.");
                  }
                }}
              >
                {copied ? <Check /> : <Copy />}
              </button>
            </div>
          </>
        ) : (
          <p>
            Browser preview only. Start the local Vite server to get a working
            URL.
          </p>
        )}
        <button className="btn primary" onClick={test}>
          Test form <ArrowRight />
        </button>
      </section>
      {url && (
        <section className="panel">
          <h3>Integration</h3>
          <div className="tabs">
            {(Object.keys(samples) as (keyof typeof samples)[]).map((l) => (
              <button
                key={l}
                aria-pressed={language === l}
                onClick={() => choose(l)}
              >
                {l}
              </button>
            ))}
          </div>
          <Snippet key={language} code={samples[language]} />
        </section>
      )}
    </>
  );
}
export function Tester({
  form,
  url,
  finish,
  inbox,
}: {
  form: Form;
  url: string;
  finish: (entry?: Entry) => void;
  inbox: () => void;
}) {
  const [result, set] = useState<{ status: number; body: unknown }>();
  const [busy, wait] = useState(false);
  const [json, toggle] = useState(false);
  const [data, edit] = useState(
    JSON.stringify(
      Object.fromEntries(form.fields.map((f) => [f.name, sample(f)])),
      null,
      2,
    ),
  );
  return (
    <div className="test-grid">
      <form
        className="panel"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const raw = json
            ? data
            : JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)));
          wait(true);
          set(undefined);
          try {
            if (url) {
              const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: raw,
              });
              const body = await response.json();
              set({ status: response.status, body });
              if (response.ok) finish();
            } else {
              const response = validate(form.fields, JSON.parse(raw));
              set(response);
              if (response.body.entry) finish(response.body.entry);
            }
          } catch {
            set({
              status: 0,
              body: {
                error: url
                  ? "Request failed. Check your local server."
                  : "Invalid JSON",
              },
            });
          } finally {
            wait(false);
          }
        }}
      >
        <h3>Request</h3>
        <div className="tabs">
          {["Form", "JSON"].map((t, i) => (
            <button
              key={t}
              type="button"
              aria-pressed={json === !!i}
              onClick={() => {
                toggle(!!i);
                set(undefined);
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {json ? (
          <textarea
            aria-label="JSON request"
            className="json"
            value={data}
            onChange={(e) => edit(e.target.value)}
          />
        ) : (
          form.fields.map((f) => (
            <label key={f.name}>
              {f.name}
              {f.required ? " *" : ""}
              {f.type === "textarea" ? (
                <textarea name={f.name} />
              ) : f.type === "boolean" ? (
                <select name={f.name}>
                  <option value="">Choose…</option>
                  <option>true</option>
                  <option>false</option>
                </select>
              ) : (
                <input
                  type={f.type === "date" ? "date" : "text"}
                  placeholder={String(sample(f))}
                  name={f.name}
                />
              )}
            </label>
          ))
        )}
        <button className="btn primary" disabled={busy}>
          <Send />
          {busy ? "Sending…" : "Send test submission"}
        </button>
      </form>
      <section className="panel" aria-live="polite">
        <h3>Response</h3>
        <p>{url ? "POST " + new URL(url).pathname : "Browser preview"}</p>
        {result ? (
          <>
            <strong className={result.status === 201 ? "success" : "failure"}>
              {result.status === 201
                ? "201 Created"
                : (result.status || "") + " Request failed"}
            </strong>
            <pre>{JSON.stringify(result.body, null, 2)}</pre>
            {result.status === 201 && (
              <button className="btn" onClick={inbox}>
                View inbox <ArrowRight />
              </button>
            )}
          </>
        ) : (
          <p>Send a request to inspect the status and response body.</p>
        )}
      </section>
    </div>
  );
}
