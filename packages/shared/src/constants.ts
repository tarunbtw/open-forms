export const FIELD_TYPES = [
  "text",
  "textarea",
  "email",
  "number",
  "boolean",
  "select",
  "multiselect",
  "url",
  "phone",
  "date",
  "json",
  "file",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

export const VALIDATION_MODES = ["strict", "strip", "passthrough"] as const;

export type ValidationMode = (typeof VALIDATION_MODES)[number];

export const DEFAULT_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "text/plain",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export const MAX_SCHEMA_FIELDS = 100;
