import { Link } from "@tanstack/react-router";
import {
  Activity,
  BookOpen,
  FileCode2,
  Inbox,
  KeyRound,
  Lock,
  MoreHorizontal,
  Search,
  ShieldCheck,
  Webhook,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Badge,
  CodeBlock,
  CommandPaletteModal,
  Logo,
  ThemeSegmentedToggle,
  type CommandItem,
} from "../components/ui/primitives";
import { useTheme } from "../lib/theme";

type DemoSection = "overview" | "submissions" | "schema" | "webhooks";

const DEMO_SERIES = [
  { label: "00:00", clean: 42, spam: 11 },
  { label: "04:00", clean: 38, spam: 15 },
  { label: "08:00", clean: 96, spam: 22 },
  { label: "12:00", clean: 148, spam: 34 },
  { label: "16:00", clean: 132, spam: 28 },
  { label: "20:00", clean: 109, spam: 19 },
];

const DEMO_SUBMISSIONS = [
  {
    id: "sub_91f2a",
    form: "Contact sales",
    status: "unread",
    name: "Maya Lin",
    email: "maya@northstar.io",
    origin: "https://acme.dev",
    message: "Looking to migrate 14 marketing forms onto Formsy Pro.",
    encrypted: ["phone"],
    time: "2m ago",
    spamScore: 0,
  },
  {
    id: "sub_88c04",
    form: "Product waitlist",
    status: "read",
    name: "Devon Brooks",
    email: "devon@fieldnotes.app",
    origin: "https://acme.dev/waitlist",
    message: "Please invite our engineering team to the beta.",
    encrypted: [],
    time: "18m ago",
    spamScore: 0,
  },
  {
    id: "sub_77b12",
    form: "Support intake",
    status: "unread",
    name: "Elena Novak",
    email: "elena@kinetix.co",
    origin: "Server proxy (fms_sk_*)",
    message: "Attached invoice brief for enterprise security review.",
    encrypted: ["phone"],
    time: "41m ago",
    spamScore: 0,
  },
  {
    id: "sub_61d9e",
    form: "Contact sales",
    status: "spam",
    name: "SEO Bot",
    email: "promo@mailinator.com",
    origin: "https://acme.dev",
    message: "Buy backlinks for guaranteed roi!",
    encrypted: [],
    time: "1h ago",
    spamScore: 95,
  },
];

const DEMO_SCHEMA = `{
  "validationMode": "strict",
  "allowedOrigins": ["https://acme.dev", "http://localhost:5173"],
  "honeypotField": "_gotcha",
  "emailNotifyMode": "instant_cooldown",
  "cooldownMinutes": 15,
  "fields": [
    { "key": "name", "label": "Full Name", "type": "text", "required": true },
    { "key": "email", "label": "Work Email", "type": "email", "required": true },
    { "key": "phone", "label": "Phone", "type": "phone", "sensitive": true },
    { "key": "message", "label": "Message", "type": "textarea", "required": true }
  ]
}`;

const DEMO_WEBHOOK_LOG = [
  { id: "dly_01", status: "succeeded", code: 200, latency: "142ms", endpoint: "https://api.acme.dev/hooks/formsy", time: "2m ago" },
  { id: "dly_02", status: "succeeded", code: 200, latency: "188ms", endpoint: "https://api.acme.dev/hooks/formsy", time: "18m ago" },
  { id: "dly_03", status: "failed", code: 502, latency: "1204ms", endpoint: "https://hooks.staging.acme.dev", time: "1h ago" },
];

