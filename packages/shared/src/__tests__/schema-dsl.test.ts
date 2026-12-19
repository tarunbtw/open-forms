import { describe, expect, test } from "bun:test";
import {
  formSchemaDefinitionSchema,
  validateSubmissionPayload,
  type FormFieldDefinition,
} from "../schema-dsl";

const contactFields: FormFieldDefinition[] = [
  { key: "name", label: "Name", type: "text", required: true, sensitive: false, constraints: { minLength: 2, maxLength: 60 } },
  { key: "email", label: "Email", type: "email", required: true, sensitive: false },
  { key: "companyUrl", label: "Company URL", type: "url", required: false, sensitive: false },
  { key: "phone", label: "Phone", type: "phone", required: false, sensitive: true },
  { key: "seats", label: "Seats", type: "number", required: false, sensitive: false, constraints: { min: 1, max: 500 } },
  { key: "agree", label: "Agree", type: "boolean", required: true, sensitive: false },
  { key: "plan", label: "Plan", type: "select", required: true, sensitive: false, constraints: { options: ["free", "pro", "scale"] } },
  { key: "topics", label: "Topics", type: "multiselect", required: false, sensitive: false, constraints: { options: ["api", "billing", "security"] } },
  { key: "launchDate", label: "Launch Date", type: "date", required: false, sensitive: false },
  { key: "meta", label: "Metadata", type: "json", required: false, sensitive: false },
  { key: "attachment", label: "Attachment", type: "file", required: false, sensitive: false, constraints: { maxFiles: 2 } },
];

describe("schema-dsl", () => {
  test("validates schema definition rejecting duplicate keys and sensitive file fields", () => {
    const valid = formSchemaDefinitionSchema.safeParse({ fields: contactFields });
    expect(valid.success).toBe(true);

    const dup = formSchemaDefinitionSchema.safeParse({
      fields: [
        { key: "email", label: "Email", type: "email", required: true, sensitive: false },
        { key: "email", label: "Email 2", type: "email", required: false, sensitive: false },
      ],
    });
    expect(dup.success).toBe(false);

    const badFile = formSchemaDefinitionSchema.safeParse({
      fields: [
        { key: "doc", label: "Document", type: "file", required: false, sensitive: true },
      ],
    });
    expect(badFile.success).toBe(false);
  });

  test("coerces urlencoded and multipart string values into typed fields", () => {
    const result = validateSubmissionPayload(
      contactFields,
      "strict",
      {
        name: "  Alex Mercer  ",
        email: "alex@example.com",
        companyUrl: "https://example.com",
        phone: "+1 (555) 234-5678",
        seats: "25",
        agree: "on",
        plan: "pro",
        topics: '["api","security"]',
        launchDate: "2027-01-15",
        meta: '{"source":"landing"}',
      },
      { attachment: 1 }
    );

    expect(result.success).toBe(true);
    expect(result.data["name"]).toBe("Alex Mercer");
    expect(result.data["seats"]).toBe(25);
    expect(result.data["agree"]).toBe(true);
    expect(result.data["topics"]).toEqual(["api", "security"]);
    expect(result.data["meta"]).toEqual({ source: "landing" });
  });

  test("enforces strict, strip, and passthrough validation modes", () => {
    const base = {
      name: "Sam",
      email: "sam@example.com",
      agree: true,
      plan: "free",
      extraField: "unexpected",
    };

    const strictRes = validateSubmissionPayload(contactFields, "strict", base, {});
    expect(strictRes.success).toBe(false);
    expect(strictRes.fieldErrors["extraField"]?.[0]).toContain("Unknown field");

    const stripRes = validateSubmissionPayload(contactFields, "strip", base, {});
    expect(stripRes.success).toBe(true);
    expect("extraField" in stripRes.data).toBe(false);

    const passRes = validateSubmissionPayload(contactFields, "passthrough", base, {});
    expect(passRes.success).toBe(true);
    expect(passRes.data["extraField"]).toBe("unexpected");
  });

  test("rejects invalid file counts and unexpected file keys in strict mode", () => {
    const base = {
      name: "Sam",
      email: "sam@example.com",
      agree: true,
      plan: "free",
    };

    const tooMany = validateSubmissionPayload(contactFields, "strict", base, { attachment: 3 });
    expect(tooMany.success).toBe(false);
    expect(tooMany.fieldErrors["attachment"]?.[0]).toContain("at most 2");

    const unknownFile = validateSubmissionPayload(contactFields, "strict", base, { mystery: 1 });
    expect(unknownFile.success).toBe(false);
    expect(unknownFile.fieldErrors["mystery"]?.[0]).toContain("Unexpected file field");
  });
});
