import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  BookOpen,
  CreditCard,
  Inbox,
  KeyRound,
  LogOut,
  Plus,
  Search,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Button,
  CommandPaletteModal,
  Input,
  Label,
  Logo,
  Modal,
  ThemeSegmentedToggle,
  type CommandItem,
} from "../../components/ui/primitives";
import { signOut, useSession } from "../../lib/auth";
import { apiRequest } from "../../lib/rpc";
import type { FormRecord, OverviewResponse } from "../../lib/types";

export function DashboardLayout() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [createOpen, setCreateOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [formName, setFormName] = useState("");
  const [originInput, setOriginInput] = useState("http://localhost:5173");
  const [creating, setCreating] = useState(false);

  const overviewQuery = useQuery({
    queryKey: ["overview"],
    queryFn: () => apiRequest<OverviewResponse>("/api/analytics/overview"),
    enabled: Boolean(session?.user),
  });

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

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  if (!session?.user) {
    return <Navigate to="/login" replace />;
  }

  const navItems = [
    { to: "/dashboard", label: "Overview", icon: Activity, exact: true },
    { to: "/dashboard/forms", label: "Forms", icon: Inbox, exact: false },
    { to: "/dashboard/keys", label: "API Keys", icon: KeyRound, exact: false },
    { to: "/dashboard/billing", label: "Billing", icon: CreditCard, exact: false },
  ];

  const commandItems: CommandItem[] = [
    ...navItems.map((item) => ({
      id: item.to,
      group: "Workspace",
      label: item.label,
      icon: <item.icon className="h-4 w-4" />,
      onSelect: () => {
        void navigate({ to: item.to });
      },
    })),
    {
      id: "new-form",
      group: "Actions",
      label: "Create new form endpoint",
      icon: <Plus className="h-4 w-4" />,
      onSelect: () => setCreateOpen(true),
    },
  ];

  const used = overviewQuery.data?.usage.acceptedCount ?? 0;
  const limit = overviewQuery.data?.plan.monthlySubmissions ?? 250;

  const handleCreateForm = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const origins = originInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiRequest<{ form: FormRecord }>("/api/forms", {
        method: "POST",
        body: JSON.stringify({
          name: formName.trim(),
          allowedOrigins: origins,
          validationMode: "strict",
          fields: [
            { key: "name", label: "Name", type: "text", required: true, sensitive: false },
            { key: "email", label: "Email", type: "email", required: true, sensitive: false },
            { key: "message", label: "Message", type: "textarea", required: true, sensitive: false },
          ],
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["forms"] });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
      setCreateOpen(false);
      setFormName("");
      toast.success("Form created");
      await navigate({ to: "/dashboard/forms/$formId", params: { formId: res.form.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create form");
    } finally {
      setCreating(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    await navigate({ to: "/login" });
  };

  return (
    <div className="min-h-screen bg-background pb-28 text-foreground">
      <header className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-3">
          <Link to="/dashboard">
            <Logo />
          </Link>
          <span className="h-4 w-px bg-border" />
          <span className="tabular-nums text-xs font-semibold text-muted-foreground">
            {overviewQuery.data?.plan.name ?? "Free"} · {used.toLocaleString()} /{" "}
            {limit.toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="hidden h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search</span>
            <span className="font-mono text-[11px] opacity-70">⌘K</span>
          </button>
          <Link
            to="/docs"
            className="hidden h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline-flex"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Docs
          </Link>
          <Button variant="secondary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New form</span>
          </Button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="h-8 w-8 rounded-full border border-border transition-transform hover:scale-105"
              style={{
                background: "linear-gradient(135deg, #ffb96d 0%, #e84c25 100%)",
              }}
              aria-label="Account menu"
            />
            {menuOpen && (
              <div className="absolute right-0 top-10 z-50 w-60 rounded-2xl border border-border bg-card p-3 shadow-xl">
                <div className="border-b border-border pb-2.5">
                  <p className="truncate text-xs font-bold text-foreground">
                    {session.user.name}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {session.user.email}
                  </p>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-xs font-medium text-muted-foreground">Theme</span>
                  <ThemeSegmentedToggle />
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-5 pt-4 sm:px-8">
        <Outlet />
      </main>

      <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2">
        <nav className="floating-deck inline-flex items-center gap-1 rounded-full p-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.to
              : pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                className={
                  active
                    ? "inline-flex h-10 items-center gap-2 rounded-[26px] bg-primary px-4 text-xs font-bold text-primary-foreground transition-all"
                    : "inline-flex h-10 w-10 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                }
              >
                <Icon className="h-4 w-4" />
                {active && <span>{item.label}</span>}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            title="New form"
            aria-label="New form"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <Plus className="h-4 w-4" />
          </button>
        </nav>
      </div>

      <Modal
        open={createOpen}
        title="Create new form endpoint"
        description="Starts with a starter contact schema you can customize immediately."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateForm(e)} className="space-y-4">
          <div>
            <Label htmlFor="new-form-name">Form Name</Label>
            <Input
              id="new-form-name"
              name="formName"
              required
              placeholder="Contact Sales"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="new-form-origins">Allowed Origins (comma-separated)</Label>
            <Input
              id="new-form-origins"
              name="origins"
              placeholder="https://acme.dev, http://localhost:5173"
              value={originInput}
              onChange={(e) => setOriginInput(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Browser requests from unlisted origins are rejected with HTTP 403.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? "Creating..." : "Create form"}
            </Button>
          </div>
        </form>
      </Modal>

      <CommandPaletteModal open={cmdOpen} onClose={() => setCmdOpen(false)} items={commandItems} />
    </div>
  );
}