export function DemoPage() {
  const { resolved } = useTheme();
  const [section, setSection] = useState<DemoSection>("overview");
  const [metric, setMetric] = useState<"clean" | "spam">("clean");
  const [cmdOpen, setCmdOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [selectedSub, setSelectedSub] = useState<(typeof DEMO_SUBMISSIONS)[number] | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const chartColor = resolved === "dark" ? "#ff8b1a" : "#c53c00";

  const commandItems: CommandItem[] = [
    { id: "overview", group: "Workspace", label: "Overview", icon: <Activity className="h-4 w-4" />, onSelect: () => setSection("overview") },
    { id: "submissions", group: "Workspace", label: "Submissions", icon: <Inbox className="h-4 w-4" />, onSelect: () => setSection("submissions") },
    { id: "schema", group: "Configuration", label: "Schema Builder", icon: <FileCode2 className="h-4 w-4" />, onSelect: () => setSection("schema") },
    { id: "webhooks", group: "Configuration", label: "Webhook Logs", icon: <Webhook className="h-4 w-4" />, onSelect: () => setSection("webhooks") },
  ];

  const dockItems: Array<{ id: DemoSection; label: string; icon: typeof Activity }> = [
    { id: "overview", label: "Overview", icon: Activity },
    { id: "submissions", label: "Submissions", icon: Inbox },
    { id: "schema", label: "Schema", icon: FileCode2 },
    { id: "webhooks", label: "Webhooks", icon: Webhook },
  ];

  return (
    <div className="min-h-screen bg-background pb-48 text-foreground">
      <header className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-3">
          <Link to="/">
            <Logo />
          </Link>
          <span className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-muted-foreground">Public demo</span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="hidden h-9 items-center gap-2.5 rounded-full px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search</span>
            <span className="font-mono text-[11px] opacity-70">⌘K</span>
          </button>
          <Link
            to="/docs"
            className="hidden h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Docs
          </Link>
          <div
            className="h-8 w-8 rounded-full border border-border"
            style={{
              background: "linear-gradient(135deg, #ffb96d 0%, #e84c25 100%)",
            }}
            title="Demo workspace"
          />
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-5 pt-6 sm:px-8">
        {section === "overview" && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-4xl font-bold tracking-[-0.035em]">Overview</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your form ingestion pipeline at a glance.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <ThemeSegmentedToggle />
                <span className="btn-bevel inline-flex h-9 items-center rounded-[26px] px-4 text-xs font-semibold">
                  Last 24 hours
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {metric === "clean" ? "Clean submissions" : "Spam quarantined"}
              </p>
              <p className="tabular-nums mt-1 text-5xl font-bold tracking-[-0.04em]">
                {metric === "clean" ? "565" : "129"}
              </p>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={DEMO_SERIES} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="demoAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartColor} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={chartColor} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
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
                    dataKey={metric}
                    stroke={chartColor}
                    strokeWidth={2.5}
                    fill="url(#demoAreaGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="grid gap-10 border-t border-border pt-8 md:grid-cols-2">
              <div>
                <h2 className="mb-4 text-sm font-bold">Top Forms</h2>
                <div className="space-y-2.5">
                  {[
                    { name: "Contact sales", count: 294, pct: 100 },
                    { name: "Product waitlist", count: 162, pct: 55 },
                    { name: "Support intake", count: 109, pct: 37 },
                  ].map((item) => (
                    <div key={item.name} className="flex items-center justify-between gap-3">
                      <div className="relative flex h-9 flex-1 items-center overflow-hidden rounded-xl bg-muted/35 px-3">
                        <div
                          className="absolute inset-y-0 left-0 rounded-xl bg-muted"
                          style={{ width: `${item.pct}%` }}
                        />
                        <span className="relative text-[13px] font-medium">{item.name}</span>
                      </div>
                      <span className="tabular-nums text-[13px] font-semibold">{item.count}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h2 className="mb-4 text-sm font-bold">Anti-Bot Reasons</h2>
                <div className="space-y-2.5">
                  {[
                    { name: "Honeypot trap", count: 74, pct: 100 },
                    { name: "Disposable email", count: 38, pct: 51 },
                    { name: "Excessive links", count: 17, pct: 23 },
                  ].map((item) => (
                    <div key={item.name} className="flex items-center justify-between gap-3">
                      <div className="relative flex h-9 flex-1 items-center overflow-hidden rounded-xl bg-muted/35 px-3">
                        <div
                          className="absolute inset-y-0 left-0 rounded-xl bg-muted"
                          style={{ width: `${item.pct}%` }}
                        />
                        <span className="relative text-[13px] font-medium">{item.name}</span>
                      </div>
                      <span className="tabular-nums text-[13px] font-semibold">{item.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {section === "submissions" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-4xl font-bold tracking-[-0.035em]">Submissions</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Click any row to inspect encrypted fields and request metadata.
              </p>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-border bg-card">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Form</th>
                    <th className="px-4 py-3">Sender</th>
                    <th className="px-4 py-3">Origin</th>
                    <th className="px-4 py-3">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[13px]">
                  {DEMO_SUBMISSIONS.map((sub) => (
                    <tr
                      key={sub.id}
                      onClick={() => setSelectedSub(sub)}
                      className="cursor-pointer transition-colors hover:bg-muted/50"
                    >
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            sub.status === "spam"
                              ? "danger"
                              : sub.status === "unread"
                                ? "primary"
                                : "neutral"
                          }
                        >
                          {sub.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-semibold">{sub.form}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{sub.name}</div>
                        <div className="text-xs text-muted-foreground">{sub.email}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {sub.origin}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{sub.time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === "schema" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-4xl font-bold tracking-[-0.035em]">Schema</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Active version v3 compiled strictly with Zod.
              </p>
            </div>
            <CodeBlock filename="contact-sales.schema.json" code={DEMO_SCHEMA} />
          </div>
        )}

        {section === "webhooks" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-4xl font-bold tracking-[-0.035em]">Webhooks</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                SSRF-safe HMAC deliveries with automatic Cron retries.
              </p>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-border bg-card">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">HTTP</th>
                    <th className="px-4 py-3">Endpoint</th>
                    <th className="px-4 py-3">Latency</th>
                    <th className="px-4 py-3">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[13px]">
                  {DEMO_WEBHOOK_LOG.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3">
                        <Badge tone={log.status === "succeeded" ? "success" : "danger"}>
                          {log.status}
                        </Badge>
                      </td>
                      <td className="tabular-nums px-4 py-3 font-mono">{log.code}</td>
                      <td className="px-4 py-3 font-mono text-xs">{log.endpoint}</td>
                      <td className="tabular-nums px-4 py-3 font-mono text-xs">{log.latency}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{log.time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      <div className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-col items-center gap-2.5">
        {section === "overview" && (
          <div className="floating-deck flex w-full max-w-sm gap-1 rounded-[22px] p-1.5">
            <button
              type="button"
              onClick={() => setMetric("clean")}
              className={`flex-1 rounded-[16px] px-3 py-2 text-left transition-colors ${
                metric === "clean" ? "bg-white/15" : "hover:bg-white/8"
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] text-white/70">
                Clean
                {metric === "clean" && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
              </div>
              <div className="tabular-nums text-base font-bold text-white">565</div>
            </button>
            <button
              type="button"
              onClick={() => setMetric("spam")}
              className={`flex-1 rounded-[16px] px-3 py-2 text-left transition-colors ${
                metric === "spam" ? "bg-white/15" : "hover:bg-white/8"
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] text-white/70">
                Spam blocked
                {metric === "spam" && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
              </div>
              <div className="tabular-nums text-base font-bold text-white">129</div>
            </button>
          </div>
        )}

        <div className="relative">
          {moreOpen && (
            <div className="floating-deck absolute bottom-14 right-0 w-48 rounded-2xl p-2">
              <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/50">
                Quick Links
              </p>
              <Link
                to="/signup"
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Create real account
              </Link>
              <Link
                to="/docs"
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Security docs
              </Link>
            </div>
          )}

          <nav className="floating-deck inline-flex items-center gap-1 rounded-full p-1.5">
            {dockItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMoreOpen(false);
                  }}
                  className={
                    active
                      ? "inline-flex h-10 items-center gap-2 rounded-[26px] bg-primary px-4 text-xs font-bold text-primary-foreground transition-all"
                      : "inline-flex h-10 w-10 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                  }
                  title={item.label}
                  aria-label={item.label}
                >
                  <Icon className="h-4 w-4" />
                  {active && <span>{item.label}</span>}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="More options"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </nav>
        </div>
      </div>

      {selectedSub && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setSelectedSub(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-border bg-card p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div>
                <h2 className="text-base font-bold">{selectedSub.form}</h2>
                <p className="font-mono text-xs text-muted-foreground">{selectedSub.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSub(null)}
                aria-label="Close submission detail"
                className="rounded-full p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 space-y-4 text-sm">
              <div className="flex items-center gap-2">
                <Badge tone={selectedSub.status === "spam" ? "danger" : "primary"}>
                  {selectedSub.status}
                </Badge>
                <Badge tone="neutral">Spam score {selectedSub.spamScore}</Badge>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2">
                <div>
                  <p className="font-mono text-[11px] text-muted-foreground">name</p>
                  <p className="font-semibold">{selectedSub.name}</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] text-muted-foreground">email</p>
                  <p className="font-semibold">{selectedSub.email}</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] text-muted-foreground">message</p>
                  <p className="text-muted-foreground">{selectedSub.message}</p>
                </div>
              </div>
              {selectedSub.encrypted.length > 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-border bg-landing-tint px-3.5 py-2.5 text-xs font-semibold text-landing-ink">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Encrypted at rest (AES-256-GCM): {selectedSub.encrypted.join(", ")}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <CommandPaletteModal open={cmdOpen} onClose={() => setCmdOpen(false)} items={commandItems} />
    </div>
  );
}
