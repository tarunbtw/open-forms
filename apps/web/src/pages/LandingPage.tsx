import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  FileCode2,
  Inbox,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PLAN_LIST } from "@formsy/shared";
import { Button, CodeBlock } from "../components/ui/primitives";
import { PublicFooter, PublicHeader } from "../components/ui/public-chrome";
import {
  BoltSticker,
  BubbleSmileSticker,
  CheckSealSticker,
  CodeTagsSticker,
  CursorSticker,
  EyesPillSticker,
  FlameSticker,
  GlobeEyeSticker,
  SearchOrbSticker,
  ShieldHeartSticker,
} from "../components/ui/stickers";
import { useTheme } from "../lib/theme";

type MetricId = "clean" | "spam" | "passRate" | "latency" | "storage";

interface MetricConfig {
  id: MetricId;
  label: string;
  compact: string;
  total: string;
  subtitle: string;
  series: Array<{ day: string; value: number }>;
}

const PREVIEW_METRICS: readonly MetricConfig[] = [
  {
    id: "clean",
    label: "Clean submissions",
    compact: "4.3k",
    total: "4,318",
    subtitle: "Accepted across all active forms",
    series: [
      { day: "Mon", value: 490 },
      { day: "Tue", value: 620 },
      { day: "Wed", value: 580 },
      { day: "Thu", value: 740 },
      { day: "Fri", value: 690 },
      { day: "Sat", value: 540 },
      { day: "Sun", value: 658 },
    ],
  },
  {
    id: "spam",
    label: "Spam blocked",
    compact: "1.1k",
    total: "1,134",
    subtitle: "Silently quarantined (zero quota used)",
    series: [
      { day: "Mon", value: 140 },
      { day: "Tue", value: 185 },
      { day: "Wed", value: 132 },
      { day: "Thu", value: 210 },
      { day: "Fri", value: 164 },
      { day: "Sat", value: 148 },
      { day: "Sun", value: 155 },
    ],
  },
  {
    id: "passRate",
    label: "Pass rate",
    compact: "98.4%",
    total: "98.4%",
    subtitle: "Valid schema requests accepted cleanly",
    series: [
      { day: "Mon", value: 97.6 },
      { day: "Tue", value: 98.1 },
      { day: "Wed", value: 98.4 },
      { day: "Thu", value: 98.9 },
      { day: "Fri", value: 98.2 },
      { day: "Sat", value: 98.5 },
      { day: "Sun", value: 98.4 },
    ],
  },
  {
    id: "latency",
    label: "Edge latency",
    compact: "38ms",
    total: "38ms",
    subtitle: "Median Cloudflare Worker ingestion time",
    series: [
      { day: "Mon", value: 42 },
      { day: "Tue", value: 39 },
      { day: "Wed", value: 37 },
      { day: "Thu", value: 35 },
      { day: "Fri", value: 40 },
      { day: "Sat", value: 36 },
      { day: "Sun", value: 38 },
    ],
  },
  {
    id: "storage",
    label: "R2 storage",
    compact: "412 MB",
    total: "412 MB",
    subtitle: "Magic-byte verified private attachments",
    series: [
      { day: "Mon", value: 320 },
      { day: "Tue", value: 342 },
      { day: "Wed", value: 358 },
      { day: "Thu", value: 376 },
      { day: "Fri", value: 390 },
      { day: "Sat", value: 402 },
      { day: "Sun", value: 412 },
    ],
  },
];

const FORMS_BREAKDOWN = [
  { label: "Contact sales", count: 1842, pct: 100 },
  { label: "Product waitlist", count: 1290, pct: 70 },
  { label: "Support intake", count: 786, pct: 43 },
  { label: "Partner inquiry", count: 400, pct: 22 },
];

const ORIGINS_BREAKDOWN = [
  { label: "https://acme.dev", count: 2310, pct: 100 },
  { label: "https://docs.acme.dev", count: 1120, pct: 49 },
  { label: "Server proxy (fms_sk_*)", count: 642, pct: 28 },
  { label: "https://staging.acme.dev", count: 246, pct: 11 },
];

