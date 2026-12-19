import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  CreditCard,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Button,
  Input,
  Label,
  Logo,
  Modal,
} from "../../components/ui/primitives";
import { signOut, useSession } from "../../lib/auth";
import { apiRequest } from "../../lib/rpc";
import type { FormRecord, OverviewResponse } from "../../lib/types";

export function DashboardLayout() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [formName, setFormName] = useState("");
  const [originInput, setOriginInput] = useState("http://localhost:5173");
  const [creating, setCreating] = useState(false);

  const overviewQuery = useQuery({
    queryKey: ["overview"],
    queryFn: () => apiRequest<OverviewResponse>("/api/analytics/overview"),
    enabled: Boolean(session?.user),
  });

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa]">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-950" />
      </div>
    );
  }

  if (!session?.user) {
    return <Navigate to="/login" replace />;
  }

  const navItems = [
    { to: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
    { to: "/dashboard/forms", label: "Forms", icon: Inbox, exact: false },
    { to: "/dashboard/keys", label: "API Keys", icon: KeyRound, exact: false },
    { to: "/dashboard/billing", label: "Billing", icon: CreditCard, exact: false },
  ];

  const used = overviewQuery.data?.usage.acceptedCount ?? 0;
  const limit = overviewQuery.data?.plan.monthlySubmissions ?? 250;
  const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));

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

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-14 items-center justify-between border-b border-zinc-200 px-4">
          <Link to="/dashboard">
            <Logo />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-zinc-400 hover:text-zinc-900 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3">
          <Button
            size="sm"
            className="w-full justify-center"
            onClick={() => {
              setSidebarOpen(false);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New Form
          </Button>
        </div>

        <nav className="space-y-0.5 px-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.to
              : pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-zinc-200 p-4">
        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
          <div className="flex items-center justify-between text-[11px] font-medium">
            <span className="text-zinc-700">
              {overviewQuery.data?.plan.name ?? "Free"} Quota
            </span>
            <span className="tabular-nums text-zinc-500">
              {used.toLocaleString()} / {limit.toLocaleString()}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200">
            <div
              className={`h-full rounded-full transition-all ${
                pct >= 90 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-zinc-950"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-zinc-950">{session.user.name}</p>
            <p className="truncate text-[11px] text-zinc-500">{session.user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            title="Sign out"
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#fafafa]">
      <aside className="hidden w-60 shrink-0 border-r border-zinc-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/40"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] border-r border-zinc-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200 bg-white/90 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200"
            aria-label="Open sidebar"
          >
            <Menu className="h-4 w-4" />
          </button>
          <Logo />
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>

      <Modal
        open={createOpen}
        title="Create new form endpoint"
        description="Starts with a starter contact schema you can customize immediately."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateForm(e)} className="space-y-4">
          <div>
            <Label>Form Name</Label>
            <Input
              required
              placeholder="Contact Sales"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
            />
          </div>
          <div>
            <Label>Allowed Origins (comma-separated)</Label>
            <Input
              placeholder="https://acme.dev, http://localhost:5173"
              value={originInput}
              onChange={(e) => setOriginInput(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-zinc-500">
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
    </div>
  );
}
