import { useRef, useState } from "react";
import { ArrowRight, Send } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Snippet, CopyButton, reactExample } from "./Examples";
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
function markup(f: Field, jsx = false) {
  let attrs = 'name="' + f.name + '"' + (f.required ? " required" : "");
  for (const k of ["min", "max"] as const)
    if (f[k] !== undefined)
      attrs +=
        " " +
        k +
        (f.type === "number" ? "" : jsx ? "Length" : "length") +
        (jsx ? "={" + f[k] + "}" : '="' + f[k] + '"');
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
    (jsx ? " />" : ">")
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
    React: reactExample(
      url,
      form.fields.map((field) => markup(field, true)),
    ),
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
        <p>Use this URL in React, HTML or a Fetch request.</p>
        <div className="address">
          <b>POST</b>
          <code>{url}</code>
          <CopyButton label="Copy endpoint" text={url} key={url} />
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
          {language === "React" && (
            <p>
              <a
                className="textlink"
                href="https://github.com/tarunbtw/open-forms/tree/main/packages/react"
              >
                Install the React package from source <ArrowRight />
              </a>
            </p>
          )}
          {language === "Fetch" && (
            <p>
              Retry with the same key.{" "}
              <Link className="textlink" to="/docs" hash="retries">
                Limits and retries <ArrowRight />
              </Link>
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
  const [values, fill] = useState<Record<string, string>>({});
  const samples = Object.fromEntries(
    form.fields.map((f) => [f.name, sample(f)]),
  );
  const [data, edit] = useState(() => JSON.stringify(samples, null, 2));
  function control(name: string) {
    return {
      name,
      value: Object.hasOwn(values, name) ? (values[name] ?? "") : "",
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >,
      ) => fill({ ...values, [name]: e.target.value }),
    };
  }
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
        <div className="split">
          <h3>Request</h3>
          <button
            type="button"
            disabled={busy}
            className="textlink fill-sample"
            onClick={() => {
              if (json) edit(JSON.stringify(samples, null, 2));
              else
                fill(
                  Object.fromEntries(
                    form.fields.map((f) => [f.name, String(samples[f.name])]),
                  ),
                );
              set(undefined);
            }}
          >
            Fill sample
          </button>
        </div>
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
                <textarea {...control(f.name)} />
              ) : f.type === "boolean" ? (
                <select {...control(f.name)}>
                  <option value="">Choose…</option>
                  <option>true</option>
                  <option>false</option>
                </select>
              ) : (
                <input
                  type={f.type === "date" ? "date" : "text"}
                  placeholder={String(sample(f))}
                  {...control(f.name)}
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
          <div className="feedback">
            <strong className={result.status === 201 ? "success" : "failure"}>
              {result.status === 201
                ? "201 Created"
                : result.status === 422
                  ? "422 Check your fields"
                  : result.status === 429
                    ? "429 Too many requests"
                    : result.status === 403
                      ? "403 Collection paused"
                      : result.status === 0
                        ? "Connection failed"
                        : result.status + " Request failed"}
            </strong>
            <pre>{JSON.stringify(result.body, null, 2)}</pre>
            {result.status === 201 && (
              <button className="btn" onClick={inbox}>
                View inbox <ArrowRight />
              </button>
            )}
          </div>
        ) : (
          <p>
            {busy ? "Sending request…" : "Valid tests appear in your inbox."}
          </p>
        )}
      </section>
    </div>
  );
}