const SECURITY_BREAKDOWN = [
  { label: "Honeypot trap hits", count: 618, pct: 100 },
  { label: "Disposable email domain", count: 284, pct: 46 },
  { label: "Excessive link density", count: 152, pct: 25 },
  { label: "CAPTCHA rejected", count: 80, pct: 13 },
];

const COMPARISON_ROWS = [
  { label: "Typed schema compiler (strict / strip / passthrough)", formsy: true, diy: false, legacy: false },
  { label: "Dual-mode auth (Allowed Origins + fms_sk_* secret keys)", formsy: true, diy: false, legacy: false },
  { label: "AES-256-GCM field-level encryption at rest", formsy: true, diy: false, legacy: false },
  { label: "Magic-byte verified private R2 file uploads", formsy: true, diy: false, legacy: true },
  { label: "Burst-proof owner email digests (zero submitter spam)", formsy: true, diy: false, legacy: false },
  { label: "SSRF-safe HMAC webhooks with Cron retries & replay", formsy: true, diy: false, legacy: true },
  { label: "Rejection Debugger logging 400 / 403 / 422 / 429", formsy: true, diy: false, legacy: false },
];

const HOW_IT_WORKS_STEPS = [
  {
    id: "define",
    title: "Define your typed schema",
    description:
      "Declare required fields, regexes, selects, file rules, and sensitive encryption flags once. Every edit creates an immutable schema version.",
    filename: "schema.json",
    code: `{
  "validationMode": "strict",
  "allowedOrigins": ["https://acme.dev"],
  "fields": [
    { "key": "name", "type": "text", "required": true },
    { "key": "email", "type": "email", "required": true },
    { "key": "phone", "type": "phone", "sensitive": true },
    { "key": "brief", "type": "file" }
  ]
}`,
  },
  {
    id: "wire",
    title: "Drop the endpoint or .env key in your app",
    description:
      "Post directly from HTML or React using Allowed Origins, or proxy through your server with a SHA-256 hashed fms_sk_live_* secret key.",
    filename: "submit.ts",
    code: `const res = await fetch(import.meta.env.VITE_FORMSY_ENDPOINT, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Formsy-Publishable-Key": import.meta.env.VITE_FORMSY_PUBLISHABLE_KEY,
  },
  body: JSON.stringify({ name, email, phone }),
});`,
  },
  {
    id: "defend",
    title: "Block bots and encrypt sensitive data",
    description:
      "Honeypots, spam heuristics, and Turnstile/reCAPTCHA/hCaptcha screen every payload while AES-256-GCM seals sensitive values before Postgres write.",
    filename: "pipeline.log",
    code: `POST /v1/f/a9k2Lm8xQp3z
  1. edge_ratelimit   PASS  (9/10 remaining)
  2. origin_allowlist PASS  https://acme.dev
  3. antibot_gate     PASS  score=0 honeypot=empty
  4. zod_strict       PASS  schema_v3
  5. aes_256_gcm      SEALED phone`,
  },
  {
    id: "deliver",
    title: "Receive quiet digests & signed webhooks",
    description:
      "Floods coalesce into one owner summary email via Resend. Outbound webhooks carry timestamped HMAC signatures and automatic exponential retries.",
    filename: "webhook.http",
    code: `POST https://api.acme.dev/webhooks/formsy
X-Formsy-Event: submission.created
X-Formsy-Delivery-Id: dly_01jk8v9x
X-Formsy-Signature: t=1766169000,v1=9e4b2c...

{ "event": "submission.created", "form": "contact-sales" }`,
  },
];

const FAQS = [
  {
    q: "Do you ever send auto-responder emails to people filling out my forms?",
    a: "No. Formsy strictly notifies form owners and uses burst-proof cooldown coalescing or hourly/daily digests so high traffic never floods your inbox or turns your endpoint into a mail relay.",
  },
  {
    q: "What happens when I hit my monthly submission limit?",
    a: "Formsy uses strict hard caps. You get a one-time email notice at 80% and another at 100%, and subsequent submissions return HTTP 429 until the next cycle or an upgrade via Dodo Payments. Quarantined spam never counts against your quota.",
  },
  {
    q: "Can I use Formsy from both static sites and Next.js / server apps?",
    a: "Yes. Browser requests lock to your exact Allowed Origins list (plus optional publishable key), while server routes authenticate via Authorization: Bearer fms_sk_live_* from your .env file.",
  },
  {
    q: "How are uploaded files secured?",
    a: "Every attachment is checked by real magic bytes against your allowed MIME types, stored privately in Cloudflare R2, and downloaded exclusively via short-lived HMAC-signed URLs with Content-Disposition: attachment.",
  },
];

