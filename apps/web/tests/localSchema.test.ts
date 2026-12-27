import { describe, test, expect } from "bun:test";
import { shape, validate, type Field } from "../src/lib/localSchema";
const email: Field = { name: "email", type: "email", required: true };
const fields: Field[] = [
  email,
  { name: "rating", type: "number", required: false, min: 1, max: 5 },
  { name: "notes", type: "textarea", required: false, max: 10 },
];
const valid = { email: "test@example.com" };
describe("Dashboard demo schemas", () => {
  test("accepts HTML form encoding and optional fields", () => {
    const result = validate(fields, { ...valid, rating: "3", notes: "" });
    expect(result.status).toBe(201);
    expect(result.body.entry?.values).toEqual({ ...valid, rating: "3" });
  });
  test("rejects missing, malformed and unexpected fields", () => {
    for (const payload of [{}, { email: "invalid" }, { ...valid, extra: 1 }])
      expect(validate(fields, payload).status).toBe(422);
    expect(validate(fields, []).status).toBe(400);
  });
  test("applies numeric and text limits", () => {
    for (const rating of [0, 6, "invalid"])
      expect(validate(fields, { ...valid, rating }).status).toBe(422);
    expect(
      validate(fields, { ...valid, notes: "too long for this field" }).status,
    ).toBe(422);
  });
  test("rejects duplicate names, reserved keys and inverted limits", () => {
    for (const schema of [
      [email, email],
      [{ ...email, name: "constructor" }],
      [{ name: "score", type: "number", required: true, min: 8, max: 3 }],
    ])
      expect(shape.safeParse(schema).success).toBe(false);
  });
});
