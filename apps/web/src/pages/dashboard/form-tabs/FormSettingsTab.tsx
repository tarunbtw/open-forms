import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { RefreshCw, Save, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  CAPTCHA_PROVIDERS,
  EMAIL_NOTIFY_MODES,
  type CaptchaProvider,
  type EmailNotifyMode,
} from "@formsy/shared";
import { Button, CopyButton, Input, Label } from "../../../components/ui/primitives";
import { apiRequest } from "../../../lib/rpc";
import type { FormRecord } from "../../../lib/types";

export function FormSettingsTab({ form }: { form: FormRecord }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [name, setName] = useState(form.name);
  const [isActive, setIsActive] = useState(form.isActive);
  const [originsText, setOriginsText] = useState(form.allowedOrigins.join("\n"));
  const [redirectUrl, setRedirectUrl] = useState(form.redirectUrl ?? "");
  const [honeypotField, setHoneypotField] = useState(form.honeypotField);
  const [captchaProvider, setCaptchaProvider] = useState<CaptchaProvider>(form.captchaProvider);
  const [captchaSiteKey, setCaptchaSiteKey] = useState(form.captchaSiteKey ?? "");
  const [captchaSecret, setCaptchaSecret] = useState("");
  const [rateLimit, setRateLimit] = useState(String(form.rateLimitPerIpPerMin));
  const [gdprAnonymizeIp, setGdprAnonymizeIp] = useState(form.gdprAnonymizeIp);
  const [retentionDays, setRetentionDays] = useState(
    form.retentionDays !== null ? String(form.retentionDays) : ""
  );
  const [emailNotifyMode, setEmailNotifyMode] = useState<EmailNotifyMode>(form.emailNotifyMode);
  const [recipientsText, setRecipientsText] = useState(form.emailRecipients.join(", "));
  const [cooldownMinutes, setCooldownMinutes] = useState(String(form.cooldownMinutes));

  const saveMutation = useMutation({
    mutationFn: () => {
      const allowedOrigins = originsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const emailRecipients = recipientsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const body: Record<string, unknown> = {
        name: name.trim(),
        isActive,
        allowedOrigins,
        redirectUrl: redirectUrl.trim() || null,
        honeypotField: honeypotField.trim() || "_gotcha",
        captchaProvider,
        captchaSiteKey: captchaSiteKey.trim() || null,
        gdprAnonymizeIp,
        retentionDays: retentionDays.trim() ? Number(retentionDays) : null,
        rateLimitPerIpPerMin: Number(rateLimit) || 10,
        emailNotifyMode,
        emailRecipients,
        cooldownMinutes: Number(cooldownMinutes) || 15,
      };
      if (captchaSecret.trim()) {
        body["captchaSecret"] = captchaSecret.trim();
      }
      return apiRequest<{ form: FormRecord }>(`/api/forms/${form.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      setCaptchaSecret("");
      void queryClient.invalidateQueries({ queryKey: ["form", form.id] });
      void queryClient.invalidateQueries({ queryKey: ["forms"] });
      toast.success("Settings saved");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    },
  });

  const rotateMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ form: FormRecord }>(`/api/forms/${form.id}/rotate-publishable-key`, {
        method: "POST",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["form", form.id] });
      toast.success("Publishable key rotated");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest(`/api/forms/${form.id}`, { method: "DELETE" }),
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: ["forms"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
      toast.success("Form deleted");
      await navigate({ to: "/dashboard/forms" });
    },
  });

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-6">
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-zinc-950">General & Allowed Origins</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Form Name</Label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>Safe Redirect URL (for HTML form posts)</Label>
              <Input
                type="url"
                placeholder="https://acme.dev/thanks"
                value={redirectUrl}
                onChange={(e) => setRedirectUrl(e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label>Allowed Origins (one exact origin per line)</Label>
            <textarea
              rows={3}
              placeholder={"https://acme.dev\nhttp://localhost:5173"}
              value={originsText}
              onChange={(e) => setOriginsText(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-xs outline-none focus:border-zinc-900"
            />
            <p className="mt-1 text-[11px] text-zinc-500">
              Mandatory for browser posts. Server proxy requests with a secret key bypass CORS.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Form endpoint active (uncheck to pause ingestion)
          </label>
        </div>

        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-zinc-950">Anti-Bot & Rate Limiting</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>Honeypot Field Name</Label>
              <Input
                className="font-mono text-xs"
                value={honeypotField}
                onChange={(e) => setHoneypotField(e.target.value)}
              />
            </div>
            <div>
              <Label>Per-IP Rate Limit (req / min)</Label>
              <Input
                type="number"
                min={1}
                max={300}
                value={rateLimit}
                onChange={(e) => setRateLimit(e.target.value)}
              />
            </div>
            <div>
              <Label>CAPTCHA Provider</Label>
              <select
                value={captchaProvider}
                onChange={(e) => setCaptchaProvider(e.target.value as CaptchaProvider)}
                className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm outline-none focus:border-zinc-900"
              >
                {CAPTCHA_PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {captchaProvider !== "none" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>CAPTCHA Site Key</Label>
                <Input
                  value={captchaSiteKey}
                  onChange={(e) => setCaptchaSiteKey(e.target.value)}
                />
              </div>
              <div>
                <Label>
                  CAPTCHA Secret Key {form.hasCaptchaSecret ? "(configured)" : ""}
                </Label>
                <Input
                  type="password"
                  placeholder={form.hasCaptchaSecret ? "Leave blank to keep existing" : "Enter secret"}
                  value={captchaSecret}
                  onChange={(e) => setCaptchaSecret(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950">
              Owner Email Notifications (No Submitter Emails)
            </h3>
            <p className="text-xs text-zinc-500">
              Instant cooldown sends one alert, then batches any burst traffic into a single
              summary email.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Notification Mode</Label>
              <select
                value={emailNotifyMode}
                onChange={(e) => setEmailNotifyMode(e.target.value as EmailNotifyMode)}
                className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm outline-none focus:border-zinc-900"
              >
                {EMAIL_NOTIFY_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Cooldown Window (minutes)</Label>
              <Input
                type="number"
                min={1}
                max={1440}
                value={cooldownMinutes}
                onChange={(e) => setCooldownMinutes(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label>Owner Recipients (comma-separated)</Label>
            <Input
              placeholder="owner@company.com, ops@company.com"
              value={recipientsText}
              onChange={(e) => setRecipientsText(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-zinc-950">Privacy & Retention</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Retention Days (blank = plan default)</Label>
              <Input
                type="number"
                min={1}
                max={3650}
                placeholder="30"
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700">
                <input
                  type="checkbox"
                  checked={gdprAnonymizeIp}
                  onChange={(e) => setGdprAnonymizeIp(e.target.checked)}
                />
                GDPR IP anonymization (mask /24 and /48)
              </label>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={saveMutation.isPending}>
            <Save className="h-3.5 w-3.5" />
            {saveMutation.isPending ? "Saving..." : "Save Settings"}
          </Button>
        </div>
      </form>

      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-zinc-950">Publishable Browser Key</h3>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <code className="break-all rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-800 border border-zinc-200">
            {form.publishableKey}
          </code>
          <div className="flex items-center gap-2">
            <CopyButton value={form.publishableKey} />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => rotateMutation.mutate()}
              disabled={rotateMutation.isPending}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Rotate
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-rose-900">Delete Form</h3>
          <p className="text-xs text-rose-700">
            Permanently deletes this form, all submissions, R2 files, and webhooks.
          </p>
        </div>
        <Button
          variant="danger"
          size="sm"
          onClick={() => {
            if (window.confirm(`Delete "${form.name}" and all its data?`)) {
              deleteMutation.mutate();
            }
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete Form
        </Button>
      </div>
    </div>
  );
}
