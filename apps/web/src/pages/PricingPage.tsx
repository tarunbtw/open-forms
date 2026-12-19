import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { formatBytes, PLAN_LIST } from "@formsy/shared";
import { Button } from "../components/ui/primitives";
import { PublicFooter, PublicHeader } from "../components/ui/public-chrome";

export function PricingPage() {
  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-950">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Simple, strict-cap pricing
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base">
            Every tier includes AES-256-GCM sensitive field encryption, spam quarantine, smart
            owner email digests, and HMAC-signed webhooks. Payments processed securely by Dodo
            Payments.
          </p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {PLAN_LIST.map((plan) => (
            <div
              key={plan.tier}
              className={`flex flex-col rounded-2xl border p-6 ${
                plan.tier === "pro"
                  ? "border-zinc-950 bg-white shadow-sm ring-1 ring-zinc-950"
                  : "border-zinc-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-zinc-950">{plan.name}</h2>
                {plan.tier === "pro" && (
                  <span className="rounded-full bg-zinc-950 px-2.5 py-0.5 text-[11px] font-medium text-white">
                    Most popular
                  </span>
                )}
              </div>
              <p className="mt-1.5 min-h-[2.5rem] text-xs leading-relaxed text-zinc-500">
                {plan.tagline}
              </p>

              <div className="mt-6 flex items-baseline gap-1">
                <span className="tabular-nums text-4xl font-semibold tracking-tight">
                  ${plan.monthlyPriceUsd}
                </span>
                <span className="text-xs text-zinc-500">/ month</span>
              </div>

              <Link to="/signup" className="mt-6">
                <Button
                  variant={plan.tier === "pro" ? "primary" : "secondary"}
                  className="w-full"
                >
                  {plan.monthlyPriceUsd === 0 ? "Start free" : `Get started with ${plan.name}`}
                </Button>
              </Link>

              <ul className="mt-6 space-y-2.5 border-t border-zinc-100 pt-6">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5 text-[13px] text-zinc-700">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="mt-12 mb-2 text-right text-[11px] text-zinc-500 sm:hidden">
          Swipe table to compare all tiers →
        </p>
        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white sm:mt-14">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3 font-medium">Limit</th>
                {PLAN_LIST.map((p) => (
                  <th key={p.tier} className="px-5 py-3 font-medium">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-[13px]">
              <tr>
                <td className="px-5 py-3 text-zinc-600">Monthly clean submissions</td>
                {PLAN_LIST.map((p) => (
                  <td key={p.tier} className="tabular-nums px-5 py-3 font-medium text-zinc-950">
                    {p.monthlySubmissions.toLocaleString()} (hard cap)
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-5 py-3 text-zinc-600">Active forms</td>
                {PLAN_LIST.map((p) => (
                  <td key={p.tier} className="tabular-nums px-5 py-3 text-zinc-900">
                    {p.maxForms ?? "Unlimited"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-5 py-3 text-zinc-600">Total R2 storage</td>
                {PLAN_LIST.map((p) => (
                  <td key={p.tier} className="tabular-nums px-5 py-3 text-zinc-900">
                    {formatBytes(p.maxStorageBytes)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-5 py-3 text-zinc-600">Max single file size</td>
                {PLAN_LIST.map((p) => (
                  <td key={p.tier} className="tabular-nums px-5 py-3 text-zinc-900">
                    {formatBytes(p.maxFileBytes)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-5 py-3 text-zinc-600">Webhooks per form</td>
                {PLAN_LIST.map((p) => (
                  <td key={p.tier} className="tabular-nums px-5 py-3 text-zinc-900">
                    {p.maxWebhooksPerForm}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-5 py-3 text-zinc-600">Edge burst limit</td>
                {PLAN_LIST.map((p) => (
                  <td key={p.tier} className="tabular-nums px-5 py-3 text-zinc-900">
                    {p.formBurstPerMin.toLocaleString()} req / min
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-5 py-3 text-zinc-600">Retention window</td>
                {PLAN_LIST.map((p) => (
                  <td key={p.tier} className="px-5 py-3 text-zinc-900">
                    {p.retentionDays ? `${p.retentionDays} days` : "Unlimited"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
