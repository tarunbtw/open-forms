import { z } from "zod";
import {
  DEFAULT_ALLOWED_MIME_TYPES,
  FIELD_TYPES,
  MAX_SCHEMA_FIELDS,
  VALIDATION_MODES,
  type ValidationMode,
} from "./constants";

export const fieldKeySchema = z
  .string()
  .min(1, "Field key is required")
  .max(64, "Field key must be at most 64 characters")
  .regex(
    /^[a-zA-Z][a-zA-Z0-9_]*$/,
    "Field key must start with a letter and contain only letters, numbers, or underscores"
  );

export const fieldConstraintsSchema = z
  .object({
    minLength: z.number().int().min(0).max(100_000).optional(),
    maxLength: z.number().int().min(1).max(100_000).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    pattern: z.string().max(256).optional(),
    options: z.array(z.string().min(1).max(200)).max(200).optional(),
    allowedMimeTypes: z.array(z.string().min(3).max(128)).max(50).optional(),
    maxFileBytes: z.number().int().min(1024).max(100 * 1024 * 1024).optional(),
    maxFiles: z.number().int().min(1).max(10).optional(),
  })
  .strict()
  .optional();

export const formFieldDefinitionSchema = z
  .object({
    key: fieldKeySchema,
    label: z.string().min(1).max(120),
    type: z.enum(FIELD_TYPES),
    required: z.boolean().default(false),
    sensitive: z.boolean().default(false),
    description: z.string().max(300).optional(),
    constraints: fieldConstraintsSchema,
  })
  .superRefine((field, ctx) => {
    if (field.type === "file" && field.sensitive) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sensitive"],
        message: "File fields cannot be marked sensitive; attachments are stored privately in R2",
      });
    }
    if ((field.type === "select" || field.type === "multiselect") && (!field.constraints?.options || field.constraints.options.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["constraints", "options"],
        message: "Select and multiselect fields must define at least one option",
      });
    }
    if (field.constraints?.pattern) {
      try {
        new RegExp(field.constraints.pattern);
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["constraints", "pattern"],
          message: "Pattern must be a valid regular expression",
        });
      }
    }
    if (
      field.constraints?.minLength !== undefined &&
      field.constraints?.maxLength !== undefined &&
      field.constraints.minLength > field.constraints.maxLength
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["constraints", "minLength"],
        message: "minLength cannot exceed maxLength",
      });
    }
    if (
      field.constraints?.min !== undefined &&
      field.constraints?.max !== undefined &&
      field.constraints.min > field.constraints.max
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["constraints", "min"],
        message: "min cannot exceed max",
      });
    }
  });

export type FormFieldDefinition = z.infer<typeof formFieldDefinitionSchema>;
export type FieldConstraints = NonNullable<FormFieldDefinition["constraints"]>;

export const formSchemaDefinitionSchema = z
  .object({
    fields: z.array(formFieldDefinitionSchema).max(MAX_SCHEMA_FIELDS),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.fields.forEach((field, index) => {
      if (seen.has(field.key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fields", index, "key"],
          message: `Duplicate field key "${field.key}"`,
        });
      }
      seen.add(field.key);
    });
  });

export type FormSchemaDefinition = z.infer<typeof formSchemaDefinitionSchema>;

export const validationModeSchema = z.enum(VALIDATION_MODES);

export interface CompiledValidationResult {
  success: boolean;
  data: Record<string, unknown>;
  fieldErrors: Record<string, string[]>;
}

const PHONE_REGEX = /^[+]?[0-9\s().-]{7,25}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

function buildStringFieldSchema(field: FormFieldDefinition, isEmail = false, isUrl = false): z.ZodTypeAny {
  let base = z.string({
    required_error: `${field.label} is required`,
    invalid_type_error: `${field.label} must be text`,
  });

  if (field.required) {
    base = base.min(1, `${field.label} is required`);
  }

  if (isEmail) {
    base = base.email(`${field.label} must be a valid email address`);
  }

  if (isUrl) {
    base = base.url(`${field.label} must be a valid URL`);
  }

  if (field.type === "phone") {
    base = base.regex(PHONE_REGEX, `${field.label} must be a valid phone number`);
  }

  const constraints = field.constraints;
  if (constraints?.minLength !== undefined) {
    base = base.min(
      constraints.minLength,
      `${field.label} must be at least ${constraints.minLength} characters`
    );
  }
  if (constraints?.maxLength !== undefined) {
    base = base.max(
      constraints.maxLength,
      `${field.label} must be at most ${constraints.maxLength} characters`
    );
  } else if (field.type === "text" || field.type === "email" || field.type === "url") {
    base = base.max(2_000, `${field.label} exceeds maximum length`);
  } else if (field.type === "textarea") {
    base = base.max(20_000, `${field.label} exceeds maximum length`);
  }

  if (constraints?.pattern) {
    const regex = new RegExp(constraints.pattern);
    base = base.regex(regex, `${field.label} format is invalid`);
  }

  let schema: z.ZodTypeAny = base;
  if (isUrl) {
    schema = schema.refine(
      (val) => typeof val === "string" && (val.startsWith("http://") || val.startsWith("https://")),
      `${field.label} must use http or https`
    );
  }
  if (field.type === "date") {
    schema = schema.refine(
      (val) => typeof val === "string" && ISO_DATE_REGEX.test(val) && !Number.isNaN(Date.parse(val)),
      `${field.label} must be a valid date`
    );
  }

  if (!field.required) {
    return z.preprocess(
      (val) => (val === "" || val === null ? undefined : val),
      schema.optional()
    );
  }

  return z.preprocess((val) => (typeof val === "string" ? val.trim() : val), schema);
}

