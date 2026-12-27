import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  FIELD_TYPES,
  VALIDATION_MODES,
  type FieldType,
  type FormFieldDefinition,
  type ValidationMode,
} from "@open-forms/shared";
import { Badge, Button, CodeBlock, Input, Label } from "../../../components/ui/primitives";
import { apiRequest } from "../../../lib/rpc";
import {
  buildEnvSnippet,
  buildHtmlSnippet,
  buildReactFetchSnippet,
  buildServerProxySnippet,
} from "../../../lib/snippets";
import type { FormRecord, SchemaVersionRecord } from "../../../lib/types";

type SnippetKind = "env" | "react" | "proxy" | "html";

export function SchemaBuilderTab({
  form,
  activeSchema,
}: {
  form: FormRecord;
  activeSchema: SchemaVersionRecord | null;
}) {
  const queryClient = useQueryClient();
  const [editorMode, setEditorMode] = useState<"visual" | "json">("visual");
  const [validationMode, setValidationMode] = useState<ValidationMode>(form.validationMode);
  const [fields, setFields] = useState<FormFieldDefinition[]>(activeSchema?.fields ?? []);
  const [jsonDraft, setJsonDraft] = useState(
    JSON.stringify(activeSchema?.fields ?? [], null, 2)
  );
  const [snippetTab, setSnippetTab] = useState<SnippetKind>("react");

  const versionsQuery = useQuery({
    queryKey: ["form-schemas", form.id],
    queryFn: () =>
      apiRequest<{ versions: SchemaVersionRecord[] }>(`/api/forms/${form.id}/schemas`),
  });

  const saveMutation = useMutation({
    mutationFn: (payload: { fields: FormFieldDefinition[]; validationMode: ValidationMode }) =>
      apiRequest<{ version: SchemaVersionRecord; form: FormRecord }>(
        `/api/forms/${form.id}/schemas`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      ),
    onSuccess: (data) => {
      setFields(data.version.fields);
      setJsonDraft(JSON.stringify(data.version.fields, null, 2));
      void queryClient.invalidateQueries({ queryKey: ["form", form.id] });
      void queryClient.invalidateQueries({ queryKey: ["form-schemas", form.id] });
      toast.success(`Published schema v${data.version.version}`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to publish schema");
    },
  });

  const updateField = (index: number, patch: Partial<FormFieldDefinition>) => {
    setFields((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
  };

  const addField = () => {
    const idx = fields.length + 1;
    setFields((prev) => [
      ...prev,
      {
        key: `field_${idx}`,
        label: `Field ${idx}`,
        type: "text",
        required: false,
        sensitive: false,
      },
    ]);
  };

  const moveField = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= fields.length) return;
    setFields((prev) => {
      const next = [...prev];
      const temp = next[index]!;
      next[index] = next[target]!;
      next[target] = temp;
      return next;
    });
  };

  const removeField = (index: number) => {
    setFields((prev) => prev.filter((_, i) => i !== index));
  };

  const switchMode = (next: "visual" | "json") => {
    if (next === "json") {
      setJsonDraft(JSON.stringify(fields, null, 2));
      setEditorMode("json");
      return;
    }
    try {
      const parsed = JSON.parse(jsonDraft) as FormFieldDefinition[];
      if (Array.isArray(parsed)) {
        setFields(parsed);
      }
      setEditorMode("visual");
    } catch {
      toast.error("Fix invalid JSON before switching back to visual mode");
    }
  };

  const handlePublish = () => {
    let payloadFields = fields;
    if (editorMode === "json") {
      try {
        payloadFields = JSON.parse(jsonDraft) as FormFieldDefinition[];
      } catch {
        toast.error("Schema JSON is invalid");
        return;
      }
    }
    saveMutation.mutate({ fields: payloadFields, validationMode });
  };

  const snippetCode =
    snippetTab === "env"
      ? buildEnvSnippet(form.publicId, form.publishableKey)
      : snippetTab === "html"
        ? buildHtmlSnippet(form.publicId, fields, form.honeypotField)
        : snippetTab === "proxy"
          ? buildServerProxySnippet(form.publicId, fields)
          : buildReactFetchSnippet(form.publicId, form.publishableKey, fields);

  const snippetFile =
    snippetTab === "env"
      ? ".env"
      : snippetTab === "html"
        ? "form.html"
        : snippetTab === "proxy"
          ? "app/api/contact/route.ts"
          : "submit.ts";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-[26px] border border-border bg-muted p-0.5">
            <button
              type="button"
              onClick={() => switchMode("visual")}
              className={`rounded-[22px] px-3 py-1 text-xs font-semibold ${
                editorMode === "visual"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Visual
            </button>
            <button
              type="button"
              onClick={() => switchMode("json")}
              className={`rounded-[22px] px-3 py-1 text-xs font-semibold ${
                editorMode === "json"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              JSON
            </button>
          </div>

          <select
            value={validationMode}
            onChange={(e) => setValidationMode(e.target.value as ValidationMode)}
            className="h-8 rounded-[26px] border border-border bg-card px-3 text-xs font-semibold text-foreground outline-none focus:border-primary"
          >
            {VALIDATION_MODES.map((m) => (
              <option key={m} value={m}>
                Mode: {m}
              </option>
            ))}
          </select>

          <Badge tone="neutral">
            Active v{versionsQuery.data?.versions[0]?.version ?? 1}
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          {editorMode === "visual" && (
            <Button variant="secondary" size="sm" onClick={addField}>
              <Plus className="h-3.5 w-3.5" />
              Add field
            </Button>
          )}
          <Button size="sm" onClick={handlePublish} disabled={saveMutation.isPending}>
            <Save className="h-3.5 w-3.5" />
            {saveMutation.isPending ? "Publishing..." : "Publish Schema"}
          </Button>
        </div>
      </div>

      {editorMode === "json" ? (
        <textarea
          value={jsonDraft}
          onChange={(e) => setJsonDraft(e.target.value)}
          spellCheck={false}
          className="h-96 w-full rounded-2xl border border-border bg-card p-4 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-primary"
        />
      ) : (
        <div className="space-y-3">
          {fields.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
              No fields defined. Add a field to compile a strict Zod validator for this endpoint.
            </div>
          ) : (
            fields.map((field, index) => (
              <div
                key={`${index}-${field.key}`}
                className="rounded-2xl border border-border bg-card p-4"
              >
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <Label>Key</Label>
                    <Input
                      className="font-mono text-xs"
                      value={field.key}
                      onChange={(e) => updateField(index, { key: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Label>Label</Label>
                    <Input
                      value={field.label}
                      onChange={(e) => updateField(index, { label: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Label>Type</Label>
                    <select
                      value={field.type}
                      onChange={(e) => {
                        const nextType = e.target.value as FieldType;
                        updateField(index, {
                          type: nextType,
                          sensitive: nextType === "file" ? false : field.sensitive,
                          constraints:
                            nextType === "select" || nextType === "multiselect"
                              ? { ...field.constraints, options: field.constraints?.options ?? ["Option 1", "Option 2"] }
                              : field.constraints,
                        });
                      }}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm text-zinc-950 outline-none focus:border-zinc-900"
                    >
                      {FIELD_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end justify-between gap-2 sm:col-span-3">
                    <div className="flex flex-col gap-1">
                      <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(e) => updateField(index, { required: e.target.checked })}
                        />
                        Required
                      </label>
                      {field.type !== "file" && (
                        <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700">
                          <input
                            type="checkbox"
                            checked={field.sensitive}
                            onChange={(e) => updateField(index, { sensitive: e.target.checked })}
                          />
                          Encrypt (AES)
                        </label>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveField(index, -1)}
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                        aria-label="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveField(index, 1)}
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                        aria-label="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeField(index)}
                        className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Delete field"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {(field.type === "select" || field.type === "multiselect") && (
                  <div className="mt-3">
                    <Label>Options (comma-separated)</Label>
                    <Input
                      value={(field.constraints?.options ?? []).join(", ")}
                      onChange={(e) =>
                        updateField(index, {
                          constraints: {
                            ...field.constraints,
                            options: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          },
                        })
                      }
                    />
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Integration Snippets</h3>
            <p className="text-xs text-muted-foreground">
              Auto-generated from your current schema fields.
            </p>
          </div>
          <div className="flex flex-wrap gap-1 rounded-[26px] border border-border bg-muted p-0.5">
            {(["env", "react", "proxy", "html"] as SnippetKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSnippetTab(k)}
                className={`rounded-[22px] px-3 py-1 text-xs font-semibold uppercase ${
                  snippetTab === k
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>
        <CodeBlock filename={snippetFile} code={snippetCode} />
      </div>
    </div>
  );
}
