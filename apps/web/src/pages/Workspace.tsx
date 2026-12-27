import { API_BASE_URL } from "../lib/config";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Archive,
  ArrowDownToLine,
  Plus,
  Search,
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
import { Status, FormActions } from "./FormActions";
import { signOut, useSession } from "../lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Modal } from "./Modal";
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
    forms: records,
    lifecycle,
    save: mutation,
    read: markRead,
    query,
  } = useWorkspace(user.id);
  const { formId } = useParams({ strict: false });
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const search = useSearch({ strict: false }) as { tab?: string };
  const archived = path === "/dashboard/archived";
  const forms = records.filter((f) => f.status !== "archived");
  const visible = archived
    ? records.filter((f) => f.status === "archived")
    : forms;
  const selected = records.find((f) => f.id === formId);
  const creating = path === "/dashboard/new";
  const inbox = path === "/dashboard/inbox";
  const home = !archived && !selected && !creating && !inbox;
  const [menu, open] = useState(false);
  const [collapsed, collapse] = useState(false);
  const [find, show] = useState(false);
  const [term, filter] = useState("");
  const [detail, view] = useState<Entry | null>(null);
  const [exporting, exportAll] = useState(false);
  const [preparing, prepare] = useState(false);
  async function openExport() {
    prepare(true);
    exportAll(true);
    const result = await query.refetch();
    prepare(false);
    if (
      result.isError ||
      !result.data?.some((f) => f.id === formId && f.entries.length)
    ) {
      exportAll(false);
      toast.error(
        result.isError
          ? "Could not refresh submissions. Try again."
          : "No submissions to export.",
      );
    }
  }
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
  const unavailable = (t: string) =>
    (t === "Test form" && selected?.status !== "active") ||
    (t === "Endpoint" && selected?.status === "archived");
  const tab = tabs.find((t) => t === search.tab && !unavailable(t)) ?? "Inbox";
  const all = (selected ? [selected] : forms)
    .flatMap((form) => form.entries.map((entry) => ({ entry, form })))
    .sort((a, b) => b.entry.time - a.entry.time);
  const unread = forms.reduce(
    (n, f) => n + f.entries.filter((e) => !e.read).length,
    0,
  );
  const today = all.filter(
    (x) => new Date(x.entry.time).toDateString() === new Date().toDateString(),
  ).length;
  const title =
    selected?.name ??
    (archived
      ? "Archived forms"
      : creating
        ? "New form"
        : inbox
          ? "All submissions"
          : "Overview");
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
        <Link
          className={
            archived || selected?.status === "archived" ? "chosen" : ""
          }
          to="/dashboard/archived"
        >
          <Archive />
          Archived
        </Link>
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
              <div className="form-title">
                <h2>{title}</h2>
                {selected && <Status form={selected} />}
              </div>
              <p>
                {archived
                  ? "Restore a form to review it before resuming collection."
                  : creating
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
              !archived &&
              (!selected ? (
                <Link className="btn primary" to="/dashboard/new">
                  <Plus />
                  New form
                </Link>
              ) : (
                <div className="actions">
                  {tab === "Inbox" && (
                    <button
                      className="btn small"
                      disabled={preparing}
                      onClick={openExport}
                    >
                      <ArrowDownToLine />
                      Export
                    </button>
                  )}
                  <FormActions
                    key={selected.id + selected.status}
                    form={selected}
                    busy={lifecycle.isPending || mutation.isPending}
                    run={(form, action) =>
                      lifecycle.mutate(
                        { form, action },
                        {
                          onSuccess: () => {
                            if (window.location.pathname !== path) return;
                            if (action === "regenerate") {
                              go(form, "Endpoint");
                              toast.success(
                                "New endpoint ready. Update your integration.",
                              );
                            } else if (action === "archive")
                              void navigate({ to: "/dashboard/archived" });
                            else if (action === "restore") {
                              go(form, "Inbox");
                              toast.success("Restored. Collection is paused.");
                            }
                          },
                        },
                      )
                    }
                  />
                </div>
              ))}
          </div>
          {(home || archived) && (
            <>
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
                </>
              )}
              <section className="table-box">
                {!visible.length ? (
                  archived ? (
                    <div className="empty">
                      <Archive />
                      <p>No archived forms.</p>
                    </div>
                  ) : (
                    <div className="empty">
                      <FileText />
                      <p>Create your first form to receive submissions.</p>
                      <Link className="textlink" to="/dashboard/new">
                        Create form <ArrowRight />
                      </Link>
                    </div>
                  )
                ) : (
                  <div className="form-summary heading">
                    <span>Name</span>
                    <span>Fields</span>
                    <span>Submissions</span>
                    <span>Last response</span>
                  </div>
                )}
                {visible.map((f) => (
                  <Link
                    key={f.id}
                    className="form-summary"
                    to="/dashboard/forms/$formId"
                    params={{ formId: f.id }}
                  >
                    <strong>
                      <FileText />
                      <span>
                        {f.name}
                        <Status form={f} />
                      </span>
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
              {home && (
                <>
                  <div className="split section-head">
                    <h3>Recent submissions</h3>
                    <Link to="/dashboard/inbox">
                      View inbox <ArrowRight />
                    </Link>
                  </div>
                  <Responses items={all.slice(0, 5)} read={read} compact />
                </>
              )}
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
              {selected.status !== "active" && (
                <p className="collection-note">
                  {selected.status === "paused"
                    ? "Collection is paused. Resume to accept submissions and test the form."
                    : "Archived forms are read-only. Restore this form to edit it or resume collection."}
                </p>
              )}
              <div className="tabs">
                {tabs.map((t) => (
                  <button
                    key={t}
                    disabled={unavailable(t)}
                    aria-pressed={t === tab}
                    onClick={() => go(selected, t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {tab === "Inbox" ? (
                <Responses
                  items={all}
                  read={read}
                  test={
                    selected.status === "active"
                      ? () => go(selected, "Test form")
                      : undefined
                  }
                />
              ) : tab === "Schema" && selected.status === "archived" ? (
                <section className="panel">
                  <h3>Schema · v{selected.version}</h3>
                  {selected.fields.map((field) => (
                    <p key={field.name}>
                      {field.name} · {field.type}
                      {field.required ? " · Required" : ""}
                    </p>
                  ))}
                </section>
              ) : tab === "Schema" ? (
                <Builder
                  busy={mutation.isPending || lifecycle.isPending}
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
                  test={
                    selected.status === "active"
                      ? () => go(selected, "Test form")
                      : undefined
                  }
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
          {preparing ? (
            <p role="status">Refreshing submissions…</p>
          ) : (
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
          )}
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
  test?: (() => void) | undefined;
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
