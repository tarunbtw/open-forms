import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { formatBytes, PLAN_LIST } from "@open-forms/shared";
import { Button } from "../components/ui/primitives";
import { PublicFooter, PublicHeader } from "../components/ui/public-chrome";

const PRICING_FAQS = [
  {
    q: "Do I pay per team seat or per form?",
    a: "No seats. Every tier is a clean single-account subscription priced strictly by monthly clean submission volume.",
  },
  {
    q: "Does spam count toward my monthly quota?",
    a: "Never. Honeypot traps and heuristic spam hits are silently quarantined in your Spam tab without incrementing your accepted submission counter.",
  },
  {
    q: "What happens if traffic spikes past 100%?",
    a: "Formsy notifies you once at 80% and once at 100%, then returns HTTP 429 until the monthly cycle resets or you upgrade via Dodo Payments.",
  },
  {
    q: "Are encryption and webhooks locked behind expensive plans?",
    a: "No. AES-256-GCM sensitive field encryption, CSV/JSON exports, and HMAC-signed webhooks are available on every plan including Free.",
  },
];

export function PricingPage() {
  const [selectedIndex, setSelectedIndex] = useState(1);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const activePlan = PLAN_LIST[selectedIndex] ?? PLAN_LIST[1]!;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicHeader />

      <main className="mx-auto max-w-[1280px] px-5 sm:px-10">
        <section className="pt-12 pb-16 sm:pt-20">
          <p className="text-sm font-semibold text-landing-ink">Pricing</p>
          <h1 className="mt-2 max-w-3xl text-[clamp(36px,5vw,60px)] font-semibold leading-[1.08] tracking-[-0.045em]">
            A clear price.
            <br />
            Room for your next launch.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Every listed plan includes the full schema engine, spam quarantine, encrypted fields,
            and quiet owner digests. Billing powered by Dodo Payments.
          </p>
        </section>

        <section className="grid items-start gap-10 pb-20 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="mb-3 text-xs font-semibold text-landing-ink">
              Select your monthly volume
            </p>
            <div className="grid grid-cols-3 gap-1.5 rounded-[22px] border border-border bg-muted p-1.5">
              {PLAN_LIST.map((plan, idx) => {
                const active = idx === selectedIndex;
                return (
                  <button
                    key={plan.tier}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`rounded-[16px] px-3 py-3 text-center transition-all ${
                      active
                        ? "border border-border bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div className="tabular-nums text-base font-bold">
                      {plan.monthlySubmissions >= 1000
                        ? `${plan.monthlySubmissions / 1000}K`
                        : plan.monthlySubmissions}
                    </div>
                    <div className="text-[11px]">{plan.name}</div>
                  </button>
                );
              })}
            </div>
            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              {activePlan.tagline}
            </p>
          </div>

          <div className="tray-shell lg:col-span-6">
            <div className="tray-inner p-7 sm:p-8">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-foreground">{activePlan.name} plan</span>
                {activePlan.tier === "pro" && (
                  <span className="rounded-full bg-landing-tint px-2.5 py-0.5 text-[11px] font-bold text-landing-ink">
                    Most popular
                  </span>
                )}
              </div>
              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="tabular-nums text-5xl font-bold tracking-[-0.04em]">
                  ${activePlan.monthlyPriceUsd}
                </span>
                <span className="text-sm text-muted-foreground">/ month</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {activePlan.monthlySubmissions.toLocaleString()} clean submissions / month (hard cap)
              </p>
              <Link to="/signup" className="mt-6 block">
                <Button className="w-full" size="lg">
                  {activePlan.monthlyPriceUsd === 0
                    ? "Create free account"
                    : `Start with ${activePlan.name}`}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <ul className="mt-6 space-y-2.5 border-t border-border pt-6 text-sm">
                {activePlan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="py-14">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-2xl font-semibold tracking-[-0.03em]">Compare limits</h2>
            <span className="text-[11px] text-muted-foreground sm:hidden">
              Swipe to compare →
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3.5 pr-4">Quota</th>
                  {PLAN_LIST.map((p) => (
                    <th
                      key={p.tier}
                      className={`px-5 py-3.5 ${
                        p.tier === "pro" ? "rounded-t-2xl bg-landing-tint text-foreground" : ""
                      }`}
                    >
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-[13.5px]">
                <tr>
                  <td className="py-3.5 pr-4 text-muted-foreground">Monthly clean submissions</td>
                  {PLAN_LIST.map((p) => (
                    <td
                      key={p.tier}
                      className={`tabular-nums px-5 py-3.5 font-semibold ${
                        p.tier === "pro" ? "bg-landing-tint" : ""
                      }`}
                    >
                      {p.monthlySubmissions.toLocaleString()}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 text-muted-foreground">Active forms</td>
                  {PLAN_LIST.map((p) => (
                    <td
                      key={p.tier}
                      className={`tabular-nums px-5 py-3.5 ${
                        p.tier === "pro" ? "bg-landing-tint" : ""
                      }`}
                    >
                      {p.maxForms ?? "Unlimited"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 text-muted-foreground">Total R2 storage</td>
                  {PLAN_LIST.map((p) => (
                    <td
                      key={p.tier}
                      className={`tabular-nums px-5 py-3.5 ${
                        p.tier === "pro" ? "bg-landing-tint" : ""
                      }`}
                    >
                      {formatBytes(p.maxStorageBytes)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 text-muted-foreground">Max single file size</td>
                  {PLAN_LIST.map((p) => (
                    <td
                      key={p.tier}
                      className={`tabular-nums px-5 py-3.5 ${
                        p.tier === "pro" ? "bg-landing-tint" : ""
                      }`}
                    >
                      {formatBytes(p.maxFileBytes)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 text-muted-foreground">Webhooks per form</td>
                  {PLAN_LIST.map((p) => (
                    <td
                      key={p.tier}
                      className={`tabular-nums px-5 py-3.5 ${
                        p.tier === "pro" ? "bg-landing-tint" : ""
                      }`}
                    >
                      {p.maxWebhooksPerForm}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 text-muted-foreground">Edge burst limit</td>
                  {PLAN_LIST.map((p) => (
                    <td
                      key={p.tier}
                      className={`tabular-nums px-5 py-3.5 ${
                        p.tier === "pro" ? "bg-landing-tint" : ""
                      }`}
                    >
                      {p.formBurstPerMin.toLocaleString()} / min
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 text-muted-foreground">Retention window</td>
                  {PLAN_LIST.map((p) => (
                    <td
                      key={p.tier}
                      className={`px-5 py-3.5 ${
                        p.tier === "pro" ? "rounded-b-2xl bg-landing-tint" : ""
                      }`}
                    >
                      {p.retentionDays ? `${p.retentionDays} days` : "Unlimited"}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid gap-8 border-t border-border py-16 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="text-xs font-semibold text-landing-ink">Understand your usage</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
              Strict caps protect both budgets and inboxes.
            </h2>
          </div>
          <div className="space-y-3 text-sm leading-relaxed text-muted-foreground md:col-span-7">
            <p>
              Only clean, validated submissions increment your monthly counter. Bots caught by your
              honeypot, spam heuristics, or failed CAPTCHA checks never eat into your allowance.
            </p>
            <p>
              When you reach 80% and 100% of your monthly cap, Formsy sends a single warning email
              to your account address with a direct link to upgrade via Dodo Payments.
            </p>
            <Link to="/docs" className="inline-block font-semibold text-primary underline underline-offset-4">
              Read the ingestion pipeline docs
            </Link>
          </div>
        </section>

        <section className="py-12">
          <h2 className="text-2xl font-semibold tracking-[-0.03em]">A few useful answers.</h2>
          <div className="mt-6 divide-y divide-border border-y border-border">
            {PRICING_FAQS.map((faq, idx) => {
              const open = openFaq === idx;
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left text-[15px] font-semibold"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                        open ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {open && (
                    <p className="pb-5 text-sm leading-relaxed text-muted-foreground">{faq.a}</p>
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
