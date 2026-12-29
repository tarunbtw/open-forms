import { useState } from "react";
import {
  ArrowRight,
  Download,
  Inbox,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
} from "lucide-react";

const tools = [
  {
    icon: Search,
    title: "Find a reply",
    short: "Search",
    description: "Search by email or filter for unread replies.",
  },
  {
    icon: SlidersHorizontal,
    title: "Pause collection",
    short: "Pause",
    description: "Close the waitlist without changing its URL.",
  },
  {
    icon: Download,
    title: "Export replies",
    short: "Export",
    description: "Save all replies or filtered results as CSV or JSON.",
  },
];
type PreviewMessage = {
  id: number;
  email: string;
  time: string;
  read: boolean;
};

export function InboxPreview({
  messages,
  paused,
  onPause,
}: {
  messages: PreviewMessage[];
  paused: boolean;
  onPause: () => void;
}) {
  const [mode, select] = useState(0);
  const [term, search] = useState("");
  const [unread, toggle] = useState(false);
  const [all, setAll] = useState(false);
  const matches = messages.filter(
    (m) =>
      (!unread || !m.read) &&
      m.email.toLowerCase().includes(term.trim().toLowerCase()),
  );
  const results = all ? messages : matches;
  function download(format: "csv" | "json") {
    const rows = results.map(({ email }) => ({ email }));
    const data =
      format === "json"
        ? JSON.stringify(rows, null, 2)
        : [
            "email",
            ...rows.map(
              ({ email }) =>
                '"' +
                email.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') +
                '"',
            ),
          ].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([data], {
        type: format === "json" ? "application/json" : "text/csv",
      }),
    );
    link.download = "sample-waitlist." + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <section className="desk" aria-labelledby="desk-heading">
      <div className="desk-guide">
        <h2 id="desk-heading">
          After the first <em>reply.</em>
        </h2>
        <div role="group" aria-label="Explore the dashboard">
          {tools.map(({ icon: Icon, title, short, description }, i) => (
            <button
              key={title}
              aria-label={title}
              aria-describedby={mode === i ? "tool-note" : undefined}
              aria-controls="desk-panel"
              aria-pressed={mode === i}
              onClick={() => select(i)}
            >
              <Icon />
              <span>
                <span className="tool-title">{title}</span>
                <span className="tool-short">{short}</span>
                <span
                  id={mode === i ? "tool-note" : undefined}
                  className="tool-note"
                >
                  {description}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="desk-backdrop">
        <div className="desk-panel" id="desk-panel">
          <div className="split">
            <span>
              <Inbox />
              Waitlist
            </span>
            {paused && <span className="on-hold">Paused</span>}
          </div>
          <div key={mode} className="desk-body">
            {mode === 0 ? (
              <>
                <div className="desk-tools">
                  <label>
                    <Search />
                    <input
                      type="search"
                      aria-label="Search sample inbox"
                      value={term}
                      onChange={(e) => search(e.target.value)}
                      placeholder="Search replies"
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
                <div className="desk-list" aria-live="polite">
                  {matches.map((m) => (
                    <div
                      className="desk-entry"
                      data-unread={!m.read}
                      key={m.id}
                    >
                      <span>{m.email}</span>
                      <time>{m.time}</time>
                    </div>
                  ))}
                  {!matches.length && (
                    <div className="no-replies">
                      No matches.{" "}
                      <button
                        className="textlink"
                        onClick={() => {
                          toggle(false);
                          search("");
                        }}
                      >
                        Clear filters
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : mode === 1 ? (
              <>
                <h3>Collection settings</h3>
                <p role="status">
                  {paused
                    ? "The sample form is closed. Your previous replies are still here."
                    : "The sample form is open. Pause it to see what visitors receive."}
                </p>
                <div className="actions">
                  <button className="btn small" onClick={onPause}>
                    {paused ? (
                      <>
                        <Play />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause />
                        Pause
                      </>
                    )}
                  </button>
                  <a className="textlink" href="#preview">
                    Try the form <ArrowRight />
                  </a>
                </div>
              </>
            ) : (
              <>
                <label>
                  Export sample replies
                  <select
                    value={all ? "all" : "filtered"}
                    onChange={(e) => setAll(e.target.value === "all")}
                  >
                    <option value="filtered">
                      Search results ({matches.length})
                    </option>
                    <option value="all">
                      All submissions ({messages.length})
                    </option>
                  </select>
                </label>
                <div className="actions">
                  {(["csv", "json"] as const).map((format) => (
                    <button
                      className="btn"
                      disabled={!results.length}
                      key={format}
                      onClick={() => download(format)}
                    >
                      <Download />
                      {format.toUpperCase()}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
