import { Link } from "@tanstack/react-router";
import {
  BookOpen,
  Check,
  Copy,
  FileCode2,
  KeyRound,
  Menu,
  Search,
  ShieldCheck,
  Webhook,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  CodeBlock,
  CommandPaletteModal,
  Logo,
  ThemeSegmentedToggle,
  type CommandItem,
} from "../components/ui/primitives";
import { FormsyMascot } from "../components/ui/stickers";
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

interface DocSection {
  id: string;
  group: string;
  label: string;
}

const DOC_SECTIONS: readonly DocSection[] = [
  { id: "overview", group: "Getting started", label: "Overview" },
  { id: "env", group: "Getting started", label: "Environment variables" },
  { id: "browser", group: "Integration", label: "React / Vite fetch" },
  { id: "html", group: "Integration", label: "Static HTML form" },
  { id: "proxy", group: "Integration", label: "Server proxy (fms_sk_*)" },
  { id: "captcha", group: "Security & Delivery", label: "Anti-bot & CAPTCHA" },
  { id: "webhooks", group: "Security & Delivery", label: "Webhook verification" },
];

export function DocsPage() {
  const [activeId, setActiveId] = useState("overview");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [copiedPage, setCopiedPage] = useState(false);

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

  const jumpTo = (id: string) => {
    setActiveId(id);
    setDrawerOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleCopyPage = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedPage(true);
      setTimeout(() => setCopiedPage(false), 1600);
    } catch {
      setCopiedPage(false);
    }
  };

  const groups = new Map<string, DocSection[]>();
  for (const s of DOC_SECTIONS) {
    const list = groups.get(s.group) ?? [];
    list.push(s);
    groups.set(s.group, list);
  }

  const commandItems: CommandItem[] = DOC_SECTIONS.map((s) => ({
    id: s.id,
    group: s.group,
    label: s.label,
    icon:
      s.id === "overview" ? (
        <BookOpen className="h-4 w-4" />
      ) : s.id === "webhooks" ? (
        <Webhook className="h-4 w-4" />
      ) : s.id === "captcha" ? (
        <ShieldCheck className="h-4 w-4" />
      ) : s.id === "proxy" ? (
        <KeyRound className="h-4 w-4" />
      ) : (
        <FileCode2 className="h-4 w-4" />
      ),
    onSelect: () => jumpTo(s.id),
  }));

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-5">
        <div className="flex items-center justify-between px-1">
          <Link to="/">
            <Logo suffix="Docs" />
          </Link>
          <button
            type="button"
            className="rounded-full p-1 text-muted-foreground hover:bg-muted lg:hidden"
            onClick={() => setDrawerOpen(false)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCmdOpen(true)}
          className="flex h-9 w-full items-center justify-between rounded-[26px] border border-border bg-card px-3 text-xs text-muted-foreground transition-colors hover:bg-muted"
        >
          <span className="inline-flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            Search docs
          </span>
          <span className="font-mono text-[11px]">⌘K</span>
        </button>

        <nav className="space-y-5">
          {Array.from(groups.entries()).map(([group, items]) => (
            <div key={group}>
              <p className="mb-1.5 px-2.5 text-xs font-semibold text-muted-foreground">
                {group}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active = activeId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => jumpTo(item.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${
                        active
                          ? "font-bold text-foreground"
                          : "font-medium text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                      }`}
                    >
                      <span>{item.label}</span>
                      {active && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="flex items-center justify-between border-t border-border pt-4">
        <span className="text-xs font-medium text-muted-foreground">Appearance</span>
        <ThemeSegmentedToggle />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-sidebar text-foreground">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-72 max-w-[82vw] bg-sidebar shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1 p-2 sm:p-3">
        <div className="min-h-[calc(100vh-1.5rem)] rounded-2xl border border-border bg-card">
          <div className="flex h-12 items-center justify-between border-b border-border px-4 sm:px-6">
            <div className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
              <button
                type="button"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border lg:hidden"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open documentation menu"
              >
                <Menu className="h-3.5 w-3.5" />
              </button>
              <BookOpen className="hidden h-3.5 w-3.5 sm:inline" />
              <span>Documentation</span>
            </div>
            <Link
              to="/login"
              className="text-xs font-semibold text-foreground hover:text-primary"
            >
              Dashboard →
            </Link>
          </div>

          <div className="mx-auto flex max-w-5xl gap-10 px-5 py-10 sm:px-10">
            <article className="min-w-0 flex-1 space-y-14">
              <section id="overview" className="scroll-mt-10 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
                    Getting started
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyPage()}
                    className="btn-bevel inline-flex h-8 items-center gap-1.5 rounded-[26px] px-3 text-xs font-semibold"
                  >
                    {copiedPage ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedPage ? "Link copied" : "Copy page"}
                  </button>
                </div>

                <div>
                  <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">
                    Get started with Formsy
                  </h1>
                  <p className="mt-2.5 max-w-2xl text-base leading-relaxed text-muted-foreground">
                    Schema-first form endpoints running on Cloudflare Workers, Neon Postgres, and
                    R2. Define fields once, post from anywhere, and keep your inbox calm.
                  </p>
                </div>

                <div className="relative pt-10">
                  <div className="pointer-events-none absolute right-8 top-0 z-10">
                    <FormsyMascot peeking className="h-14" />
                  </div>
                  <div className="overflow-hidden rounded-2xl bg-primary px-8 py-8 text-primary-foreground">
                    <p className="text-sm font-medium opacity-90">A cleaner form pipeline.</p>
                    <p className="mt-1 text-5xl font-bold leading-none tracking-[-0.055em] sm:text-7xl">
                      Formsy
                    </p>
                  </div>
                </div>
              </section>

              <section id="env" className="scroll-mt-10 space-y-3">
                <h2 className="text-xl font-bold tracking-[-0.03em]">Environment variables</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Use your publishable key for browser clients or create a scoped{" "}
                  <span className="chip-dashed">
                    <KeyRound className="h-3 w-3" />
                    fms_sk_live_*
                  </span>{" "}
                  key under Dashboard → API Keys for backend proxies.
                </p>
                <CodeBlock
                  filename=".env"
                  code={buildEnvSnippet("your_public_id", "fms_pk_live_your_key")}
                />
              </section>

              <section id="browser" className="scroll-mt-10 space-y-3">
                <h2 className="text-xl font-bold tracking-[-0.03em]">React / Vite fetch</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Add your exact origin (for example{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                    https://acme.dev
                  </code>
                  ) to Allowed Origins. Requests from unlisted origins return HTTP 403 and log
                  to your Rejection Debugger.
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

              <section id="html" className="scroll-mt-10 space-y-3">
                <h2 className="text-xl font-bold tracking-[-0.03em]">Static HTML form</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Keep the hidden honeypot input matching your form settings. Bots filling it
                  receive a silent 200 OK while landing in Spam Quarantine.
                </p>
                <CodeBlock
                  filename="contact.html"
                  code={buildHtmlSnippet("your_public_id", SAMPLE_FIELDS, "_gotcha")}
                />
              </section>

              <section id="proxy" className="scroll-mt-10 space-y-3">
                <h2 className="text-xl font-bold tracking-[-0.03em]">
                  Server-to-server proxy mode
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Keep secret keys strictly inside server runtimes and forward{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                    X-Formsy-Visitor-Ip
                  </code>{" "}
                  so rate limits and GDPR IP masking apply to the end visitor.
                </p>
                <CodeBlock
                  filename="app/api/contact/route.ts"
                  code={buildServerProxySnippet("your_public_id", SAMPLE_FIELDS)}
                />
              </section>

              <section id="captcha" className="scroll-mt-10 space-y-3">
                <h2 className="text-xl font-bold tracking-[-0.03em]">Anti-bot & CAPTCHA</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Pass Turnstile, reCAPTCHA, or hCaptcha tokens via standard field names or the{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                    X-Formsy-Captcha-Token
                  </code>{" "}
                  header. Failed checks return HTTP 400 so real visitors can retry.
                </p>
                <CodeBlock
                  filename="request.http"
                  code={`POST /v1/f/your_public_id HTTP/1.1
Content-Type: application/json
X-Formsy-Captcha-Token: 0.turnstile-client-token-value`}
                />
              </section>

              <section id="webhooks" className="scroll-mt-10 space-y-3">
                <h2 className="text-xl font-bold tracking-[-0.03em]">Webhook verification</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Every delivery includes{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                    X-Formsy-Signature
                  </code>{" "}
                  computed over the timestamp and raw body using HMAC-SHA256.
                </p>
                <CodeBlock filename="verify-webhook.ts" code={WEBHOOK_VERIFY_SNIPPET} />
              </section>
            </article>

            <aside className="hidden w-44 shrink-0 xl:block">
              <div className="sticky top-10">
                <p className="mb-3 text-xs font-semibold text-foreground">On this page</p>
                <div className="space-y-1 border-l border-border">
                  {DOC_SECTIONS.map((s) => {
                    const active = activeId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => jumpTo(s.id)}
                        className={`-ml-px block w-full border-l-2 py-1 pl-3 text-left text-xs transition-colors ${
                          active
                            ? "border-primary font-semibold text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <CommandPaletteModal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        items={commandItems}
        placeholder="Search documentation..."
      />
    </div>
  );
}