export function LandingPage() {
  const { resolved } = useTheme();
  const [selectedMetric, setSelectedMetric] = useState<MetricId>("clean");
  const [leftTab, setLeftTab] = useState<"forms" | "origins">("forms");
  const [rightTab, setRightTab] = useState<"security" | "origins">("security");
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [planIndex, setPlanIndex] = useState(1);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const metric = PREVIEW_METRICS.find((m) => m.id === selectedMetric) ?? PREVIEW_METRICS[0]!;
  const activeStep = HOW_IT_WORKS_STEPS[activeStepIndex] ?? HOW_IT_WORKS_STEPS[0]!;
  const selectedPlan = PLAN_LIST[planIndex] ?? PLAN_LIST[1]!;

  const chartColor = resolved === "dark" ? "#ff8b1a" : "#c53c00";

  const leftRows = leftTab === "forms" ? FORMS_BREAKDOWN : ORIGINS_BREAKDOWN;
  const rightRows = rightTab === "security" ? SECURITY_BREAKDOWN : ORIGINS_BREAKDOWN;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicHeader />

      <main className="mx-auto max-w-[1280px] px-5 sm:px-10">
        <section className="pb-14 pt-12 sm:pt-20">
          <h1 className="max-w-5xl text-[clamp(38px,5.8vw,74px)] font-semibold leading-[1.15] tracking-[-0.045em] text-foreground">
            Your{" "}
            <span className="inline-flex align-middle -translate-y-1">
              <GlobeEyeSticker className="h-[0.85em] w-[0.85em]" />
            </span>{" "}
            schemas,{" "}
            <span className="inline-flex align-middle -translate-y-0.5">
              <CursorSticker className="h-[0.75em] w-[0.75em]" />
            </span>{" "}
            forms and{" "}
            <span className="inline-flex align-middle -translate-y-0.5">
              <ShieldHeartSticker className="h-[0.82em] w-[0.82em]" />
            </span>{" "}
            submissions, clear at{" "}
            <span className="inline-flex align-middle -translate-y-0.5">
              <EyesPillSticker className="h-[0.68em] w-auto" />
            </span>{" "}
            a glance.
          </h1>

          <div className="mt-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <p className="max-w-md text-[15px] leading-relaxed text-muted-foreground sm:text-base">
              Schema-first form backend on the edge. Validate strictly, quarantine bots silently,
              and inspect every payload in one calm workspace.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/signup">
                <Button size="lg">
                  Start collecting
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/demo">
                <Button variant="secondary" size="lg">
                  Explore the demo
                  <Play className="h-3.5 w-3.5 fill-current" />
                </Button>
              </Link>
            </div>
          </div>
        </section>

        <section className="pb-24">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="font-bold text-foreground">Try it</span>
              <span className="text-muted-foreground">
                Choose a metric in the deck below to change the chart.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMetric("clean")}
              className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          <div className="tray-shell min-w-0">
            <div className="tray-inner min-w-0 overflow-hidden p-5 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-lg font-bold tracking-[-0.03em] text-foreground">
                    Formsy
                  </span>
                  <span className="h-4 w-px bg-border" />
                  <span className="text-xs font-medium text-muted-foreground">Public demo</span>
                </div>
                <Link
                  to="/demo"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                >
                  Open live demo
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-3xl font-bold tracking-[-0.03em] text-foreground">
                    Overview
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">{metric.subtitle}</p>
                </div>
                <span className="btn-bevel inline-flex h-9 items-center gap-2 rounded-[26px] px-4 text-xs font-semibold">
                  Last 7 days
                </span>
              </div>

              <div className="mt-6">
                <p className="text-xs font-semibold text-muted-foreground">{metric.label}</p>
                <p className="tabular-nums mt-1 text-4xl font-bold tracking-[-0.03em] text-foreground sm:text-5xl">
                  {metric.total}
                </p>
              </div>

              <div className="mt-4 h-56 w-full min-w-0 sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metric.series} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="formsyPreviewGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={chartColor} stopOpacity={0.22} />
                        <stop offset="100%" stopColor={chartColor} stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis
                      dataKey="day"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--deck-bg)",
                        color: "var(--deck-fg)",
                        border: "1px solid rgba(255,255,255,0.14)",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke={chartColor}
                      strokeWidth={2.5}
                      fill="url(#formsyPreviewGrad)"
                      activeDot={{ r: 5, fill: chartColor, stroke: "var(--card)", strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-10 grid gap-10 md:grid-cols-2">
                <div className="min-w-0">
                  <div className="mb-4 flex items-center gap-5 border-b border-border">
                    <button
                      type="button"
                      onClick={() => setLeftTab("forms")}
                      className={`border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
                        leftTab === "forms"
                          ? "border-primary text-foreground"
                          : "border-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Forms
                    </button>
                    <button
                      type="button"
                      onClick={() => setLeftTab("origins")}
                      className={`border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
                        leftTab === "origins"
                          ? "border-primary text-foreground"
                          : "border-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Origins
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {leftRows.map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-3">
                        <div className="relative flex h-9 min-w-0 flex-1 items-center overflow-hidden rounded-xl bg-muted/35 px-3">
                          <div
                            className="absolute inset-y-0 left-0 rounded-xl bg-muted transition-all duration-300"
                            style={{ width: `${row.pct}%` }}
                          />
                          <span className="relative truncate text-[13px] font-medium text-foreground">
                            {row.label}
                          </span>
                        </div>
                        <span className="tabular-nums shrink-0 text-[13px] font-semibold text-foreground">
                          {row.count.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="mb-4 flex items-center gap-5 border-b border-border">
                    <button
                      type="button"
                      onClick={() => setRightTab("security")}
                      className={`border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
                        rightTab === "security"
                          ? "border-primary text-foreground"
                          : "border-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Anti-bot
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightTab("origins")}
                      className={`border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
                        rightTab === "origins"
                          ? "border-primary text-foreground"
                          : "border-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Sources
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {rightRows.map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-3">
                        <div className="relative flex h-9 min-w-0 flex-1 items-center overflow-hidden rounded-xl bg-muted/35 px-3">
                          <div
                            className="absolute inset-y-0 left-0 rounded-xl bg-muted transition-all duration-300"
                            style={{ width: `${row.pct}%` }}
                          />
                          <span className="relative truncate text-[13px] font-medium text-foreground">
                            {row.label}
                          </span>
                        </div>
                        <span className="tabular-nums shrink-0 text-[13px] font-semibold text-foreground">
                          {row.count.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-10 flex flex-col items-center gap-3">
                <div className="floating-deck flex w-full max-w-3xl gap-1 overflow-x-auto rounded-[22px] p-1.5">
                  {PREVIEW_METRICS.map((m) => {
                    const active = m.id === selectedMetric;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMetric(m.id)}
                        className={`min-w-[116px] flex-1 rounded-[16px] px-3.5 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/60 ${
                          active ? "bg-white/14" : "hover:bg-white/8"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/70">
                          <span className="truncate">{m.label}</span>
                          {active && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                          )}
                        </div>
                        <div className="tabular-nums mt-0.5 text-base font-bold text-white">
                          {m.compact}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="floating-deck inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1.5">
                  <span className="inline-flex h-10 items-center gap-2 rounded-[26px] bg-primary px-4 text-xs font-bold text-primary-foreground">
                    <Activity className="h-3.5 w-3.5" />
                    Overview
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white/70">
                    <Inbox className="h-4 w-4" />
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white/70">
                    <FileCode2 className="h-4 w-4" />
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white/70">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white/70">
                    <Webhook className="h-4 w-4" />
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white/70">
                    <KeyRound className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Illustrative data. Explore every screen in the live demo.
          </p>
        </section>

        <section className="py-20">
          <p className="text-sm font-semibold text-landing-ink">
            Less boilerplate. More signal.
          </p>
          <h2 className="mt-2 text-[clamp(30px,3.8vw,44px)] font-semibold leading-[1.1] tracking-[-0.04em] text-foreground">
            The useful bits. Without the noise.
          </h2>
          <p className="mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
            Every form endpoint ships hardened out of the box—no DIY glue code, no bloated dashboard.
          </p>

          <div className="mt-14 grid gap-12 md:grid-cols-3">
            <div className="sticker-card">
              <div className="relative flex h-32 items-center justify-center">
                <FlameSticker className="sticker-orbit-left absolute left-8 bottom-3 h-9 w-9 -rotate-12" />
                <GlobeEyeSticker className="sticker-main h-20 w-20" />
                <div className="sticker-orbit-right absolute right-10 top-2 rounded-lg border-2 border-[#242320] bg-card px-2 py-1 text-[10px] font-bold shadow-xs">
                  strict
                </div>
              </div>
              <h3 className="mt-2 text-lg font-bold tracking-[-0.02em] text-foreground">
                Your submissions, validated.
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Compile typed schemas dynamically to Zod. Reject unknown keys, coerce form data,
                and log exact 422 field errors automatically.
              </p>
            </div>

            <div className="sticker-card">
              <div className="relative flex h-32 items-center justify-center">
                <CursorSticker className="sticker-orbit-left absolute left-10 bottom-3 h-9 w-9 -rotate-6" />
                <BubbleSmileSticker className="sticker-main h-20 w-auto" />
                <SearchOrbSticker className="sticker-orbit-right absolute right-10 top-3 h-8 w-8 rotate-12" />
              </div>
              <h3 className="mt-2 text-lg font-bold tracking-[-0.02em] text-foreground">
                Quiet owner alerts.
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Zero auto-responders to form submitters. Burst traffic folds cleanly into one
                cooldown or daily summary email via Resend.
              </p>
            </div>

            <div className="sticker-card">
              <div className="relative flex h-32 items-center justify-center">
                <BoltSticker className="sticker-orbit-left absolute left-10 bottom-3 h-9 w-9 -rotate-12" />
                <CodeTagsSticker className="sticker-main h-16 w-auto" />
                <CheckSealSticker className="sticker-orbit-right absolute right-10 top-2 h-9 w-9 rotate-6" />
              </div>
              <h3 className="mt-2 text-lg font-bold tracking-[-0.02em] text-foreground">
                One endpoint. Real security.
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Allowed Origins, SHA-256 secret keys, AES-256-GCM sensitive fields, SSRF-safe HMAC
                webhooks, and magic-byte R2 uploads included.
              </p>
            </div>
          </div>
        </section>

        <section className="py-20">
          <p className="text-sm font-semibold text-landing-ink">Comparison</p>
          <h2 className="mt-2 text-[clamp(30px,3.8vw,44px)] font-semibold leading-[1.1] tracking-[-0.04em] text-foreground">
            One backend. Not five services.
          </h2>

          <div className="mt-10 flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground sm:hidden">
              Swipe table to compare →
            </span>
          </div>
          <div className="mt-2 overflow-x-auto sm:mt-8">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-4 pr-4">Capability</th>
                  <th className="rounded-t-2xl bg-landing-tint px-5 py-4 text-center text-foreground">
                    Formsy
                  </th>
                  <th className="px-4 py-4 text-center">DIY route</th>
                  <th className="px-4 py-4 text-center">Legacy tools</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-[13.5px]">
                {COMPARISON_ROWS.map((row, idx) => {
                  const isLast = idx === COMPARISON_ROWS.length - 1;
                  return (
                    <tr key={row.label}>
                      <td className="py-4 pr-4 font-medium text-foreground">{row.label}</td>
                      <td
                        className={`bg-landing-tint px-5 py-4 text-center ${
                          isLast ? "rounded-b-2xl" : ""
                        }`}
                      >
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background">
                          <Check className="h-3.5 w-3.5 stroke-[2.8]" />
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center text-muted-foreground">
                        {row.diy ? "✓" : "—"}
                      </td>
                      <td className="px-4 py-4 text-center text-muted-foreground">
                        {row.legacy ? "✓" : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="py-20">
          <p className="text-sm font-semibold text-landing-ink">How it works</p>
          <h2 className="mt-2 text-[clamp(30px,3.8vw,44px)] font-semibold leading-[1.1] tracking-[-0.04em] text-foreground">
            From schema to inbox in minutes.
          </h2>

          <div className="mt-10 grid items-start gap-8 lg:grid-cols-12">
            <div className="divide-y divide-border border-y border-border lg:col-span-5">
              {HOW_IT_WORKS_STEPS.map((step, idx) => {
                const active = idx === activeStepIndex;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setActiveStepIndex(idx)}
                    className="w-full py-5 text-left transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span
                        className={`text-base font-bold tracking-[-0.02em] ${
                          active ? "text-foreground" : "text-muted-foreground"
                        }`}
                      >
                        {step.title}
                      </span>
                    </div>
                    {active && (
                      <p className="mt-2.5 pl-9 text-sm leading-relaxed text-muted-foreground">
                        {step.description}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="min-w-0 lg:col-span-7">
              <CodeBlock filename={activeStep.filename} code={activeStep.code} />
            </div>
          </div>
        </section>

        <section className="py-20">
          <div className="grid items-start gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="text-sm font-semibold text-landing-ink">Pricing</p>
              <h2 className="mt-2 text-[clamp(30px,3.8vw,44px)] font-semibold leading-[1.1] tracking-[-0.04em] text-foreground">
                Pay for volume.
                <br />
                Not for seats.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
                Every tier includes the full ingestion engine, AES-256-GCM encryption, spam
                quarantine, and quiet owner email digests. Hard caps keep billing predictable.
              </p>

              <div className="mt-8">
                <p className="mb-3 text-xs font-semibold text-landing-ink">
                  Monthly clean submissions
                </p>
                <div className="grid grid-cols-3 gap-1.5 rounded-[22px] border border-border bg-muted p-1.5">
                  {PLAN_LIST.map((plan, idx) => {
                    const active = idx === planIndex;
                    return (
                      <button
                        key={plan.tier}
                        type="button"
                        onClick={() => setPlanIndex(idx)}
                        className={`rounded-[16px] px-3 py-2.5 text-center transition-all ${
                          active
                            ? "bg-card text-foreground shadow-sm border border-border"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <div className="tabular-nums text-sm font-bold">
                          {plan.monthlySubmissions >= 1000
                            ? `${plan.monthlySubmissions / 1000}K`
                            : plan.monthlySubmissions}
                        </div>
                        <div className="text-[11px] opacity-75">{plan.name}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="tray-shell lg:col-span-6">
              <div className="tray-inner p-7 sm:p-8">
                <div className="flex items-baseline gap-1.5">
                  <span className="tabular-nums text-5xl font-bold tracking-[-0.04em] text-foreground">
                    ${selectedPlan.monthlyPriceUsd}
                  </span>
                  <span className="text-sm text-muted-foreground">/ month</span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {selectedPlan.monthlySubmissions.toLocaleString()} clean submissions per month
                  (strict hard cap).
                </p>

                <Link to="/signup" className="mt-6 block">
                  <Button className="w-full" size="lg">
                    {selectedPlan.monthlyPriceUsd === 0
                      ? "Start free"
                      : `Upgrade to ${selectedPlan.name}`}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>

                <ul className="mt-6 space-y-2.5 border-t border-border pt-6 text-sm text-foreground">
                  {selectedPlan.features.slice(0, 5).map((feat) => (
                    <li key={feat} className="flex items-center gap-2.5">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="py-20">
          <h2 className="text-2xl font-semibold tracking-[-0.03em] text-foreground sm:text-3xl">
            A few useful answers.
          </h2>
          <div className="mt-6 divide-y divide-border border-y border-border">
            {FAQS.map((faq, idx) => {
              const open = openFaq === idx;
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left text-[15px] font-semibold text-foreground"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                        open ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {open && (
                    <p className="pb-5 pr-8 text-sm leading-relaxed text-muted-foreground">
                      {faq.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
