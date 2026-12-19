import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Database,
  FileUp,
  KeyRound,
  Lock,
  ShieldCheck,
  Terminal,
  Webhook,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { PLAN_LIST } from "@formsy/shared";
import { Badge, Button, CodeBlock } from "../components/ui/primitives";
import { PublicFooter, PublicHeader } from "../components/ui/public-chrome";

type PreviewTab = "schema" | "html" | "proxy" | "response";

const PREVIEW_TABS: Record<PreviewTab, { label: string; filename: string; code: string }> = {
  schema: {
    label: "Schema",
    filename: "schema.json",
    code: `{
  "validationMode": "strict",
  "allowedOrigins": ["https://acme.dev"],
  "fields": [
    { "key": "name", "type": "text", "required": true },
    { "key": "email", "type": "email", "required": true },
    { "key": "phone", "type": "phone", "sensitive": true },
    {
      "key": "brief",
      "type": "file",
      "constraints": { "maxFileBytes": 5242880 }
    }
  ]
}`,
  },
  html: {
    label: "HTML <form>",
    filename: "contact.html",
    code: `<form action="https://api.formsy.dev/v1/f/a9k2Lm8xQp3z" method="POST" enctype="multipart/form-data">
  <input type="text" name="name" required />
  <input type="email" name="email" required />
  <input type="tel" name="phone" />
  <input type="file" name="brief" accept="application/pdf" />
  <input type="text" name="_gotcha" style="display:none" tabindex="-1" />
  <button type="submit">Send inquiry</button>
</form>`,
  },
  proxy: {
    label: "Server .env Proxy",
    filename: "app/api/contact/route.ts",
    code: `export async function POST(req: Request) {
  const res = await fetch(process.env.FORMSY_ENDPOINT!, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": \`Bearer \${process.env.FORMSY_SECRET_KEY}\`,
    },
    body: JSON.stringify(await req.json()),
  });

  return new Response(await res.text(), { status: res.status });
}`,
  },
  response: {
    label: "Responses",
    filename: "response.json",
    code: `{
  "ok_200": {
    "id": "8e4f91a2-7c0d-4b22-91f4-d35e67c9b810",
    "status": "accepted",
    "createdAt": "2026-12-19T18:10:00.000Z"
  },
  "error_422": {
    "error": {
      "code": "VALIDATION_FAILED",
      "fieldErrors": {
        "email": ["Must be a valid email address"],
        "extra": ["Unknown field in strict mode"]
      }
    }
  }
}`,
  },
};

const CAPABILITIES = [
  {
    icon: Terminal,
    title: "Typed Schema Compiler",
    description:
      "Compile versioned form fields dynamically to Zod with Strict, Strip, or Passthrough modes. Edits never corrupt historic submissions.",
  },
  {
    icon: KeyRound,
    title: "Dual-Mode Ingestion Auth",
    description:
      "Use publishable browser endpoints locked to Allowed Origins, or proxy through your backend using SHA-256 hashed fms_sk_live_* secret keys.",
  },
  {
    icon: ShieldCheck,
    title: "Layered Anti-Bot Engine",
    description:
      "Honeypot traps, heuristic spam scoring, and pluggable Turnstile / reCAPTCHA / hCaptcha keys route bots to a silent Spam Quarantine tab.",
  },
  {
    icon: Lock,
    title: "AES-256-GCM Sensitive Fields",
    description:
      "Mark any field sensitive to encrypt it at rest before Postgres persistence. Reveal decrypted values only inside the owner session.",
  },
  {
    icon: FileUp,
    title: "Magic-Byte Verified R2 Uploads",
    description:
      "Validate real file signatures against allowlists, block disguised executables, store privately in R2, and serve via expiring signed tokens.",
  },
  {
    icon: BellRing,
    title: "Quiet Owner Email Digests",
    description:
      "Zero auto-responders to form submitters. Burst-proof cooldown coalescing batches flood traffic into one clean summary email via Resend.",
  },
  {
    icon: Webhook,
    title: "SSRF-Safe HMAC Webhooks",
    description:
      "Private IP ranges and metadata hosts are blocked before dispatch. Every request is signed with timestamped HMAC-SHA256 and retried via Cron outbox.",
  },
  {
    icon: Zap,
    title: "Edge Sliding-Window Rate Limits",
    description:
      "Upstash Redis limits per-IP and per-form bursts at the Cloudflare edge with standard RateLimit-* and Retry-After headers.",
  },
  {
    icon: Database,
    title: "GIN-Indexed Data Dashboard",
    description:
      "Query, filter JSONB fields, bulk triage, inspect validation rejection logs, replay webhooks, and export formula-safe CSV or JSON.",
  },
];