function buildNumberFieldSchema(field: FormFieldDefinition): z.ZodTypeAny {
  let base = z.number({
    required_error: `${field.label} is required`,
    invalid_type_error: `${field.label} must be a valid number`,
  }).finite(`${field.label} must be a finite number`);

  if (field.constraints?.min !== undefined) {
    base = base.min(field.constraints.min, `${field.label} must be at least ${field.constraints.min}`);
  }
  if (field.constraints?.max !== undefined) {
    base = base.max(field.constraints.max, `${field.label} must be at most ${field.constraints.max}`);
  }

  const coerce = (val: unknown): unknown => {
    if (val === "" || val === null || val === undefined) {
      return undefined;
    }
    if (typeof val === "number") {
      return val;
    }
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed === "") return undefined;
      const parsed = Number(trimmed);
      return Number.isNaN(parsed) ? val : parsed;
    }
    return val;
  };

  return z.preprocess(coerce, field.required ? base : base.optional());
}

function buildBooleanFieldSchema(field: FormFieldDefinition): z.ZodTypeAny {
  const base = z.boolean({
    required_error: `${field.label} is required`,
    invalid_type_error: `${field.label} must be true or false`,
  });

  const coerce = (val: unknown): unknown => {
    if (val === "" || val === null || val === undefined) {
      return undefined;
    }
    if (typeof val === "boolean") {
      return val;
    }
    if (typeof val === "string") {
      const normalized = val.trim().toLowerCase();
      if (normalized === "true" || normalized === "1" || normalized === "on" || normalized === "yes") {
        return true;
      }
      if (normalized === "false" || normalized === "0" || normalized === "off" || normalized === "no") {
        return false;
      }
    }
    if (val === 1) return true;
    if (val === 0) return false;
    return val;
  };

  return z.preprocess(coerce, field.required ? base : base.optional());
}

function buildSelectFieldSchema(field: FormFieldDefinition): z.ZodTypeAny {
  const options = field.constraints?.options ?? [];
  const optionSet = new Set(options);
  const base = z
    .string({
      required_error: `${field.label} is required`,
      invalid_type_error: `${field.label} must be one of the allowed options`,
    })
    .refine(
      (val) => optionSet.has(val),
      `${field.label} must be one of: ${options.join(", ")}`
    );

  return z.preprocess(
    (val) => (val === "" || val === null ? undefined : val),
    field.required ? base : base.optional()
  );
}

function buildMultiselectFieldSchema(field: FormFieldDefinition): z.ZodTypeAny {
  const options = field.constraints?.options ?? [];
  const optionSet = new Set(options);
  let base = z
    .array(
      z.string().refine(
        (val) => optionSet.has(val),
        `${field.label} contains an invalid option`
      ),
      {
        required_error: `${field.label} is required`,
        invalid_type_error: `${field.label} must be an array of options`,
      }
    );

  if (field.required) {
    base = base.min(1, `${field.label} requires at least one selection`);
  }

  const coerce = (val: unknown): unknown => {
    if (val === "" || val === null || val === undefined) {
      return undefined;
    }
    if (Array.isArray(val)) {
      return val;
    }
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed.startsWith("[")) {
        try {
          const parsed: unknown = JSON.parse(trimmed);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          return [trimmed];
        }
      }
      return [trimmed];
    }
    return val;
  };

  return z.preprocess(coerce, field.required ? base : base.optional());
}

