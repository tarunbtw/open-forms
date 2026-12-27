import { API_BASE_URL } from "../lib/config";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  Plus,
  Search,
  X,
  FileText,
  Inbox,
  ChevronRight,
  LayoutGrid,
  BookOpen,
  Mail,
  MailOpen,
  PanelLeft,
  ArrowRight,
  Menu,
  ArrowUpRight,
  Clock3,
  CircleUserRound,
} from "lucide-react";
import { Brand, ThemeButton, Missing } from "./LandingPage";
import { download, type Form, type Entry, type Draft } from "../lib/forms";
import { useWorkspace } from "../lib/useWorkspace";
import { Builder } from "./FormBuilder";
import { Tester, Endpoint } from "./Endpoint";
import "./workspace.css";
import { signOut, useSession } from "../lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
function format(time: number) {
  return new Date(time).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
const tabs = ["Inbox", "Schema", "Endpoint", "Test form"];
export function Workspace() {
  const session = useSession();
  if (session.isPending)
    return (
      <main className="center">
        <Brand />
        <p>Checking session…</p>
      </main>
    );
  if (session.error)
    return (
      <main className="center">
        <Brand />
        <p role="alert">Cannot check your session. Check the API.</p>
        <button className="btn" onClick={() => void session.refetch()}>
          Retry
        </button>
      </main>
    );
  if (!session.data) return <Navigate to="/login" replace />;
  return <Dashboard key={session.data.user.id} user={session.data.user} />;
}
function Dashboard({
  user,
}: {
  user: { id: string; email: string; name: string };
}) {
  const client = useQueryClient();
  const [account, showAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    try {
      const result = await signOut();
      if (result.error) throw Error();
      client.clear();
      window.location.replace("/login");
    } catch {
      toast.error("Sign out failed. Try again.");
      setBusy(false);
    }
  }
  const {
    forms,
    save: mutation,
    read: markRead,
    query,
  } = useWorkspace(user.id);
  const { formId } = useParams({ strict: false });
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const search = useSearch({ strict: false }) as { tab?: string };
  const selected = forms.find((f) => f.id === formId);
  const creating = path === "/dashboard/new";
  const inbox = path === "/dashboard/inbox";
  const home = !selected && !creating && !inbox;
  const [menu, open] = useState(false);
  const [collapsed, collapse] = useState(false);
  const [find, show] = useState(false);
  const [term, filter] = useState("");
  const [detail, view] = useState<Entry | null>(null);
  const [exporting, exportAll] = useState(false);
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        filter("");
        show(true);
      }
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  useEffect(() => {
    open(false);
    show(false);
    view(null);
    exportAll(false);
  }, [path]);
  if (!query.data)
    return (
      <main className="center">
        <Brand />
        {query.isError ? (
          <>
            <p role="alert">Cannot load forms. Check the API and database.</p>
            <button className="btn" onClick={() => void query.refetch()}>
              Retry
            </button>
          </>
        ) : (
          <p>Loading forms…</p>
        )}
      </main>
    );
  if (formId && !selected) return <Missing />;
  const tab = tabs.find((t) => t === search.tab) ?? "Inbox";
  const all = forms
    .flatMap((form) => form.entries.map((entry) => ({ entry, form })))
    .sort((a, b) => b.entry.time - a.entry.time);
  const unread = all.filter((x) => !x.entry.read).length;
  const today = all.filter(
    (x) => new Date(x.entry.time).toDateString() === new Date().toDateString(),
  ).length;
  const title =
    selected?.name ??
    (creating ? "New form" : inbox ? "All submissions" : "Overview");
  const url = selected ? API_BASE_URL + "/v1/f/" + selected.publicId : "";
  function go(form: Pick<Form, "id">, next: string) {
    void navigate({
      to: "/dashboard/forms/$formId",
      params: { formId: form.id },
      search: { tab: next },
    });
  }
  function save(draft: Draft) {
    mutation.mutate(draft, { onSuccess: (form) => go(form, "Endpoint") });
  }
  function read(form: Form, entry: Entry) {
    view(entry);
    if (!entry.read) markRead.mutate({ formId: form.id, id: entry.id });
  }
  const links = (
    <>
      <Link className={home ? "chosen" : ""} to="/dashboard">
        <LayoutGrid />
        Overview
      </Link>
      <Link className={inbox ? "chosen" : ""} to="/dashboard/inbox">
        <Inbox />
        Inbox {unread > 0 && <b>{unread}</b>}
      </Link>
      <div className="split">
        <small>Forms</small>
        <Link aria-label="Create a form" className="icon" to="/dashboard/new">
          <Plus />
        </Link>
      </div>
      <div className="form-links">
        {forms.map((f) => (
          <Link
            key={f.id}
            className={selected === f ? "chosen" : ""}
            to="/dashboard/forms/$formId"
            params={{ formId: f.id }}
          >
            <FileText />
            <span>{f.name}</span>
            <b>{f.entries.length}</b>
          </Link>
        ))}
      </div>
      <div className="bottom-links">
        <Link to="/docs">
          <BookOpen />
          Documentation <ArrowUpRight />
        </Link>
      </div>
    </>
  );
  return (
    <div className={"studio" + (collapsed ? " folded" : "")}>
      <aside className="rail">
        <div className="rail-head">
          <Brand />
        </div>
        {links}
      </aside>
      <div className="stage">
        <header>
          <button
            className="icon desktop"
            aria-label="Toggle sidebar"
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft />
          </button>
          <button
            className="icon mobile"
            aria-label="Open navigation"
            onClick={() => open(true)}
          >
            <Menu />
          </button>
          <button
            className="finder"
            onClick={() => {
              filter("");
              show(true);
            }}
          >
            <Search />
            Find a form<kbd>⌘ K</kbd>
          </button>
          <div className="actions">
            {query.isError && <small role="status">Offline</small>}
            <button
              className="icon"
              aria-label="Account"
              title={user.email}
              onClick={() => showAccount(true)}
            >
              <CircleUserRound />
            </button>
            <ThemeButton />
          </div>
        </header>
        {account && (
          <Modal title="Account" close={() => showAccount(false)}>
            <div className="account-info">
              <strong>{user.name}</strong>
              <p>{user.email}</p>
              <label>
                User ID
                <input
                  readOnly
                  value={user.id}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </label>
              <button className="btn" onClick={logout} disabled={busy}>
                {busy ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </Modal>
        )}
        <main className="board" key={formId ?? path}>
          <div className="split title">
            <div>
              <h2>{title}</h2>
              <p>
                {creating
                  ? "Define your fields, then create an endpoint to test."
                  : selected
                    ? selected.fields.length +
                      (selected.fields.length === 1
                        ? " field · "
                        : " fields · ") +
                      selected.entries.length +
                      (selected.entries.length === 1
                        ? " submission"
                        : " submissions")
                    : inbox
                      ? "Responses across all your forms."
                      : "Activity across your forms."}
              </p>
            </div>
            {!creating &&
              (!selected ? (
                <Link className="btn primary" to="/dashboard/new">
                  <Plus />
                  New form
                </Link>
              ) : tab === "Inbox" ? (
                <button
                  className="btn small"
                  disabled={!selected.entries.length}
                  onClick={() => exportAll(true)}
                >
                  <ArrowDownToLine />
                  Export
                </button>
              ) : null)}
          </div>
          {home && (
            <>
              <section className="stats">
                {(
                  [
                    [FileText, "Forms", forms.length],
                    [MailOpen, "Submissions", all.length],
                    [Clock3, "Today", today],
                    [Mail, "Unread", unread],
                  ] as const
                ).map(([Icon, label, value]) => (
                  <div key={label}>
                    <span>
                      <Icon />
                      {label}
                    </span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </section>
              <div className="split section-head">
                <h3>Forms</h3>
              </div>
              <section className="table-box">
                {!forms.length ? (
                  <div className="empty">
                    <FileText />
                    <p>Create your first form to receive submissions.</p>
                    <Link className="textlink" to="/dashboard/new">
                      Create form <ArrowRight />
                    </Link>
                  </div>
                ) : (
                  <div className="form-summary heading">
                    <span>Name</span>
                    <span>Fields</span>
                    <span>Submissions</span>
                    <span>Last response</span>
                  </div>
                )}
                {forms.map((f) => (
                  <Link
                    key={f.id}
                    className="form-summary"
                    to="/dashboard/forms/$formId"
                    params={{ formId: f.id }}
                  >
                    <strong>
                      <FileText />
                      {f.name}
                    </strong>
                    <span>{f.fields.length}</span>
                    <span>{f.entries.length}</span>
                    <time>
                      {f.entries[0]
                        ? format(f.entries[0].time)
                        : "No responses"}
                    </time>
                    <ChevronRight />
                  </Link>
                ))}
              </section>
              <div className="split section-head">
                <h3>Recent submissions</h3>
                <Link to="/dashboard/inbox">
                  View inbox <ArrowRight />
                </Link>
              </div>
              <Responses items={all.slice(0, 5)} read={read} compact />
            </>
          )}
          {inbox && <Responses items={all} read={read} />}
          {creating && (
            <Builder
              busy={mutation.isPending}
              form={undefined}
              save={save}
              cancel={() => void navigate({ to: "/dashboard" })}
            />
          )}
          {selected && (
            <>
              <div className="tabs">
                {tabs.map((t) => (
                  <button
                    key={t}
                    aria-pressed={t === tab}
                    onClick={() => go(selected, t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {tab === "Inbox" ? (
                <Responses
                  items={all.filter((x) => x.form === selected)}
                  read={read}
                  test={() => go(selected, "Test form")}
                />
              ) : tab === "Schema" ? (
                <Builder
                  busy={mutation.isPending}
                  form={selected}
                  save={save}
                  cancel={() => go(selected, "Inbox")}
                />
              ) : query.isPending ? (
                <p>Preparing endpoint…</p>
              ) : tab === "Endpoint" ? (
                <Endpoint
                  form={selected}
                  url={url}
                  test={() => go(selected, "Test form")}
                />
              ) : (
                <Tester
                  form={selected}
                  url={url}
                  finish={() => void query.refetch()}
                  inbox={() => go(selected, "Inbox")}
                />
              )}
            </>
          )}
        </main>
      </div>
      {menu && (
        <Modal title="Workspace" close={() => open(false)}>
          <div
            className="mobile-links"
            onClick={(e) => {
              if ((e.target as Element).closest("a")) open(false);
            }}
          >
            {links}
          </div>
        </Modal>
      )}
      {find && (
        <Modal title="Find a form" close={() => show(false)}>
          <input
            ref={(node) => {
              if (node && !node.value)
                requestAnimationFrame(() => node.focus());
            }}
            placeholder="Search forms"
            value={term}
            onChange={(e) => filter(e.target.value)}
          />
          <div className="mobile-links">
            {forms
              .filter((f) => f.name.toLowerCase().includes(term.toLowerCase()))
              .map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    show(false);
                    go(f, "Inbox");
                  }}
                >
                  <FileText />
                  {f.name}
                </button>
              ))}
            <Link to="/dashboard/new" onClick={() => show(false)}>
              <Plus />
              New form
            </Link>
          </div>
        </Modal>
      )}
      {detail && (
        <Modal title="Submission" close={() => view(null)}>
          <time>
            {format(detail.time)} · Schema v{detail.version}
          </time>
          {Object.entries(detail.values).map(([k, v]) => (
            <div className="value" key={k}>
              <small>{k}</small>
              {String(v ?? "—")}
            </div>
          ))}
        </Modal>
      )}
      {exporting && selected && (
        <Modal title="Export submissions" close={() => exportAll(false)}>
          <div className="actions">
            {(["csv", "json"] as const).map((format) => (
              <button
                className="btn"
                key={format}
                onClick={() => {
                  download(selected, format);
                  exportAll(false);
                }}
              >
                Download {format.toUpperCase()}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
function Responses({
  items,
  read,
  compact,
  test,
}: {
  items: { form: Form; entry: Entry }[];
  read: (form: Form, e: Entry) => void;
  compact?: boolean;
  test?: () => void;
}) {
  const [q, search] = useState("");
  const [unread, toggle] = useState(false);
  const rows = items.filter(
    ({ form, entry }) =>
      (!unread || !entry.read) &&
      [form.name, ...Object.values(entry.values)]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      {!compact && (
        <div className="split tools">
          <label className="search">
            <Search />
            <input
              type="search"
              aria-label="Search submissions"
              placeholder="Search submissions"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <button
            className="btn small"
            aria-pressed={unread}
            onClick={() => toggle(!unread)}
          >
            Unread
          </button>
        </div>
      )}
      <section className="table-box">
        {rows.map(({ form, entry }) => {
          const vals = Object.values(entry.values);
          return (
            <button
              className="row"
              key={entry.id ?? form.id + entry.time}
              onClick={() => read(form, entry)}
            >
              <i className={entry.read ? "" : "dot"} />
              <strong>
                {String(
                  entry.values.name ??
                    entry.values.email ??
                    vals[0] ??
                    "Submission",
                )}
              </strong>
              <span>
                {!test && <b>{form.name}</b>}
                {String(entry.values.message ?? vals.slice(1).join(" · "))}
              </span>
              <time>{format(entry.time)}</time>
              <ChevronRight />
            </button>
          );
        })}
        {!rows.length && (
          <div className="empty">
            <Inbox />
            <p>
              {items.length
                ? "No matching submissions."
                : "Your inbox is empty."}
            </p>
            {test && !items.length && (
              <button className="btn" onClick={test}>
                Test form <ArrowRight />
              </button>
            )}
          </div>
        )}
      </section>
    </>
  );
}
