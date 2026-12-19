import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Badge, CopyButton } from "../../components/ui/primitives";
import { API_BASE_URL } from "../../lib/config";
import { apiRequest } from "../../lib/rpc";
import type { FormRecord, SchemaVersionRecord } from "../../lib/types";
import { FormSettingsTab } from "./form-tabs/FormSettingsTab";
import { PlaygroundTab } from "./form-tabs/PlaygroundTab";
import { RejectionsTab } from "./form-tabs/RejectionsTab";
import { SchemaBuilderTab } from "./form-tabs/SchemaBuilderTab";
import { SubmissionsTab } from "./form-tabs/SubmissionsTab";
import { WebhooksTab } from "./form-tabs/WebhooksTab";

type FormTab =
  | "submissions"
  | "schema"
  | "playground"
  | "rejections"
  | "webhooks"
  | "settings";

const TABS: Array<{ id: FormTab; label: string }> = [
  { id: "submissions", label: "Submissions" },
  { id: "schema", label: "Schema Builder" },
  { id: "playground", label: "Playground" },
  { id: "rejections", label: "Rejections" },
  { id: "webhooks", label: "Webhooks" },
  { id: "settings", label: "Settings" },
];

export function FormDetailPage() {
  const { formId } = useParams({ from: "/dashboard/forms/$formId" });
  const [activeTab, setActiveTab] = useState<FormTab>("submissions");

  const formQuery = useQuery({
    queryKey: ["form", formId],
    queryFn: () =>
      apiRequest<{ form: FormRecord; activeSchema: SchemaVersionRecord | null }>(
        `/api/forms/${formId}`
      ),
  });

  if (formQuery.isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  const form = formQuery.data?.form;
  const activeSchema = formQuery.data?.activeSchema ?? null;

  if (!form) {
    return (
      <div className="rounded-2xl border border-border bg-card p-10 text-center">
        <p className="text-sm font-bold text-foreground">Form not found</p>
        <Link to="/dashboard/forms" className="mt-2 inline-block text-xs text-primary underline">
          Back to forms
        </Link>
      </div>
    );
  }

  const endpointUrl = `${API_BASE_URL}/v1/f/${form.publicId}`;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link
          to="/dashboard/forms"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to forms
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-bold tracking-[-0.03em] text-foreground">{form.name}</h1>
            <Badge tone={form.isActive ? "success" : "warning"}>
              {form.isActive ? "active" : "paused"}
            </Badge>
            <Badge tone="primary">{form.validationMode}</Badge>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5">
            <code className="max-w-[220px] truncate font-mono text-[11px] text-muted-foreground sm:max-w-none">
              {endpointUrl}
            </code>
            <CopyButton value={endpointUrl} label="Copy URL" />
          </div>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              activeTab === tab.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "submissions" && (
        <SubmissionsTab form={form} activeSchema={activeSchema} />
      )}
      {activeTab === "schema" && (
        <SchemaBuilderTab form={form} activeSchema={activeSchema} />
      )}
      {activeTab === "playground" && (
        <PlaygroundTab form={form} activeSchema={activeSchema} />
      )}
      {activeTab === "rejections" && <RejectionsTab form={form} />}
      {activeTab === "webhooks" && <WebhooksTab form={form} />}
      {activeTab === "settings" && <FormSettingsTab form={form} />}
    </div>
  );
}
