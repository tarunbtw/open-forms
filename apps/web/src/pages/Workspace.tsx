import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  Plus,
  Search,
  X,
  FileText,
  Inbox,
  ChevronRight,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Brand, ThemeButton, Snippet, Missing } from "./LandingPage";
import {
  download,
  email,
  loadForms,
  saveForms,
  type Form,
  type Field,
  type Entry,
} from "../lib/preview";

function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <article>
        <div className="split">
          <h3>{title}</h3>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </article>
    </dialog>
  );
}
export function Workspace() {
  const { formId } = useParams({ strict: false });
  const navigate = useNavigate();
  const [forms, set] = useState(loadForms);
  const [creating, create] = useState(false);
  const selected = formId ? forms.find((f) => f.id === formId) : forms[0];
  if (!selected) return <Missing />;
  function persist(next: Form[]) {
    try {
      saveForms(next);
    } catch {
      toast.error("Storage unavailable. Changes will last until refresh.");
    }
    set(next);
  }
  return (
    <div className="workspace">
      <header>
        <Brand />
        <div className="actions">
          <Link to="/docs">Docs</Link>
          <ThemeButton />
        </div>
      </header>
      <div className="desk">
        <aside>
          <div className="split">
            <small>Forms</small>
            <button
              className="icon"
              aria-label="New form"
              title="New form"
              onClick={() => create(true)}
            >
              <Plus />
            </button>
          </div>
          <div className="forms">
            {forms.map((f) => (
              <Link
                key={f.id}
                className={f.id === selected.id ? "current" : ""}
                to="/dashboard/forms/$formId"
                params={{ formId: f.id }}
              >
                <FileText />
                {f.name}
                <span>{f.entries.length}</span>
              </Link>
            ))}
          </div>
          <button className="btn small" onClick={() => create(true)}>
            <Plus />
            New form
          </button>
        </aside>
        <Viewer
          key={selected.id}
          form={selected}
          update={(form) =>
            persist(forms.map((f) => (f.id === form.id ? form : f)))
          }
        />
      </div>
      {creating && (
        <Modal title="New form" close={() => create(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name"),
              ).trim();
              if (!name) return toast.error("Enter a form name");
              const id = crypto.randomUUID();
              persist([{ name, id, fields: [email], entries: [] }, ...forms]);
              create(false);
              void navigate({
                to: "/dashboard/forms/$formId",
                params: { formId: id },
              });
            }}
          >
            <label>
              Form name
              <input
                required
                name="name"
                maxLength={48}
                placeholder="Newsletter"
                autoFocus
              />
            </label>
            <button className="btn primary">Create form</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
function Viewer({
  form,
  update,
}: {
  form: Form;
  update: (form: Form) => void;
}) {
  const [tab, select] = useState(form.entries.length ? "Inbox" : "Schema");
  const [query, search] = useState("");
  const [modal, show] = useState<"export" | "test" | Entry | null>(null);
  const close = () => show(null);
  const entries = form.entries.filter((e) =>
    Object.values(e.values)
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <main className="viewer">
      <small>Local demo · Sample data only</small>
      <div className="split">
        <h2>{form.name}</h2>
        <button className="btn primary" onClick={() => show("test")}>
          Test form
        </button>
      </div>
      <div className="tabs">
        {["Inbox", "Schema", "Endpoint"].map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => select(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === "Inbox" ? (
        <>
          <div className="split tools">
            <label className="search">
              <Search />
              <input
                type="search"
                aria-label="Search submissions"
                placeholder="Search submissions"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <button
              className="btn small"
              disabled={!form.entries.length}
              onClick={() => show("export")}
            >
              <ArrowDownToLine />
              Export
            </button>
          </div>
          {entries.map((entry) => {
            const vals = Object.values(entry.values);
            return (
              <button
                className="row"
                key={entry.time}
                onClick={() => {
                  show(entry);
                  update({
                    ...form,
                    entries: form.entries.map((e) =>
                      e === entry ? { ...e, read: true } : e,
                    ),
                  });
                }}
              >
                <i className={entry.read ? "" : "dot"} />
                <strong>
                  {entry.values.name ||
                    entry.values.email ||
                    vals[0] ||
                    "Submission"}
                </strong>
                <span>{entry.values.message || vals.slice(1).join(" · ")}</span>
                <time>
                  {new Date(entry.time).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </time>
                <ChevronRight />
              </button>
            );
          })}
          {!entries.length && (
            <div className="empty">
              <Inbox />
              <p>
                {query
                  ? "No matching submissions."
                  : "Your inbox is empty. Try a test submission."}
              </p>
            </div>
          )}
        </>
      ) : tab === "Schema" ? (
        <Editor
          key={form.id}
          fields={form.fields}
          save={(fields) => {
            update({ ...form, fields });
            toast.success("Schema saved");
          }}
        />
      ) : (
        <>
          <h3>Example endpoint</h3>
          <p>This URL is illustrative. Use Test form to submit locally.</p>
          <Snippet code={"POST https://forms.example.com/v1/f/" + form.id} />
        </>
      )}
      {modal && (
        <Modal
          close={close}
          title={
            modal === "test"
              ? "Test form"
              : modal === "export"
                ? "Export all submissions"
                : "Submission"
          }
        >
          {modal === "test" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const values = Object.fromEntries(
                  form.fields.map((f) => [f.name, String(data.get(f.name))]),
                );
                update({
                  ...form,
                  entries: [
                    { time: Date.now(), read: false, values },
                    ...form.entries,
                  ],
                });
                search("");
                select("Inbox");
                close();
                toast.success("Saved to your local inbox");
              }}
            >
              {form.fields.map((f) => (
                <label key={f.name}>
                  {f.name}
                  {f.required ? " *" : ""}
                  {f.type === "textarea" ? (
                    <textarea name={f.name} required={f.required} />
                  ) : (
                    <input name={f.name} required={f.required} type={f.type} />
                  )}
                </label>
              ))}
              <button className="btn primary">Send test submission</button>
            </form>
          ) : modal === "export" ? (
            <div className="actions">
              {(["csv", "json"] as const).map((format) => (
                <button
                  className="btn"
                  key={format}
                  onClick={() => {
                    download(form, format);
                    close();
                  }}
                >
                  Download {format.toUpperCase()}
                </button>
              ))}
            </div>
          ) : (
            <>
              <time>{new Date(modal.time).toLocaleString()}</time>
              {Object.entries(modal.values).map(([k, v]) => (
                <div className="value" key={k}>
                  <small>{k}</small>
                  {v || "—"}
                </div>
              ))}
            </>
          )}
        </Modal>
      )}
    </main>
  );
}
function Editor({
  fields,
  save,
}: {
  fields: Field[];
  save: (fields: Field[]) => void;
}) {
  const [rows, set] = useState(fields);
  function patch(i: number, data: Partial<Field>) {
    set(rows.map((f, j) => (j === i ? { ...f, ...data } : f)));
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (new Set(rows.map((f) => f.name)).size !== rows.length)
          return toast.error("Field names must be unique");
        save(rows);
      }}
    >
      <p>Existing submissions keep their original fields.</p>
      {rows.map((f, i) => (
        <div className="field" key={i}>
          <input
            aria-label="Field name"
            placeholder="Field name"
            required
            pattern="[A-Za-z][A-Za-z0-9_]*"
            title="Start with a letter. Use letters, digits and underscores."
            value={f.name}
            onChange={(e) => patch(i, { name: e.target.value })}
          />
          <select
            aria-label="Field type"
            value={f.type}
            onChange={(e) => patch(i, { type: e.target.value })}
          >
            {["text", "email", "number", "textarea", "url", "date"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <label>
            <input
              type="checkbox"
              checked={f.required}
              onChange={(e) => patch(i, { required: e.target.checked })}
            />
            Required
          </label>
          <button
            type="button"
            className="icon"
            disabled={rows.length === 1}
            aria-label="Remove field"
            onClick={() => set(rows.filter((_, j) => j !== i))}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <div className="actions">
        <button
          type="button"
          className="btn"
          onClick={() => set([...rows, { ...email, type: "text", name: "" }])}
        >
          <Plus />
          Add field
        </button>
        <button className="btn primary" disabled={fields === rows}>
          Save schema
        </button>
      </div>
    </form>
  );
}
