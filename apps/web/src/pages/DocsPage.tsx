import { CodeBlock } from "../components/ui/primitives";
import { PublicFooter, PublicHeader } from "../components/ui/public-chrome";
import {
  buildEnvSnippet,
  buildHtmlSnippet,
  buildReactFetchSnippet,
  buildServerProxySnippet,
  WEBHOOK_VERIFY_SNIPPET,
} from "../lib/snippets";

const SAMPLE_FIELDS = [
  { key: "name", label: "Full Name", type: "text" as const, required: true, sensitive: false },
  { key: "email", label: "Work Email", type: "email" as const, required: true, sensitive: false },
  { key: "message", label: "Message", type: "textarea" as const, required: true, sensitive: false },
];

const SECTIONS = [
  { id: "env", label: "Environment variables" },
  { id: "browser", label: "React / Vite fetch" },
  { id: "html", label: "Static HTML form" },
  { id: "proxy", label: "Server proxy (fms_sk_*)" },
  { id: "captcha", label: "Anti-bot & CAPTCHA" },
  { id: "webhooks", label: "Webhook verification" },
];

export function DocsPage() {
  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-950">
      <PublicHeader />
      <div className="mx-auto flex max-w-6xl gap-10 px-4 py-12 sm:px-6">
        <aside className="hidden w-52 shrink-0 lg:block">
          <div className="sticky top-20 space-y-1">
            <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Quickstart
            </p>
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="block rounded-md px-2 py-1.5 text-sm text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
              >
                {s.label}
              </a>
            ))}
          </div>
        </aside>

        <main className="min-w-0 flex-1 space-y-14">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Quickstart Documentation</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600">
              Formsy supports both direct browser posts locked to Allowed Origins and server-side
              proxy submissions authenticated with scoped secret keys.
            </p>
          </div>

          <section id="env" className="scroll-mt-20 space-y-3">
            <h2 className="text-lg font-semibold">1. Environment variables</h2>
            <p className="text-sm text-zinc-600">
              Copy your endpoint URL and publishable key for browser clients, or create a secret
              API key under <span className="font-mono text-xs text-zinc-900">Dashboard → API Keys</span>{" "}
              for backend proxies.
            </p>
            <CodeBlock
              filename=".env"
              code={buildEnvSnippet("your_public_id", "fms_pk_live_your_key")}
            />
          </section>

          <section id="browser" className="scroll-mt-20 space-y-3">
            <h2 className="text-lg font-semibold">2. React / Vite fetch submission</h2>
            <p className="text-sm text-zinc-600">
              Add your frontend origin (for example{" "}
              <span className="font-mono text-xs text-zinc-900">https://acme.dev</span> or{" "}
              <span className="font-mono text-xs text-zinc-900">http://localhost:5173</span>) to
              the form's Allowed Origins list. Unlisted origins are rejected with HTTP 403.
            </p>
            <CodeBlock
              filename="src/lib/submitForm.ts"
              code={buildReactFetchSnippet(
                "your_public_id",
                "fms_pk_live_your_key",
                SAMPLE_FIELDS
              )}
            />
          </section>

          <section id="html" className="scroll-mt-20 space-y-3">
            <h2 className="text-lg font-semibold">3. Static HTML form with honeypot</h2>
            <p className="text-sm text-zinc-600">
              Include the hidden honeypot input matching your form settings. Bots filling it get a
              silent 200 OK while the submission lands in Spam Quarantine without burning quota.
            </p>
            <CodeBlock
              filename="contact.html"
              code={buildHtmlSnippet("your_public_id", SAMPLE_FIELDS, "_gotcha")}
            />
          </section>

          <section id="proxy" className="scroll-mt-20 space-y-3">
            <h2 className="text-lg font-semibold">4. Server-to-server proxy mode</h2>
            <p className="text-sm text-zinc-600">
              Never expose <span className="font-mono text-xs text-zinc-900">fms_sk_live_*</span>{" "}
              in client bundles. Forward submissions from a backend route handler and pass{" "}
              <span className="font-mono text-xs text-zinc-900">X-Formsy-Visitor-Ip</span> so edge
              rate limiting and GDPR IP masking apply to the end visitor.
            </p>
            <CodeBlock
              filename="app/api/contact/route.ts"
              code={buildServerProxySnippet("your_public_id", SAMPLE_FIELDS)}
            />
          </section>

          <section id="captcha" className="scroll-mt-20 space-y-3">
            <h2 className="text-lg font-semibold">5. Passing CAPTCHA tokens</h2>
            <p className="text-sm text-zinc-600">
              When Turnstile, reCAPTCHA, or hCaptcha is enabled in Form Settings, include the token
              in either the standard form field (
              <span className="font-mono text-xs text-zinc-900">cf-turnstile-response</span>,{" "}
              <span className="font-mono text-xs text-zinc-900">g-recaptcha-response</span>,{" "}
              <span className="font-mono text-xs text-zinc-900">h-captcha-response</span>) or the{" "}
              <span className="font-mono text-xs text-zinc-900">X-Formsy-Captcha-Token</span>{" "}
              header.
            </p>
            <CodeBlock
              filename="headers.http"
              code={`POST /v1/f/your_public_id HTTP/1.1
Content-Type: application/json
X-Formsy-Captcha-Token: 0.turnstile-client-token-value`}
            />
          </section>

          <section id="webhooks" className="scroll-mt-20 space-y-3">
            <h2 className="text-lg font-semibold">6. Verify outbound HMAC webhooks</h2>
            <p className="text-sm text-zinc-600">
              Every outbound webhook includes{" "}
              <span className="font-mono text-xs text-zinc-900">X-Formsy-Signature</span> formatted
              as <span className="font-mono text-xs text-zinc-900">t=&lt;unix&gt;,v1=&lt;hmac&gt;</span>.
              Verify it against the exact raw request body before trusting the payload.
            </p>
            <CodeBlock filename="verify-webhook.ts" code={WEBHOOK_VERIFY_SNIPPET} />
          </section>
        </main>
      </div>
      <PublicFooter />
    </div>
  );
}