export function LandingPage() {
  const [activeTab, setActiveTab] = useState<PreviewTab>("schema");
  const current = PREVIEW_TABS[activeTab];

  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-950">
      <PublicHeader />

      <main>
        <section className="grid-backdrop relative border-b border-zinc-200/80">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-6">
                <Badge tone="neutral" className="mb-5 bg-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Cloudflare Workers · Neon Postgres · R2
                </Badge>
                <h1 className="text-4xl font-semibold tracking-tight text-zinc-950 sm:text-5xl lg:leading-[1.08]">
                  Define a schema.
                  <br />
                  Get a hardened form backend.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-600">
                  Stop rewriting form API routes, spam filters, file storage, and webhook retries.
                  Model fields once, drop the endpoint or secret key into your app, and inspect every
                  submission in a fast developer dashboard.
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link to="/signup">
                    <Button size="lg">
                      Start for free
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link to="/docs">
                    <Button variant="secondary" size="lg">
                      Read quickstart
                    </Button>
                  </Link>
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-500">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Strict Zod validation
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Zero submitter email spam
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Hard-cap billing via Dodo
                  </span>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-6">
                <div className="max-w-full overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between overflow-x-auto border-b border-zinc-200 bg-zinc-50 px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(PREVIEW_TABS) as PreviewTab[]).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setActiveTab(tab)}
                          className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            activeTab === tab
                              ? "bg-zinc-950 text-white"
                              : "text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-950"
                          }`}
                        >
                          {PREVIEW_TABS[tab].label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="min-w-0 p-3">
                    <CodeBlock code={current.code} filename={current.filename} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl">
              Built like real ingestion infrastructure
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base">
              Every step between an untrusted HTTP POST and your dashboard is validated, rate
              limited, sanitized, encrypted, and logged.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-300"
                >
                  <div className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-900">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-950">{item.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="border-y border-zinc-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-zinc-950">
                  Predictable hard-cap pricing
                </h2>
                <p className="mt-2 text-sm text-zinc-600">
                  No surprise overage bills. We notify you at 80% and 100%, then return HTTP 429
                  until reset or upgrade.
                </p>
              </div>
              <Link to="/pricing">
                <Button variant="secondary" size="sm">
                  Compare full matrix
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {PLAN_LIST.map((plan) => (
                <div
                  key={plan.tier}
                  className={`flex flex-col justify-between rounded-xl border p-6 ${
                    plan.tier === "pro"
                      ? "border-zinc-950 bg-zinc-950 text-white"
                      : "border-zinc-200 bg-[#fafafa] text-zinc-950"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{plan.name}</span>
                      {plan.tier === "pro" && (
                        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white">
                          Popular
                        </span>
                      )}
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="tabular-nums text-3xl font-semibold">
                        ${plan.monthlyPriceUsd}
                      </span>
                      <span
                        className={`text-xs ${
                          plan.tier === "pro" ? "text-zinc-400" : "text-zinc-500"
                        }`}
                      >
                        / month
                      </span>
                    </div>
                    <p
                      className={`mt-2 text-xs ${
                        plan.tier === "pro" ? "text-zinc-300" : "text-zinc-600"
                      }`}
                    >
                      {plan.monthlySubmissions.toLocaleString()} clean submissions / month
                    </p>
                  </div>
                  <Link to="/signup" className="mt-6">
                    <Button
                      variant={plan.tier === "pro" ? "secondary" : "primary"}
                      className="w-full"
                      size="sm"
                    >
                      {plan.monthlyPriceUsd === 0 ? "Create free account" : `Choose ${plan.name}`}
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-zinc-200 bg-white p-8 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
                Ready to wire your first form endpoint?
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Create a free account, define your schema, and send a live test payload from the
                built-in playground in under two minutes.
              </p>
            </div>
            <Link to="/signup">
              <Button size="lg">
                Launch dashboard
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
