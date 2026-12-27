import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, HardDrive, Inbox, Layers, ShieldAlert } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBytes } from "@open-forms/shared";
import { Badge, CopyButton } from "../../components/ui/primitives";
import { EmptySocketSticker } from "../../components/ui/stickers";
import { API_BASE_URL, formatRelativeTime } from "../../lib/config";
import { apiRequest } from "../../lib/rpc";
import { useTheme } from "../../lib/theme";
import type { FormRecord, OverviewResponse } from "../../lib/types";

export function OverviewPage() {
  const { resolved } = useTheme();
  const overviewQuery = useQuery({
    queryKey: ["overview"],
    queryFn: () => apiRequest<OverviewResponse>("/api/analytics/overview"),
  });

  const formsQuery = useQuery({
    queryKey: ["forms"],
    queryFn: () => apiRequest<{ forms: FormRecord[] }>("/api/forms"),
  });

  const overview = overviewQuery.data;
  const forms = formsQuery.data?.forms ?? [];
  const chartColor = resolved === "dark" ? "#ff8b1a" : "#c53c00";

  const kpis = [
    {
      label: "Clean submissions",
      value: overview ? overview.usage.acceptedCount.toLocaleString() : "—",
      sub: overview
        ? `of ${overview.plan.monthlySubmissions.toLocaleString()} hard cap`
        : "loading",
      icon: Inbox,
    },
    {
      label: "Spam quarantined",
      value: overview ? overview.usage.spamCount.toLocaleString() : "—",
      sub: "excluded from quota",
      icon: ShieldAlert,
    },
    {
      label: "Active forms",
      value: overview ? String(overview.usage.activeForms) : "—",
      sub: overview?.plan.maxForms ? `of ${overview.plan.maxForms} limit` : "unlimited",
      icon: Layers,
    },
    {
      label: "R2 storage used",
      value: overview ? formatBytes(overview.usage.storageBytes) : "—",
      sub: overview ? `of ${formatBytes(overview.plan.maxStorageBytes)}` : "loading",
      icon: HardDrive,
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl font-bold tracking-[-0.035em] text-foreground">Overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Real-time submission ingestion, spam quarantine, and strict monthly usage.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <span>{kpi.label}</span>
                <Icon className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-bold tracking-[-0.03em] text-foreground">
                {kpi.value}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="tray-shell">
        <div className="tray-inner p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">14-day ingestion volume</h2>
              <p className="text-xs text-muted-foreground">Clean submissions vs quarantined spam</p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-semibold text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-primary" /> Clean
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-muted-foreground/50" /> Spam
              </span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview?.timeseries ?? []}>
                <defs>
                  <linearGradient id="overviewCleanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartColor} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={chartColor} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="day"
                  tickFormatter={(v: string) => v.slice(5)}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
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
                  dataKey="clean"
                  stroke={chartColor}
                  fill="url(#overviewCleanGrad)"
                  strokeWidth={2.5}
                />
                <Area
                  type="monotone"
                  dataKey="spam"
                  stroke="#71717b"
                  fill="#71717b"
                  fillOpacity={0.1}
                  strokeWidth={1.75}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-bold text-foreground">Forms</h2>
          <Link
            to="/dashboard/forms"
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            View all
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        {forms.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
            <EmptySocketSticker />
            <p className="text-sm font-bold text-foreground">No forms yet</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              Click New form above to generate your first schema-backed endpoint.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                <tr>
                  <th className="px-5 py-2.5">Name</th>
                  <th className="px-5 py-2.5">Endpoint</th>
                  <th className="px-5 py-2.5">Mode</th>
                  <th className="px-5 py-2.5">Inbox</th>
                  <th className="px-5 py-2.5">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-[13px]">
                {forms.slice(0, 6).map((form) => (
                  <tr key={form.id} className="hover:bg-muted/40">
                    <td className="px-5 py-3 font-semibold">
                      <Link
                        to="/dashboard/forms/$formId"
                        params={{ formId: form.id }}
                        className="text-foreground hover:text-primary"
                      >
                        {form.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          /v1/f/{form.publicId}
                        </span>
                        <CopyButton
                          value={`${API_BASE_URL}/v1/f/${form.publicId}`}
                          label="Copy"
                        />
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={form.isActive ? "primary" : "warning"}>
                        {form.isActive ? form.validationMode : "paused"}
                      </Badge>
                    </td>
                    <td className="tabular-nums px-5 py-3 text-foreground">
                      {form.stats?.totalClean ?? 0} clean
                      {(form.stats?.unreadCount ?? 0) > 0 && (
                        <span className="ml-1.5 text-xs font-bold text-primary">
                          ({form.stats?.unreadCount} new)
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-muted-foreground">
                      {formatRelativeTime(form.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function FormsListPage() {
  const formsQuery = useQuery({
    queryKey: ["forms"],
    queryFn: () => apiRequest<{ forms: FormRecord[] }>("/api/forms"),
  });
  const forms = formsQuery.data?.forms ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-bold tracking-[-0.035em] text-foreground">Forms</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Select any form to configure its schema, test submissions, inspect logs, or manage
          webhooks.
        </p>
      </div>

      {forms.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card p-14 text-center">
          <EmptySocketSticker />
          <p className="text-sm font-bold text-foreground">No forms created yet</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            Use the New form button in the top bar or the + icon in the bottom deck.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {forms.map((form) => (
            <Link
              key={form.id}
              to="/dashboard/forms/$formId"
              params={{ formId: form.id }}
              className="group rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-bold text-foreground group-hover:text-primary">
                  {form.name}
                </h2>
                <Badge tone={form.isActive ? "success" : "warning"}>
                  {form.isActive ? "active" : "paused"}
                </Badge>
              </div>
              <p className="mt-1.5 font-mono text-xs text-muted-foreground">
                /v1/f/{form.publicId}
              </p>
              <div className="mt-5 flex items-center justify-between border-t border-border pt-3 text-xs font-semibold">
                <span className="tabular-nums text-foreground">
                  {form.stats?.totalClean ?? 0} clean
                </span>
                <span className="tabular-nums text-primary">
                  {form.stats?.spamCount ?? 0} spam
                </span>
                <span className="capitalize text-muted-foreground">{form.validationMode}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
