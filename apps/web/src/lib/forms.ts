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
  submissionCount: number;
  lastResponse: string | null;
};
export const email: Field = { name: "email", type: "email", required: true };
export type Summary = Omit<Form, "fields"> & { fieldCount: number };
export type Item = { form: Pick<Form, "id" | "name">; entry: Entry };
