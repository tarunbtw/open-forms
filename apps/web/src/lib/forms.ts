import type { Field } from "@open-forms/shared";
export type { Field } from "@open-forms/shared";
export type Entry = {
  id: string;
  time: number;
  read: boolean;
  version: number;
  values: Record<string, string | number | boolean>;
};
export type Draft = {
  name: string;
  fields: Field[];
  id?: string;
  version?: number;
};
export type LifecycleAction =
  "pause" | "resume" | "archive" | "restore" | "regenerate";
export type Form = Draft & {
  status: "active" | "paused" | "archived";
  archivedAt: string | null;
  endpointRotatedAt: string | null;
  updatedAt: string;
  id: string;
  version: number;
  publicId: string;
  entries: Entry[];
};
export const email: Field = { name: "email", type: "email", required: true };
function csvCell(value: string) {
  const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function download(form: Form, format: "json" | "csv") {
  const fields = Array.from(
    new Set(form.entries.flatMap((e) => Object.keys(e.values))),
  );
  const rows = form.entries.map((e) => [
    new Date(e.time).toISOString(),
    ...fields.map((k) => String(e.values[k] ?? "")),
  ]);
  const data =
    format === "json"
      ? JSON.stringify(form.entries, null, 2)
      : [["Submitted at", ...fields], ...rows]
          .map((row) => row.map(csvCell).join(","))
          .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data], {
      type: format === "json" ? "application/json" : "text/csv",
    }),
  );
  a.download = form.id + "." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
