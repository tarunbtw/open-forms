import { DeleteAccount } from "./Deletion";
import { GoogleButton } from "./GoogleButton";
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
import { type Item, type Form, type Entry, type Draft } from "../lib/forms";
import {
  useWorkspace,
  useInbox,
  useFormList,
  useDebounce,
} from "../lib/useWorkspace";
import { Builder } from "./FormBuilder";
import { Tester, Endpoint } from "./Endpoint";
import "./workspace.css";
import { Status, FormActions } from "./FormActions";
import { signOut, useAccountSession } from "../lib/auth";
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
  const session = useAccountSession();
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
  return <Dashboard key={session.data.user.id} user={session.data.user} />;
}
function Dashboard({
  user,
}: {
  user: { id: string; email: string; name: string; emailVerified: boolean };
}) {
  const client = useQueryClient();
  const [deleting, setDeleting] = useState(() =>
    new URLSearchParams(location.search).has("deletion"),
  );
  const [account, showAccount] = useState(() =>
    new URLSearchParams(window.location.search).has("google"),
  );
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
  const { unread, today, recent } = stats.data!;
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
        <Link aria-label="Create a form" className="icon" to="/dashboard/new">
          <Plus />
        </Link>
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
          <Modal
            title="Account"
            close={() => {
              showAccount(false);
              if (new URLSearchParams(window.location.search).has("google"))
                void navigate({ to: "/dashboard", replace: true });
            }}
          >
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
              <GoogleButton user={user} disabled={busy} />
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
              {(archived || creating || selected) && (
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
                        ? format(Date.parse(f.lastResponse))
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
              <Link to="/dashboard/new" onClick={() => show(false)}>
                <Plus />
                New form
              </Link>
            </div>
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
function More({
  page,
}: {
  page: {
    isFetchNextPageError: boolean;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    fetchNextPage: () => Promise<unknown>;
  };
}) {
  if (!page.hasNextPage) return null;
  return (
    <button
      className="btn small more"
      disabled={page.isFetchingNextPage}
      onClick={() => void page.fetchNextPage()}
    >
      {page.isFetchingNextPage
        ? "Loading…"
        : page.isFetchNextPageError
          ? "Retry loading"
          : "Load more"}
    </button>
  );
}
type ResponseProps = {
  read: (form: Item["form"], entry: Entry) => void;
  test?: (() => void) | undefined;
};
function Feed({
  userId,
  formId,
  read,
  test,
}: ResponseProps & { userId: string; formId?: string }) {
  const [q, search] = useState("");
  const [unread, toggle] = useState(false);
  const [exporting, show] = useState(false);
  const [filtered, restrict] = useState(false);
  const term = useDebounce(q);
  const feed = useInbox(userId, formId, term, unread);
  const filtering = unread || !!q.trim();
  return (
    <>
      <div className="split tools inbox-tools">
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label="Search submissions"
            placeholder="Search submissions"
            maxLength={200}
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
        <button
          className="btn small"
          onClick={() => {
            restrict(filtering);
            show(true);
          }}
        >
          <ArrowDownToLine />
          Export
        </button>
      </div>
      {feed.hasNew && (
        <button className="btn small more" onClick={() => void feed.refresh()}>
          New submissions available
        </button>
      )}
      {feed.isPending ? (
        <p role="status">Loading submissions…</p>
      ) : feed.isError && !feed.data ? (
        <button className="btn" onClick={() => void feed.refetch()}>
          Retry loading submissions
        </button>
      ) : (
        <>
          <Responses
            items={feed.items}
            read={read}
            test={test}
            clear={
              filtering
                ? () => {
                    search("");
                    toggle(false);
                  }
                : undefined
            }
          />
          <More page={feed} />
        </>
      )}
      {exporting && (
        <Modal title="Export submissions" close={() => show(false)}>
          {filtering ? (
            <label>
              Include
              <select
                value={filtered ? "filtered" : "all"}
                onChange={(e) => restrict(e.target.value === "filtered")}
              >
                <option value="filtered">All matching submissions</option>
                <option value="all">All submissions</option>
              </select>
            </label>
          ) : (
            <p>Includes all submissions across every page.</p>
          )}
          <div className="actions export-links">
            {["csv", "json"].map((format) => (
              <a
                key={format}
                className="btn"
                download
                href={
                  feed.exportUrl +
                  new URLSearchParams({
                    format,
                    ...(filtered
                      ? { q: q.trim(), unread: String(unread) }
                      : {}),
                  })
                }
                onClick={() => show(false)}
              >
                Download {format.toUpperCase()}
              </a>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
function Responses({
  items: rows,
  read,
  compact,
  test,
  clear,
}: ResponseProps & {
  items: Item[];
  compact?: boolean;
  clear?: (() => void) | undefined;
}) {
  return (
    <>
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
            <p>{clear ? "No matching submissions." : "Your inbox is empty."}</p>
            {clear && (
              <button className="btn" onClick={clear}>
                Clear filters
              </button>
            )}
            {test && !clear && (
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