function buildJsonFieldSchema(field: FormFieldDefinition): z.ZodTypeAny {
  const coerce = (val: unknown): unknown => {
    if (val === "" || val === null || val === undefined) {
      return undefined;
    }
    if (typeof val === "string") {
      try {
        return JSON.parse(val);
      } catch {
        return Symbol("invalid_json");
      }
    }
    return val;
  };

  const base = z.any().refine(
    (val) => typeof val !== "symbol" && val !== undefined,
    `${field.label} must be valid JSON`
  );

  if (!field.required) {
    return z.preprocess(
      coerce,
      z
        .any()
        .refine((val) => typeof val !== "symbol", `${field.label} must be valid JSON`)
        .optional()
    );
  }

  return z.preprocess(coerce, base);
}

function buildFieldSchema(field: FormFieldDefinition): z.ZodTypeAny {
  switch (field.type) {
    case "text":
    case "textarea":
    case "phone":
    case "date":
      return buildStringFieldSchema(field);
    case "email":
      return buildStringFieldSchema(field, true, false);
    case "url":
      return buildStringFieldSchema(field, false, true);
    case "number":
      return buildNumberFieldSchema(field);
    case "boolean":
      return buildBooleanFieldSchema(field);
    case "select":
      return buildSelectFieldSchema(field);
    case "multiselect":
      return buildMultiselectFieldSchema(field);
    case "json":
      return buildJsonFieldSchema(field);
    case "file":
      return z.any().optional();
  }
}

export function compileFormSchema(
  fields: readonly FormFieldDefinition[],
  validationMode: ValidationMode
): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const field of fields) {
    if (field.type === "file") {
      continue;
    }
    shape[field.key] = buildFieldSchema(field);
  }

  const baseObject = z.object(shape);
  if (validationMode === "strict") {
    return baseObject.strict() as unknown as z.ZodObject<Record<string, z.ZodTypeAny>>;
  }
  if (validationMode === "passthrough") {
    return baseObject.passthrough() as unknown as z.ZodObject<Record<string, z.ZodTypeAny>>;
  }
  return baseObject.strip() as unknown as z.ZodObject<Record<string, z.ZodTypeAny>>;
}

export function validateSubmissionPayload(
  fields: readonly FormFieldDefinition[],
  validationMode: ValidationMode,
  rawPayload: Record<string, unknown>,
  uploadedFileCounts: Record<string, number>
): CompiledValidationResult {
  const compiled = compileFormSchema(fields, validationMode);
  const parsed = compiled.safeParse(rawPayload);
  const fieldErrors: Record<string, string[]> = {};

  const pushError = (key: string, message: string): void => {
    const existing = fieldErrors[key];
    if (existing) {
      if (!existing.includes(message)) {
        existing.push(message);
      }
      return;
    }
    fieldErrors[key] = [message];
  };

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (issue.code === z.ZodIssueCode.unrecognized_keys) {
        for (const unknownKey of issue.keys) {
          pushError(unknownKey, `Unknown field "${unknownKey}" is not defined in form schema`);
        }
        continue;
      }
      const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
      pushError(key, issue.message);
    }
  }

  for (const field of fields) {
    if (field.type !== "file") {
      continue;
    }
    const count = uploadedFileCounts[field.key] ?? 0;
    const maxFiles = field.constraints?.maxFiles ?? 1;
    if (field.required && count === 0) {
      pushError(field.key, `${field.label} requires at least one file`);
    }
    if (count > maxFiles) {
      pushError(field.key, `${field.label} accepts at most ${maxFiles} file(s)`);
    }
  }

  if (validationMode === "strict") {
    const allowedFileKeys = new Set(fields.filter((f) => f.type === "file").map((f) => f.key));
    for (const fileKey of Object.keys(uploadedFileCounts)) {
      if (!allowedFileKeys.has(fileKey)) {
        pushError(fileKey, `Unexpected file field "${fileKey}" is not defined in form schema`);
      }
    }
  }

  const hasErrors = Object.keys(fieldErrors).length > 0;
  if (hasErrors) {
    return {
      success: false,
      data: {},
      fieldErrors,
    };
  }

  const cleanData: Record<string, unknown> = parsed.success ? { ...parsed.data } : {};
  for (const [k, v] of Object.entries(cleanData)) {
    if (v === undefined) {
      delete cleanData[k];
    }
  }

  return {
    success: true,
    data: cleanData,
    fieldErrors: {},
  };
}

export function getEffectiveAllowedMimeTypes(field: FormFieldDefinition): readonly string[] {
  if (field.constraints?.allowedMimeTypes && field.constraints.allowedMimeTypes.length > 0) {
    return field.constraints.allowedMimeTypes;
  }
  return DEFAULT_ALLOWED_MIME_TYPES;
}
