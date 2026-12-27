import type { Field } from "./localSchema";
export type { Field } from "./localSchema";
export type Entry = {
  id?: string;
  time: number;
  values: Record<string, string>;
  read: boolean;
};
export type Form = {
  version?: number;
  id: string;
  name: string;
  fields: Field[];
  entries: Entry[];
};
const key = "open-forms.demo.v1";
export const email: Field = { name: "email", type: "email", required: true };
export function loadForms(): Form[] {
  try {
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved);
  } catch {}
  const samples = [
    ["Maya Chen", "Would love to try the beta with my team."],
    ["Jon Bell", "Do you offer a self-hosted version?"],
    ["Ana Costa", "Thanks for the walkthrough yesterday!"],
    ["Sam Park", "Can we schedule a demo next week?"],
    ["Lea Roy", "Is there a way to export responses?"],
    ["Kai Brooks", "Interested in contributing to the docs."],
  ] as const;
  const entries = samples.map(([name, message], i) => ({
    time: Date.now() - [5, 32, 111, 386, 1460, 2940][i]! * 60000,
    read: i > 1,
    values: {
      name,
      email: name.split(" ")[0]!.toLowerCase() + "@example.com",
      message,
    },
  }));
  return [
    {
      id: "contact",
      name: "Contact",
      fields: [
        { name: "name", type: "text", required: true },
        email,
        { name: "message", type: "textarea", required: true },
      ],
      entries,
    },
    {
      id: "waitlist",
      name: "Beta waitlist",
      fields: [email],
      entries: entries
        .slice(2)
        .map((e) => ({ ...e, values: { email: e.values.email } })),
    },
  ];
}
export function saveForms(forms: Form[]) {
  localStorage.setItem(key, JSON.stringify(forms));
}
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
    ...fields.map((k) => e.values[k] ?? ""),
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
