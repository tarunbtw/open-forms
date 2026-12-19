import { Resend } from "resend";

export interface EmailSendParams {
  apiKey: string;
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}

export interface EmailSendResult {
  ok: boolean;
  id?: string;
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendResendEmail(params: EmailSendParams): Promise<EmailSendResult> {
  if (params.to.length === 0) {
    return { ok: true };
  }
  const resend = new Resend(params.apiKey);
  try {
    const result = await resend.emails.send({
      from: params.from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
    if (result.error) {
      return { ok: false, error: result.error.message };
    }
    return result.data?.id ? { ok: true, id: result.data.id } : { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to send email via Resend",
    };
  }
}

export function renderAuthEmailTemplate(params: {
  heading: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
}): { html: string; text: string } {
  const safeHeading = escapeHtml(params.heading);
  const safeBody = escapeHtml(params.body);
  const safeLabel = escapeHtml(params.ctaLabel);
  const safeUrl = escapeHtml(params.ctaUrl);
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;">
  <div style="font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#475569;margin-bottom:20px;">Formsy</div>
  <h1 style="font-size:20px;margin:0 0 12px 0;color:#0f172a;">${safeHeading}</h1>
  <p style="font-size:14px;line-height:1.6;color:#334155;margin:0 0 24px 0;">${safeBody}</p>
  <a href="${safeUrl}" style="display:inline-block;padding:11px 18px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:7px;font-size:14px;font-weight:600;">${safeLabel}</a>
  <p style="font-size:12px;color:#64748b;margin:24px 0 0 0;word-break:break-all;">If the button does not work, open: ${safeUrl}</p>
</div>`;
  const text = `${params.heading}\n\n${params.body}\n\n${params.ctaLabel}: ${params.ctaUrl}`;
  return { html, text };
}

export function renderSubmissionAlertTemplate(params: {
  formName: string;
  fields: Array<{ label: string; value: string }>;
  dashboardUrl: string;
  encryptedFieldCount: number;
}): { subject: string; html: string; text: string } {
  const subject = `New submission on ${params.formName}`;
  const rowsHtml = params.fields
    .slice(0, 12)
    .map(
      (f) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#475569;font-weight:600;width:36%;vertical-align:top;">${escapeHtml(f.label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;word-break:break-word;">${escapeHtml(f.value.slice(0, 500))}</td></tr>`
    )
    .join("");
  const encryptedNoteHtml =
    params.encryptedFieldCount > 0
      ? `<p style="font-size:12px;color:#64748b;margin:14px 0 0 0;">${params.encryptedFieldCount} sensitive encrypted field(s) are redacted from email. View them decrypted inside the dashboard.</p>`
      : "";
  const safeUrl = escapeHtml(params.dashboardUrl);
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:580px;margin:0 auto;padding:28px 24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;">
  <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#475569;margin-bottom:10px;">Formsy Alert</div>
  <h1 style="font-size:18px;margin:0 0 18px 0;color:#0f172a;">New submission on ${escapeHtml(params.formName)}</h1>
  <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:6px;">${rowsHtml}</table>
  ${encryptedNoteHtml}
  <div style="margin-top:22px;">
    <a href="${safeUrl}" style="display:inline-block;padding:10px 16px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:7px;font-size:13px;font-weight:600;">Open in Dashboard</a>
  </div>
</div>`;
  const textRows = params.fields
    .slice(0, 12)
    .map((f) => `${f.label}: ${f.value.slice(0, 500)}`)
    .join("\n");
  const encryptedText =
    params.encryptedFieldCount > 0
      ? `\n\n(${params.encryptedFieldCount} sensitive encrypted field(s) redacted from email)`
      : "";
  const text = `${subject}\n\n${textRows}${encryptedText}\n\nOpen dashboard: ${params.dashboardUrl}`;
  return { subject, html, text };
}

export function renderDigestTemplate(params: {
  formName: string;
  count: number;
  windowLabel: string;
  previews: string[];
  dashboardUrl: string;
}): { subject: string; html: string; text: string } {
  const subject = `${params.count} new submission${params.count === 1 ? "" : "s"} on ${params.formName}`;
  const listHtml = params.previews
    .slice(0, 10)
    .map(
      (line) =>
        `<li style="padding:8px 0;border-bottom:1px solid #e2e8f0;font-size:13px;color:#1e293b;">${escapeHtml(line.slice(0, 240))}</li>`
    )
    .join("");
  const safeUrl = escapeHtml(params.dashboardUrl);
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:580px;margin:0 auto;padding:28px 24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;">
  <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#475569;margin-bottom:10px;">Formsy Digest (${escapeHtml(params.windowLabel)})</div>
  <h1 style="font-size:18px;margin:0 0 8px 0;color:#0f172a;">${escapeHtml(subject)}</h1>
  <p style="font-size:13px;color:#475569;margin:0 0 18px 0;">Batched into one summary to keep your inbox quiet.</p>
  <ul style="list-style:none;padding:0;margin:0 0 20px 0;">${listHtml}</ul>
  <a href="${safeUrl}" style="display:inline-block;padding:10px 16px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:7px;font-size:13px;font-weight:600;">Review Unread Inbox</a>
</div>`;
  const text = `${subject} (${params.windowLabel})\n\n${params.previews.slice(0, 10).map((p) => `- ${p}`).join("\n")}\n\nOpen dashboard: ${params.dashboardUrl}`;
  return { subject, html, text };
}

export function renderQuotaWarningTemplate(params: {
  percent: 80 | 100;
  used: number;
  limit: number;
  planName: string;
  billingUrl: string;
}): { subject: string; html: string; text: string } {
  const subject =
    params.percent === 100
      ? `Formsy monthly quota reached (100% of ${params.planName})`
      : `Formsy monthly quota at 80% (${params.planName})`;
  const message =
    params.percent === 100
      ? `Your account has reached ${params.used.toLocaleString()} / ${params.limit.toLocaleString()} clean submissions this month. New submissions are currently rejected with HTTP 429 until the next billing cycle or a plan upgrade.`
      : `Your account has used ${params.used.toLocaleString()} / ${params.limit.toLocaleString()} clean submissions this month. Upgrade before reaching 100% to avoid rejected submissions.`;
  const safeUrl = escapeHtml(params.billingUrl);
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:520px;margin:0 auto;padding:28px 24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;">
  <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${params.percent === 100 ? "#b91c1c" : "#b45309"};margin-bottom:10px;">Quota Notice</div>
  <h1 style="font-size:18px;margin:0 0 12px 0;color:#0f172a;">${escapeHtml(subject)}</h1>
  <p style="font-size:14px;line-height:1.6;color:#334155;margin:0 0 22px 0;">${escapeHtml(message)}</p>
  <a href="${safeUrl}" style="display:inline-block;padding:10px 16px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:7px;font-size:13px;font-weight:600;">Manage Billing</a>
</div>`;
  const text = `${subject}\n\n${message}\n\nManage billing: ${params.billingUrl}`;
  return { subject, html, text };
}
