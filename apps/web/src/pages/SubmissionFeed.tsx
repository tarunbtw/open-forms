import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ChevronRight,
  Inbox,
  Search,
} from "lucide-react";
import { useInbox, useDebounce } from "../lib/useWorkspace";
import type { Entry, Item } from "../lib/forms";
import { Modal } from "./Modal";

export function formatEntryTime(time: number) {
  return new Date(time).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
export function More({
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
export function Feed({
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
export function Responses({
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
              <time>{formatEntryTime(entry.time)}</time>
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
