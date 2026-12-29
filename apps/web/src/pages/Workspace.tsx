import { More, Responses, Feed, formatEntryTime } from "./SubmissionFeed";
import { DeleteAccount } from "./Deletion";

import { CopyButton } from "./Examples";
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
import { type Item, type Form, type Entry, type Draft } from "../lib/forms";
import { useWorkspace, useFormList, useDebounce } from "../lib/useWorkspace";
import { Builder } from "./FormBuilder";
import { Tester, Endpoint } from "./Endpoint";
import "./workspace.css";
import { Status, FormActions } from "./FormActions";
import { signOut, useAccountSession } from "../lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Modal } from "./Modal";
const tabs = ["Inbox", "Schema", "Endpoint", "Test form"];
export function Workspace() {
  const session = useAccountSession();
  const [deleted, setDeleted] = useState(false);
  const client = useQueryClient();
  useEffect(() => {
    if (!deleted) return;
    client.clear();
    window.location.replace("/");
  }, [client, deleted]);
  if (deleted) return null;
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
  if (session.needsVerification) return <Navigate to="/verify-email" replace />;
  return (
    <Dashboard
      key={session.data.user.id}
      user={session.data.user}
      onDeleted={() => setDeleted(true)}
    />
  );
}
function Dashboard({
  user,
  onDeleted,
}: {
  onDeleted: () => void;
  user: { id: string; email: string; name: string };
}) {
  const client = useQueryClient();
  const [deleting, setDeleting] = useState(() =>
    new URLSearchParams(location.search).has("deletion"),
  );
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
  const { formId } = useParams({ strict: false });
  const {
    query,
    stats,
    detail: formQuery,
    lifecycle,
    save: mutation,
    read: markRead,
  } = useWorkspace(user.id, formId);
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const search = useSearch({ strict: false }) as { tab?: string };
  const archived = path === "/dashboard/archived";
  const archive = useFormList(user.id, true, "", archived);
  const list = archived ? archive : query;
  const visible = list.items;
  const forms = query.items;
  const selected = formQuery.data;
  const creating = path === "/dashboard/new";
  const inbox = path === "/dashboard/inbox";
  const home = !archived && !selected && !creating && !inbox;
  const [menu, open] = useState(false);
  const [collapsed, collapse] = useState(false);
  const [find, show] = useState(false);
  const [term, filter] = useState("");
  const [detail, view] = useState<Entry | null>(null);
  const needle = useDebounce(term);
  const matches = useFormList(user.id, false, needle, find);
  const searching = needle !== term.trim() || matches.isPending;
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
  }, [path]);
  const pending = [
    query,
    stats,
    ...(archived ? [archive] : []),
    ...(formId ? [formQuery] : []),
  ].find((r) => r.data === undefined);
  if (pending)
    return (
      <main className="center">
        <Brand />
        {pending.isError ? (
          <>
            <p role="alert">Cannot load forms. Check the API and database.</p>
            <button className="btn" onClick={() => void pending.refetch()}>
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
  const {
    unread,
    today,
    recent,
    formLimit,
    totalForms,
    monthlySubmissions,
    submissionLimit,
  } = stats.data!;
  const full = formLimit > 0 && totalForms >= formLimit;
  const exhausted =
    submissionLimit > 0 && monthlySubmissions >= submissionLimit;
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
  function read(form: Item["form"], entry: Entry) {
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
        {!full && (
          <Link aria-label="Create a form" className="icon" to="/dashboard/new">
            <Plus />
          </Link>
        )}
      </div>
      <div className="form-links">
        {forms.map((f) => (
          <Link
            key={f.id}
            className={selected?.id === f.id ? "chosen" : ""}
            to="/dashboard/forms/$formId"
            params={{ formId: f.id }}
          >
            <FileText />
            <span>{f.name}</span>
            <b>{f.submissionCount}</b>
          </Link>
        ))}
        <More page={query} />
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
            {(query.isError || stats.isError || formQuery.isError) && (
              <small role="status">Offline</small>
            )}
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
        {deleting && (
          <DeleteAccount
            onDeleted={onDeleted}
            userId={user.id}
            email={user.email}
            close={() => {
              setDeleting(false);
              if (new URLSearchParams(location.search).has("deletion"))
                void navigate({ to: "/dashboard", replace: true });
            }}
          />
        )}
        {account && !deleting && (
          <Modal title="Account" close={() => showAccount(false)}>
            <div className="account-info">
              <strong>{user.name}</strong>
              <p>{user.email}</p>
              <div>
                <label htmlFor="account-id">User ID</label>
                <div className="copy-field">
                  <input
                    id="account-id"
                    readOnly
                    value={user.id}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <CopyButton text={user.id} label="Copy user ID" />
                </div>
              </div>

              <button className="btn" onClick={logout} disabled={busy}>
                {busy ? "Signing out…" : "Sign out"}
              </button>
              <button
                className="textlink delete-entry"
                disabled={busy}
                onClick={() => {
                  showAccount(false);
                  setDeleting(true);
                }}
              >
                Delete account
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
              {home && (formLimit > 0 || submissionLimit > 0) && (
                <p>
                  {[
                    formLimit > 0 && `Forms: ${totalForms}/${formLimit}`,
                    submissionLimit > 0 &&
                      `Submissions this month: ${monthlySubmissions}/${submissionLimit}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {(archived || (creating && !full) || selected) && (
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
                          selected.submissionCount +
                          (selected.submissionCount === 1
                            ? " submission"
                            : " submissions")
                        : null}
                </p>
              )}
            </div>
            {!creating &&
              !archived &&
              (!full || selected) &&
              (!selected ? (
                <Link className="btn primary" to="/dashboard/new">
                  <Plus />
                  New form
                </Link>
              ) : (
                <div className="actions">
                  <FormActions
                    userId={user.id}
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
          {(home || selected?.status === "active") && exhausted && (
            <p className="collection-note">
              Monthly submission limit reached. Collection resumes on the first
              day of next month at 00:00 UTC.
            </p>
          )}
          {(home || archived) && (
            <>
              {home && (
                <>
                  <section className="stats">
                    {(
                      [
                        [FileText, "Forms", stats.data!.forms],
                        [MailOpen, "Submissions", stats.data!.submissions],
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
                  ) : full ? (
                    <div className="empty">
                      <Archive />
                      <p>Archived forms still use a form slot.</p>
                      <Link className="textlink" to="/dashboard/archived">
                        View archive
                      </Link>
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
                    <span>{f.fieldCount}</span>
                    <span>{f.submissionCount}</span>
                    <time>
                      {f.lastResponse
                        ? formatEntryTime(Date.parse(f.lastResponse))
                        : "No responses"}
                    </time>
                    <ChevronRight />
                  </Link>
                ))}
              </section>
              <More page={list} />
              {home && (
                <>
                  <div className="split section-head">
                    <h3>Recent submissions</h3>
                    <Link to="/dashboard/inbox">
                      View inbox <ArrowRight />
                    </Link>
                  </div>
                  <Responses items={recent} read={read} compact />
                </>
              )}
            </>
          )}
          {inbox && <Feed userId={user.id} read={read} />}
          {creating && full && (
            <div className="collection-note">
              <p>
                Form limit reached. Archived forms still use a slot. Only
                permanent deletion frees one.
              </p>
              <Link className="textlink" to="/dashboard">
                View forms
              </Link>
              {" · "}
              <Link className="textlink" to="/dashboard/archived">
                View archive
              </Link>
            </div>
          )}
          {creating && !full && (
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
                <Feed
                  userId={user.id}
                  formId={selected.id}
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
                  finish={() => {
                    void client.invalidateQueries({
                      queryKey: ["workspace", user.id],
                    });
                    void client.resetQueries({
                      queryKey: ["entries", user.id],
                    });
                  }}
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
          <div
            className="form-search"
            onKeyDown={(e) => {
              if (
                e.nativeEvent.isComposing ||
                e.altKey ||
                e.metaKey ||
                e.ctrlKey
              )
                return;
              if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
                e.currentTarget
                  .querySelector<HTMLButtonElement>("[data-match]")
                  ?.click();
                return;
              }
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              const items = Array.from(
                e.currentTarget.querySelectorAll<HTMLElement>(
                  "input,button:enabled,a",
                ),
              );
              const index = items.indexOf(e.target as HTMLElement);
              e.preventDefault();
              items[
                (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                  items.length
              ]?.focus();
            }}
          >
            <input
              ref={(node) => {
                if (node) node.autofocus = true;
              }}
              aria-label="Search forms"
              placeholder="Search forms"
              maxLength={200}
              value={term}
              onChange={(e) => filter(e.target.value)}
            />
            <div className="mobile-links">
              <div role="status">
                {searching
                  ? "Searching…"
                  : matches.isError
                    ? "Could not load forms."
                    : !matches.items.length
                      ? "No forms found."
                      : null}
              </div>
              {!searching &&
                matches.items.map((f) => (
                  <button
                    data-match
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
              {!searching && <More page={matches} />}
              {!full && (
                <Link to="/dashboard/new" onClick={() => show(false)}>
                  <Plus />
                  New form
                </Link>
              )}
            </div>
          </div>
        </Modal>
      )}
      {detail && (
        <Modal title="Submission" close={() => view(null)}>
          <time>
            {formatEntryTime(detail.time)} · Schema v{detail.version}
          </time>
          {Object.entries(detail.values).map(([k, v]) => (
            <div className="value" key={k}>
              <div>
                <small>{k}</small>
                {String(v ?? "—")}
              </div>
              {v != null && <CopyButton text={String(v)} label={"Copy " + k} />}
            </div>
          ))}
        </Modal>
      )}
    </div>
  );
}
