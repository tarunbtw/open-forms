import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { API_BASE_URL } from "../lib/config";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, set] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      window.clearTimeout(timer.current);
      set(true);
      timer.current = window.setTimeout(() => set(false), 1700);
    } catch {
      toast.error("Select the text to copy it manually.");
    }
  }
  return (
    <button
      type="button"
      className="icon copy"
      aria-label={label}
      title={label}
      onClick={copy}
    >
      {copied ? <Check className="feedback" /> : <Copy />}
      <span role="status">{copied ? "Copied" : ""}</span>
    </button>
  );
}

export function Snippet({ code }: { code: string }) {
  return (
    <div className="snippet">
      <pre>
        <code>{code}</code>
      </pre>
      <CopyButton key={code} text={code} label="Copy example" />
    </div>
  );
}
const endpoint = API_BASE_URL + "/v1/f/YOUR_FORM_ID";
export function reactExample(
  url: string,
  fields = ['<input type="email" name="email" required />'],
) {
  return `import { OpenForm } from "@open-forms/react";

export function Signup() {
  return (
    <OpenForm endpoint="${url}">
      {({ status, error }) => status === "success" ? (
        <p role="status">Sent</p>
      ) : (
        <>
${fields.map((field) => "          " + field).join("\n")}
          <button disabled={status === "pending"}>Send</button>
          {error && <p role="alert">{error.message}</p>}
        </>
      )}
    </OpenForm>
  );
}`;
}
const samples = {
  HTML: `<form method="post"
  action="${endpoint}">
  <input type="email" name="email" required>
  <button>Join the waitlist</button>
</form>`,
  React: reactExample(endpoint),
  Fetch: `const url = "${endpoint}";
const response = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: "alex@example.com" })
});
console.log(await response.json());`,
  cURL: `curl -i '${endpoint}' \\
  --data-urlencode 'email=alex@example.com'`,
};
function highlight(code: string) {
  return code
    .split(/("[^"]*"|'[^']*'|<\/?[a-z]+|\b(?:const|await|fetch|curl)\b)/g)
    .map((part, i) =>
      i % 2 ? (
        <span key={i} className={/^["']/.test(part) ? "literal" : "syntax"}>
          {part}
        </span>
      ) : (
        part
      ),
    );
}

export function Examples({ color = false }: { color?: boolean }) {
  const [language, choose] = useState<keyof typeof samples>("HTML");
  return (
    <div className="examples">
      <div className="languages" role="group" aria-label="Example language">
        {(Object.keys(samples) as (keyof typeof samples)[]).map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={language === l}
            onClick={() => choose(l)}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="snippet">
        {language !== "HTML" && (
          <pre aria-hidden="true">
            <code>{color ? highlight(samples.HTML) : samples.HTML}</code>
          </pre>
        )}
        <pre key={"code-" + language} aria-hidden="false" tabIndex={0}>
          <code>
            {color ? highlight(samples[language]) : samples[language]}
          </code>
        </pre>
        <CopyButton
          key={language}
          text={samples[language]}
          label="Copy example"
        />
      </div>
    </div>
  );
}
