import { Play } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge, Button, CodeBlock, Input, Label } from "../../../components/ui/primitives";
import { apiRequest } from "../../../lib/rpc";
import type { FormRecord, SchemaVersionRecord } from "../../../lib/types";

interface PlaygroundResult {
  httpStatus: number;
  latencyMs: number;
  body: Record<string, unknown>;
}

export function PlaygroundTab({
  form,
  activeSchema,
}: {
  form: FormRecord;
  activeSchema: SchemaVersionRecord | null;
}) {
  const fields = activeSchema?.fields ?? [];
  const [values, setValues] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [extraKey, setExtraKey] = useState("");
  const [extraValue, setExtraValue] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<PlaygroundResult | null>(null);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const hasFileField = fields.some((f) => f.type === "file" && files[f.key]);
      let res: PlaygroundResult;
      if (hasFileField) {
        const fd = new FormData();
        for (const field of fields) {
          if (field.type === "file") {
            const file = files[field.key];
            if (file) fd.append(field.key, file);
            continue;
          }
          const val = values[field.key];
          if (val !== undefined && val !== "") {
            fd.append(field.key, val);
          }
        }
        if (extraKey.trim()) {
          fd.append(extraKey.trim(), extraValue);
        }
        res = await apiRequest<PlaygroundResult>(`/api/forms/${form.id}/playground`, {
          method: "POST",
          body: fd,
        });
      } else {
        const body: Record<string, unknown> = {};
        for (const field of fields) {
          if (field.type === "file") continue;
          const val = values[field.key];
          if (val !== undefined && val !== "") {
            body[field.key] = val;
          }
        }
        if (extraKey.trim()) {
          body[extraKey.trim()] = extraValue;
        }
        res = await apiRequest<PlaygroundResult>(`/api/forms/${form.id}/playground`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      }
      setResult(res);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        onSubmit={(e) => void handleSend(e)}
        className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
      >
        <div>
          <h3 className="text-sm font-semibold text-zinc-950">Live Test Submission</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Executes the real schema validator, anti-bot scorer, R2 uploader, and outbox pipeline.
          </p>
        </div>

        {fields.length === 0 ? (
          <p className="text-xs text-zinc-500">Add fields in Schema Builder to test payloads.</p>
        ) : (
          fields.map((field) => (
            <div key={field.key}>
              <Label>
                {field.label}
                <span className="ml-1.5 font-mono text-[11px] font-normal text-zinc-400">
                  {field.key} ({field.type})
                </span>
                {field.required && <span className="ml-1 text-rose-600">*</span>}
              </Label>
              {field.type === "textarea" ? (
                <textarea
                  rows={3}
                  className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                  value={values[field.key] ?? ""}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                />
              ) : field.type === "file" ? (
                <Input
                  type="file"
                  onChange={(e) =>
                    setFiles((prev) => ({
                      ...prev,
                      [field.key]: e.target.files?.[0] ?? null,
                    }))
                  }
                />
              ) : field.type === "select" ? (
                <select
                  className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm outline-none focus:border-zinc-900"
                  value={values[field.key] ?? ""}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                >
                  <option value="">Select...</option>
                  {(field.constraints?.options ?? []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  type={
                    field.type === "email"
                      ? "email"
                      : field.type === "number"
                        ? "number"
                        : field.type === "date"
                          ? "date"
                          : "text"
                  }
                  placeholder={field.type === "boolean" ? "true / false" : field.label}
                  value={values[field.key] ?? ""}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                />
              )}
            </div>
          ))
        )}

        <div className="border-t border-zinc-100 pt-4">
          <Label>Inject extra undeclared field (test strict / strip / honeypot)</Label>
          <div className="grid grid-cols-2 gap-2">
            <Input
              placeholder="_gotcha or extra"
              value={extraKey}
              onChange={(e) => setExtraKey(e.target.value)}
            />
            <Input
              placeholder="Value"
              value={extraValue}
              onChange={(e) => setExtraValue(e.target.value)}
            />
          </div>
        </div>

        <Button type="submit" disabled={sending} className="w-full">
          <Play className="h-3.5 w-3.5" />
          {sending ? "Sending..." : "Send Test Request"}
        </Button>
      </form>

      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-950">Response Inspector</h3>
          {result && (
            <div className="flex items-center gap-2">
              <Badge
                tone={
                  result.httpStatus >= 200 && result.httpStatus < 300
                    ? "success"
                    : "danger"
                }
              >
                HTTP {result.httpStatus}
              </Badge>
              <span className="tabular-nums font-mono text-[11px] text-zinc-500">
                {result.latencyMs}ms
              </span>
            </div>
          )}
        </div>
        {result ? (
          <CodeBlock
            filename="response.json"
            code={JSON.stringify(result.body, null, 2)}
          />
        ) : (
          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50 text-xs text-zinc-400">
            Fire a test request to inspect HTTP status, latency, and validation output.
          </div>
        )}
      </div>
    </div>
  );
}
