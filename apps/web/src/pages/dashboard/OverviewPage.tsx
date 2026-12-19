import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Inbox, ShieldAlert, HardDrive, Layers } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBytes } from "@formsy/shared";
import { Badge, CopyButton } from "../../components/ui/primitives";
import { API_BASE_URL, formatRelativeTime } from "../../lib/config";
import { apiRequest } from "../../lib/rpc";
import type { FormRecord, OverviewResponse } from "../../lib/types";

export function OverviewPage() {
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

  const kpis = [
    {
      label: "Clean Submissions",
      value: overview ? overview.usage.acceptedCount.toLocaleString() : "—",
      sub: overview
        ? `of ${overview.plan.monthlySubmissions.toLocaleString()} hard cap`
        : "loading",
      icon: Inbox,
    },
    {
      label: "Spam Quarantined",
      value: overview ? overview.usage.spamCount.toLocaleString() : "—",
      sub: "excluded from quota",
      icon: ShieldAlert,
    },
    {
      label: "Active Forms",
      value: overview ? String(overview.usage.activeForms) : "—",
      sub: overview?.plan.maxForms ? `of ${overview.plan.maxForms} limit` : "unlimited",
      icon: Layers,
    },
    {
      label: "R2 Storage Used",
      value: overview ? formatBytes(overview.usage.storageBytes) : "—",
      sub: overview ? `of ${formatBytes(overview.plan.maxStorageBytes)}` : "loading",
      icon: HardDrive,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">Overview</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Real-time submission ingestion, spam quarantine, and strict monthly usage.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-xl border border-zinc-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>{kpi.label}</span>
                <Icon className="h-3.5 w-3.5 text-zinc-400" />
              </div>
              <p className="tabular-nums mt-2 text-2xl font-semibold text-zinc-950">
                {kpi.value}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              14-Day Ingestion Volume
            </h2>
            <p className="text-xs text-zinc-500">Clean submissions vs quarantined spam</p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-zinc-950" /> Clean
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> Spam
            </span>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={overview?.timeseries ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
              <XAxis
                dataKey="day"
                tickFormatter={(v: string) => v.slice(5)}
                tick={{ fontSize: 11, fill: "#71717a" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#71717a" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "#09090b",
                  border: "1px solid #27272a",
                  borderRadius: 8,
                  color: "#fafafa",
                  fontSize: 12,
                }}
              />
              <Area
                type="monotone"
                dataKey="clean"
                stroke="#09090b"
                fill="#09090b"
                fillOpacity={0.08}
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="spam"
                stroke="#f59e0b"
                fill="#f59e0b"
                fillOpacity={0.1}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-zinc-950">Forms</h2>
          <Link
            to="/dashboard/forms"
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-950"
          >
            View all
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        {forms.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-zinc-500">
            No forms yet. Click <span className="font-medium text-zinc-950">New Form</span> in the
            sidebar to generate your first endpoint.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-zinc-100 bg-zinc-50/60 text-xs text-zinc-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Name</th>
                  <th className="px-5 py-2.5 font-medium">Endpoint</th>
                  <th className="px-5 py-2.5 font-medium">Mode</th>
                  <th className="px-5 py-2.5 font-medium">Inbox</th>
                  <th className="px-5 py-2.5 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-[13px]">
                {forms.slice(0, 6).map((form) => (
                  <tr key={form.id} className="hover:bg-zinc-50/80">
                    <td className="px-5 py-3 font-medium">
                      <Link
                        to="/dashboard/forms/$formId"
                        params={{ formId: form.id }}
                        className="text-zinc-950 hover:underline"
                      >
                        {form.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-zinc-600">
                          /v1/f/{form.publicId}
                        </span>
                        <CopyButton
                          value={`${API_BASE_URL}/v1/f/${form.publicId}`}
                          label="Copy"
                          className="px-2 py-0.5 text-[11px]"
                        />
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={form.isActive ? "success" : "warning"}>
                        {form.isActive ? form.validationMode : "paused"}
                      </Badge>
                    </td>
                    <td className="tabular-nums px-5 py-3 text-zinc-700">
                      {form.stats?.totalClean ?? 0} clean
                      {(form.stats?.unreadCount ?? 0) > 0 && (
                        <span className="ml-1.5 text-xs font-medium text-emerald-700">
                          ({form.stats?.unreadCount} new)
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-zinc-500">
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
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">Forms</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Select any form to configure its schema, test submissions, inspect logs, or manage
          webhooks.
        </p>
      </div>

      {forms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center text-sm text-zinc-500">
          No forms created yet. Use the <span className="font-medium text-zinc-950">New Form</span>{" "}
          button in the sidebar to create your first schema-backed endpoint.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {forms.map((form) => (
            <Link
              key={form.id}
              to="/dashboard/forms/$formId"
              params={{ formId: form.id }}
              className="group rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-900"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-950 group-hover:underline">
                  {form.name}
                </h2>
                <Badge tone={form.isActive ? "success" : "warning"}>
                  {form.isActive ? "active" : "paused"}
                </Badge>
              </div>
              <p className="mt-1.5 font-mono text-xs text-zinc-500">/v1/f/{form.publicId}</p>
              <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs text-zinc-600">
                <span className="tabular-nums">{form.stats?.totalClean ?? 0} clean</span>
                <span className="tabular-nums text-amber-700">
                  {form.stats?.spamCount ?? 0} spam
                </span>
                <span className="capitalize text-zinc-500">{form.validationMode}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
