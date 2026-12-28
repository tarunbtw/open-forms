import { useRef, useState, Fragment } from "react";
import {
  SlidersHorizontal,
  ArrowRight,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { email, type Field, type Draft, type Form } from "../lib/forms";
import { kinds, shape } from "@open-forms/shared";
const templates: Record<string, Field[]> = {
  Blank: [{ name: "", type: "text", required: true }],
  Contact: [
    { name: "name", type: "text", required: true },
    email,
    { name: "message", type: "textarea", required: true },
  ],
  Waitlist: [email],
  Feedback: [
    { name: "rating", type: "number", required: true },
    { name: "comments", type: "textarea", required: false },
  ],
};
export function Builder({
  busy,
  form,
  save,
  cancel,
}: {
  busy: boolean;
  form: Form | undefined;
  save: (form: Draft) => void;
  cancel: () => void;
}) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const [baseVersion] = useState(form?.version);
  const [name, setName] = useState(form?.name ?? "");
  const [rows, set] = useState<Field[]>(form?.fields ?? templates.Waitlist!);
  const [expanded, expand] = useState(-1);
  const [error, fail] = useState("");
  function focus(i: number) {
    requestAnimationFrame(() => inputs.current[i]?.focus());
  }
  function patch(i: number, data: Partial<Field>) {
    set(rows.map((f, j) => (j === i ? { ...f, ...data } : f)));
  }
  function move(i: number, d: number) {
    const copy = rows.slice();
    copy.splice(i + d, 0, ...copy.splice(i, 1));
    expand(-1);
    set(copy);
    focus(i + d);
  }
  return (
    <form
      className="builder"
      onChange={() => fail("")}
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return fail("Enter a form name.");
        const parsed = shape.safeParse(rows);
        if (!parsed.success) return fail(parsed.error.issues[0]!.message);

        save({
          ...(form ? { id: form.id, version: baseVersion! } : {}),
          name: name.trim(),
          fields: parsed.data,
        });
      }}
    >
      <div className="panel">
        <label>
          Form name
          <input
            autoFocus={!form}
            required
            maxLength={48}
            value={name}
            placeholder="e.g. Newsletter signup"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {!form && (
          <div className="presets">
            <span>Start with</span>
            {Object.entries(templates).map(([t, fields]) => (
              <button
                className="btn small"
                type="button"
                key={t}
                aria-pressed={rows === fields}
                onClick={() => {
                  expand(-1);
                  set(fields);
                  focus(0);
                  fail("");
                }}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="panel">
        <div className="split">
          <h3>Schema</h3>
          <span className="field-count" aria-live="polite">
            {rows.length} {rows.length === 1 ? "field" : "fields"}
          </span>
        </div>
        <p>
          Match each key to an input’s <code>name</code>.
        </p>
        <div className="schema-head">
          <span>Field key</span>
          <span>Type</span>
          <span>Required</span>
        </div>
        {rows.map((f, i) => (
          <Fragment key={i}>
            <div className="schema-row">
              <input
                ref={(node) => {
                  inputs.current[i] = node;
                }}
                aria-label={"Field key " + (i + 1)}
                placeholder="field_name"
                required
                maxLength={64}
                pattern="[A-Za-z][A-Za-z0-9_]*"
                title="Start with a letter. Use letters, digits and underscores."
                value={f.name}
                onChange={(e) => patch(i, { name: e.target.value })}
              />
              <select
                aria-label={"Field type " + (i + 1)}
                value={f.type}
                onChange={(e) =>
                  patch(i, {
                    type: e.target.value as Field["type"],
                    min: undefined,
                    max: undefined,
                  })
                }
              >
                {kinds.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <label>
                <input
                  type="checkbox"
                  aria-label={"Required " + (i + 1)}
                  checked={f.required}
                  onChange={(e) => patch(i, { required: e.target.checked })}
                />
                <span>Required</span>
              </label>
              <div className="actions">
                {["textarea", "text", "number"].includes(f.type) && (
                  <button
                    type="button"
                    className="icon"
                    title="Validation rules"
                    aria-label={"Validation rules " + (i + 1)}
                    aria-expanded={expanded === i}
                    onClick={() => expand(expanded === i ? -1 : i)}
                  >
                    <SlidersHorizontal />
                  </button>
                )}
                {(
                  [
                    [-1, "Move up", ArrowUp],
                    [1, "Move down", ArrowDown],
                  ] as const
                ).map(([d, title, Icon]) => (
                  <button
                    type="button"
                    key={title}
                    className="icon"
                    disabled={!rows[i + d]}
                    aria-label={title + " " + (i + 1)}
                    onClick={() => move(i, d)}
                  >
                    <Icon />
                  </button>
                ))}
                <button
                  type="button"
                  className="icon"
                  disabled={rows.length === 1}
                  aria-label={"Remove field " + (i + 1)}
                  onClick={() => {
                    expand(-1);
                    set(rows.filter((_, j) => j !== i));
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
            {["textarea", "text", "number"].includes(f.type) &&
              (expanded === i ? (
                <div className="limits">
                  {(["min", "max"] as const).map((bound) => (
                    <label key={bound}>
                      {bound === "min" ? "Minimum" : "Maximum"}
                      {f.type === "number" ? "" : " length"}
                      <input
                        type="number"
                        step={f.type === "number" ? "any" : 1}
                        min={
                          f.type === "number"
                            ? undefined
                            : bound === "max"
                              ? 1
                              : 0
                        }
                        placeholder="No limit"
                        value={f[bound] ?? ""}
                        onChange={(e) =>
                          patch(i, {
                            [bound]:
                              e.target.value === ""
                                ? undefined
                                : e.target.valueAsNumber,
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              ) : (
                (f.min !== undefined || f.max !== undefined) && (
                  <button
                    className="rule-summary"
                    type="button"
                    onClick={() => expand(i)}
                  >
                    {f.type === "number" ? "Value" : "Length"} ·{" "}
                    {f.min ?? "Any"} to {f.max ?? "any"}
                  </button>
                )
              ))}
          </Fragment>
        ))}
        <button
          type="button"
          className="btn small"
          disabled={rows.length >= 100}
          onClick={() => {
            set([...rows, { name: "", type: "text", required: false }]);
            focus(rows.length);
          }}
        >
          <Plus />
          Add field
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="finish">
        <button type="button" className="btn" onClick={cancel}>
          Cancel
        </button>
        <button className="btn primary" disabled={busy}>
          {busy ? "Saving…" : form ? "Save schema" : "Create endpoint"}
          <ArrowRight />
        </button>
      </div>
    </form>
  );
}
