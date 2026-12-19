import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { formatBytes, PLAN_LIST } from "@formsy/shared";
import { Badge, Button } from "../../components/ui/primitives";
import { apiRequest } from "../../lib/rpc";
import type { BillingResponse } from "../../lib/types";

export function BillingPage() {
  const billingQuery = useQuery({
    queryKey: ["billing"],
    queryFn: () => apiRequest<BillingResponse>("/api/billing"),
  });

  const checkoutMutation = useMutation({
    mutationFn: (tier: "pro" | "scale") =>
      apiRequest<{ checkoutUrl: string }>("/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({
          tier,
          returnUrl: `${window.location.origin}/dashboard/billing?checkout=success`,
        }),
      }),
    onSuccess: (data) => {
      window.location.assign(data.checkoutUrl);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to start checkout");
    },
  });

  const portalMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ link: string }>("/api/billing/portal", {
        method: "POST",
      }),
    onSuccess: (data) => {
      window.location.assign(data.link);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to open billing portal");
    },
  });

  const data = billingQuery.data;
  const subPct = data
    ? Math.min(100, Math.round((data.usage.acceptedCount / data.plan.monthlySubmissions) * 100))
    : 0;
  const storagePct = data
    ? Math.min(100, Math.round((data.usage.storageBytes / data.plan.maxStorageBytes) * 100))
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">Billing</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Subscriptions and invoices managed by Dodo Payments with strict hard caps.
          </p>
        </div>
        {data?.subscription.hasPortal && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => portalMutation.mutate()}
            disabled={portalMutation.isPending}
          >
            Customer Portal
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">Current Plan</span>
            <Badge tone={data?.subscription.status === "active" ? "success" : "warning"}>
              {data?.subscription.status ?? "active"}
            </Badge>
          </div>
          <p className="mt-2 text-2xl font-semibold text-zinc-950">
            {data?.plan.name ?? "Free"}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Billing period resets{" "}
            {data
              ? new Date(data.subscription.currentPeriodEnd).toLocaleDateString()
              : "next month"}
          </p>
        </div>

        <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-700">Monthly Clean Submissions</span>
              <span className="tabular-nums text-zinc-500">
                {data?.usage.acceptedCount.toLocaleString() ?? 0} /{" "}
                {data?.plan.monthlySubmissions.toLocaleString() ?? 250}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-100">
              <div
                className={`h-full rounded-full ${
                  subPct >= 100 ? "bg-rose-600" : subPct >= 80 ? "bg-amber-500" : "bg-zinc-950"
                }`}
                style={{ width: `${subPct}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-700">R2 File Storage</span>
              <span className="tabular-nums text-zinc-500">
                {formatBytes(data?.usage.storageBytes ?? 0)} /{" "}
                {formatBytes(data?.plan.maxStorageBytes ?? 100 * 1024 * 1024)}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-100">
              <div className="h-full rounded-full bg-zinc-950" style={{ width: `${storagePct}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {PLAN_LIST.map((plan) => {
          const isCurrent = data?.subscription.planTier === plan.tier;
          return (
            <div
              key={plan.tier}
              className={`flex flex-col justify-between rounded-xl border p-5 ${
                isCurrent ? "border-zinc-950 bg-white ring-1 ring-zinc-950" : "border-zinc-200 bg-white"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-950">{plan.name}</h2>
                  {isCurrent && <Badge tone="success">Current</Badge>}
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="tabular-nums text-3xl font-semibold">
                    ${plan.monthlyPriceUsd}
                  </span>
                  <span className="text-xs text-zinc-500">/ mo</span>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-zinc-600">
                  {plan.features.slice(0, 5).map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-5">
                {isCurrent ? (
                  <Button variant="secondary" className="w-full" size="sm" disabled>
                    Active Plan
                  </Button>
                ) : plan.tier === "free" ? (
                  <Button variant="secondary" className="w-full" size="sm" disabled>
                    Default Tier
                  </Button>
                ) : (
                  <Button
                    className="w-full"
                    size="sm"
                    disabled={checkoutMutation.isPending}
                    onClick={() => checkoutMutation.mutate(plan.tier as "pro" | "scale")}
                  >
                    Upgrade to {plan.name}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
