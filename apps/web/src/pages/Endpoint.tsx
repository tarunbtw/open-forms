import { useRef, useState } from "react";
import { ArrowRight, Send, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { Snippet } from "./LandingPage";
import type { Form, Field } from "../lib/forms";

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
  test?: (() => void) | undefined;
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
      'const key = crypto.randomUUID();\nconst send = () => fetch("' +
      url +
      '", {\n  method: "POST",\n  headers: { "Content-Type": "application/json", "Idempotency-Key": key },\n  body: JSON.stringify(' +
      payload.split("\n").join("\n  ") +
      ")\n});\nconst response = await send();\nconsole.log(await response.json());",
  };
  const [language, choose] = useState<keyof typeof samples>("HTML");
  return (
    <>
      <section className="panel">
        <h3>Form endpoint</h3>
        <p>
          Accepts JSON and URL-encoded forms while your local server is running.
          Use sample data only.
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
        <button className="btn primary" disabled={!test} onClick={test}>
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
          {language === "Fetch" && (
            <p>
              Call <code>send()</code> again with the same key to retry. Use a
              new key for each new submission. For HTTP 429, wait the number of
              seconds in <code>Retry-After</code>.
            </p>
          )}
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
  finish: () => void;
  inbox: () => void;
}) {
  const [result, set] = useState<{ status: number; body: unknown }>();
  const pending = useRef<{ url: string; raw: string; key: string } | null>(
    null,
  );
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
          if (busy) return;
          if (pending.current?.raw !== raw || pending.current.url !== url)
            pending.current = { url, raw, key: crypto.randomUUID() };
          const key = pending.current.key;
          wait(true);
          set(undefined);
          try {
            const response = await fetch(url, {
              credentials: "omit",
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Idempotency-Key": key,
              },
              body: raw,
            });
            const body = await response.json();
            if (
              response.ok ||
              (response.status >= 400 &&
                response.status < 500 &&
                response.status !== 429)
            )
              pending.current = null;
            set({ status: response.status, body });
            if (response.ok) finish();
          } catch {
            set({
              status: 0,
              body: {
                error: "Request failed. Check your local server.",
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
        <p>POST {new URL(url).pathname}</p>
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
