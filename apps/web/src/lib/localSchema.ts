import {
  fieldKeySchema,
  validateSubmissionPayload,
  MAX_SCHEMA_FIELDS,
} from "../../../../packages/shared/src/index";
import { z } from "zod";

export const kinds = [
  "text",
  "email",
  "textarea",
  "number",
  "url",
  "date",
  "phone",
  "boolean",
] as const;
export const shape = z
  .array(
    z
      .object({
        name: fieldKeySchema.refine(
          (key) => !(key in Object.prototype),
          "Choose a different field name",
        ),
        type: z.enum(kinds),
        required: z.boolean(),
        min: z.number().finite().optional(),
        max: z.number().finite().optional(),
      })
      .superRefine((f, ctx) => {
        if (f.min !== undefined && f.max !== undefined && f.min > f.max)
          ctx.addIssue({
            code: "custom",
            message: f.name + " minimum exceeds the maximum.",
          });
        if (
          f.type !== "number" &&
          [f.min, f.max].some(
            (n) =>
              n !== undefined && (!Number.isInteger(n) || n < 0 || n > 20000),
          )
        )
          ctx.addIssue({
            code: "custom",
            message: "Lengths must be whole numbers from 0 to 20,000.",
          });
      }),
  )
  .min(1)
  .max(MAX_SCHEMA_FIELDS)
  .refine(
    (fields) => new Set(fields.map((f) => f.name)).size === fields.length,
    "Each field needs a unique name.",
  );
export type Field = z.infer<typeof shape>[number];
export function validate(fields: Field[], payload: unknown) {
  if (!payload || Array.isArray(payload) || typeof payload !== "object")
    return { body: { error: "Send a JSON object" }, status: 400 };
  const extra = Object.keys(payload).filter(
    (key) => !fields.some((f) => f.name === key),
  );
  if (extra.length)
    return {
      body: { error: "Unexpected field: " + extra.join(", ") },
      status: 422,
    };
  const parsed = validateSubmissionPayload(
    fields.map((f) => ({
      ...f,
      key: f.name,
      label: f.name,
      sensitive: false,
      constraints:
        f.type === "number"
          ? { min: f.min, max: f.max }
          : { minLength: f.min, maxLength: f.max },
    })),
    "strict",
    payload as Record<string, unknown>,
    {},
  );
  if (!parsed.success)
    return { body: { errors: parsed.fieldErrors }, status: 422 };
  const values = Object.fromEntries(
    Object.entries(parsed.data)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)]),
  );
  return {
    body: {
      entry: { values, time: Date.now(), read: false, id: crypto.randomUUID() },
    },
    status: 201,
  };
}
