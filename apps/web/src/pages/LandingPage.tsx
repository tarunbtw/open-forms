import { Link } from "@tanstack/react-router";
import { animateValue } from "framer-motion/dom";
import { email } from "../lib/forms";
import { validate } from "@open-forms/shared";
import {
  ArrowUp,
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Sun,
  Moon,
  Check,
  Inbox,
  FileText,
  ChevronRight,
  RotateCcw,
  Plus,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "../lib/theme";
import { useSession } from "../lib/auth";
import { Examples } from "./Examples";
import "./public.css";
import { InboxPreview } from "./InboxPreview";
import "./landing.css";

export const repo = "https://github.com/tarunbtw/open-forms";
export function Brand() {
  return (
    <Link className="brand" to="/">
      <img src="/favicon.svg" width="30" height="30" alt="" />
      open-forms
    </Link>
  );
}
export function ThemeButton() {
  const { resolved, setMode } = useTheme();
  const dark = resolved === "dark";
  return (
    <button
      className="icon theme-toggle"
      aria-label={dark ? "Use light theme" : "Use dark theme"}
      onClick={() => setMode(dark ? "light" : "dark")}
    >
      {dark ? <Sun key="sun" /> : <Moon key="moon" />}
    </button>
  );
}
export function Header({ title }: { title?: string } = {}) {
  useEffect(() => {
    if (!title) return;
    const original = document.title;
    document.title = title + " · open-forms";
    return () => {
      document.title = original;
    };
  }, [title]);
  const { data } = useSession();
  return (
    <header id="top" tabIndex={-1} className="wrap site-head">
      <Brand />
      <nav aria-label="Main">
        <Link to="/docs">Docs</Link>
        <a href={repo}>
          GitHub <ArrowUpRight />
        </a>
      </nav>
      <div className="actions">
        <ThemeButton />
        <Link to={data ? "/dashboard" : "/login"} className="btn small">
          {data ? "Dashboard" : "Sign in"}
        </Link>
      </div>
    </header>
  );
}
function SectionLink({
  target,
  children,
  className,
}: {
  target: "preview" | "top";
  children: React.ReactNode;
  className?: string;
}) {
  const cancel = useRef<() => void>(() => {});
  useEffect(() => () => cancel.current(), []);
  return (
    <Link
      to="."
      hash={target}
      className={className}
      resetScroll={false}
      hashScrollIntoView={false}
      onClick={(event) => {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        )
          return;
        cancel.current();
        const section = document.getElementById(target);
        if (!section) return;
        section.focus({ preventScroll: true });
        const margin =
          parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
        const end =
          target === "top"
            ? 0
            : Math.max(
                0,
                window.scrollY + section.getBoundingClientRect().top - margin,
              );
        if (
          !event.detail ||
          matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          window.scrollTo(0, end);
          return;
        }
        const listeners = new AbortController();
        const scroll = animateValue({
          keyframes: [window.scrollY, end],
          duration: 500,
          ease: [0.23, 1, 0.32, 1],
          onUpdate: (y) => window.scrollTo(0, y),
          onComplete: () => listeners.abort(),
        });
        cancel.current = () => {
          listeners.abort();
          scroll.stop();
        };
        for (const type of [
          "wheel",
          "touchstart",
          "pointerdown",
          "keydown",
          "popstate",
        ])
          window.addEventListener(type, cancel.current, {
            passive: true,
            signal: listeners.signal,
          });
      }}
    >
      {children}
    </Link>
  );
}
export function Footer({ illustrated = false }: { illustrated?: boolean }) {
  const { data } = useSession();
  return (
    <footer className="mail-footer">
      <div className="wrap footer-grid">
        <div className="footer-invite">
          <Brand />
          <h2>
            Give your form <em>an address.</em>
          </h2>
          <div className="actions">
            <Link
              className="btn primary"
              to={data ? "/dashboard/new" : "/signup"}
            >
              Create a form <ArrowRight />
            </Link>
            <Link className="btn" to="/docs" hash="local">
              Run locally
            </Link>
          </div>
        </div>
        <div className="footer-links">
          <h3>Product</h3>
          {illustrated ? (
            <SectionLink target="preview">Try a sample</SectionLink>
          ) : (
            <Link to="/" hash="preview">
              Try a sample
            </Link>
          )}
          <Link to={data ? "/dashboard" : "/login"}>
            {data ? "Dashboard" : "Sign in"}
          </Link>
          <Link to="/docs" hash="inbox">
            Inbox &amp; exports
          </Link>
        </div>
        <div className="footer-links">
          <h3>Developers</h3>
          <Link to="/docs">Quickstart</Link>
          <Link to="/docs" hash="fields">
            Field rules
          </Link>
          <Link to="/docs" hash="responses">
            Response codes
          </Link>
          <Link to="/docs" hash="retries">
            Limits &amp; retries
          </Link>
        </div>
        <div className="footer-links">
          <h3>Project</h3>
          <Link to="/about">About</Link>
          <a href={repo}>
            GitHub <ArrowUpRight />
          </a>
          <a href={repo + "/issues"}>
            Issues <ArrowUpRight />
          </a>
          <Link to="/license">MIT license</Link>
        </div>
        <div className="footer-links">
          <h3>Policies</h3>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/security">Security</Link>
          <SectionLink target="top">
            Back to top <ArrowUp />
          </SectionLink>
        </div>
      </div>
      {illustrated && (
        <div className="mail-route" aria-hidden="true">
          <div className="route-frame">
            <img
              src="/mail-route.jpg"
              width="2172"
              height="724"
              alt=""
              loading="lazy"
            />
          </div>
        </div>
      )}
    </footer>
  );
}

const initial = [
  { id: 3, email: "leo@example.com", time: "Today", read: false },
  { id: 2, email: "maya@example.com", time: "Yesterday", read: false },
  { id: 1, email: "jon@example.com", time: "Monday", read: true },
];
function Walkthrough() {
  const [paused, pause] = useState(false);
  const [resetId, resetDesk] = useState(0);
  const [delivery, deliver] = useState(0);
  const [address, set] = useState("alex@example.com");
  const [messages, update] = useState(initial);
  const [open, view] = useState<number | null>(null);
  const [error, fail] = useState(false);
  const [sent, accept] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const recent = messages.slice(0, 3);
  const current = messages.find((m) => m.id === open);
  function inspect(id: number) {
    update((rows) => rows.map((m) => (m.id === id ? { ...m, read: true } : m)));
    view(id);
    requestAnimationFrame(() => back.current?.focus({ preventScroll: true }));
  }
  function reset() {
    resetDesk((id) => id + 1);
    set("alex@example.com");
    accept(false);
    fail(false);
    update(initial);
    pause(false);
    deliver(0);
    view(null);
    input.current?.focus();
  }
  return (
    <>
      <section
        className="preview"
        id="preview"
        tabIndex={-1}
        aria-labelledby="demo-title"
      >
        <div className="preview-intro">
          <h2 id="demo-title">
            From form to <em>inbox.</em>
          </h2>
          <p>
            Join the sample waitlist, then open your reply. Nothing leaves this
            tab.
          </p>
        </div>
        <div className="preview-pair">
          <div className="route" aria-hidden="true">
            <img
              key={delivery}
              className={delivery ? "in-flight" : ""}
              onAnimationEnd={() => deliver(0)}
              src="/favicon.svg"
              width="34"
              height="34"
              alt=""
            />
          </div>
          <form
            className="paper-demo"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (paused) return;
              const result = validate([email], { email: address });
              if (!result.body.entry) {
                fail(true);
                accept(false);
                input.current?.focus();
                return;
              }
              const value = String(result.body.entry.values.email);
              update((rows) => [
                {
                  id: rows[0]!.id + 1,
                  email: value,
                  time: "Just now",
                  read: false,
                },
                ...rows,
              ]);
              fail(false);
              if (!document.documentElement.hasAttribute("data-keyboard"))
                deliver((n) => n + 1);
              accept(true);
              view(null);
            }}
          >
            <div className="split">
              <strong>
                <FileText /> Waitlist form
              </strong>
              <button
                type="button"
                className="icon reset-preview"
                title="Reset preview"
                aria-label="Reset preview"
                onClick={reset}
              >
                <RotateCcw />
              </button>
            </div>
            <label>
              Email address
              <input
                ref={input}
                aria-invalid={error}
                aria-describedby="demo-status"
                type="email"
                required
                autoComplete="off"
                value={address}
                onChange={(e) => {
                  set(e.target.value);
                  fail(false);
                  accept(false);
                }}
              />
            </label>
            <button className="btn primary" type="submit" disabled={paused}>
              {paused
                ? "Waitlist closed"
                : sent
                  ? "Send again"
                  : "Join waitlist"}{" "}
              <ArrowRight />
            </button>
            <output
              id="demo-status"
              aria-live="polite"
              className={
                paused ? "" : error ? "failure" : sent ? "success" : ""
              }
            >
              {paused ? (
                <>
                  403 · Paused{" "}
                  <button
                    type="button"
                    className="textlink"
                    onClick={() => pause(false)}
                  >
                    Resume
                  </button>
                </>
              ) : error ? (
                "422 · Enter a valid email address."
              ) : sent ? (
                <>
                  <Check className="feedback" />
                  201 · Added to the inbox
                </>
              ) : (
                "Use any sample email address."
              )}
            </output>
          </form>
          <div className="paper-demo demo-inbox" ref={list}>
            {current ? (
              <div className="sample-detail feedback">
                <button
                  className="textlink"
                  ref={back}
                  onClick={() => {
                    view(null);
                    requestAnimationFrame(() =>
                      list.current
                        ?.querySelector<HTMLButtonElement>(
                          '[data-id="' + current.id + '"]',
                        )
                        ?.focus({ preventScroll: true }),
                    );
                  }}
                >
                  <ArrowLeft />
                  Back to inbox
                </button>
                <small>Waitlist submission</small>
                <strong>{current.email}</strong>
                <time>{current.time}</time>
              </div>
            ) : (
              <>
                <div className="split">
                  <strong>
                    <Inbox /> Inbox
                  </strong>
                  <span className="unread-count" aria-live="polite">
                    {recent.filter((m) => !m.read).length} unread
                  </span>
                </div>
                {recent.map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    data-id={m.id}
                    data-unread={!m.read}
                    aria-label={`${m.email}, ${m.time}${m.read ? "" : ", unread"}`}
                    className={
                      "mail-preview" +
                      (delivery && m.id === messages[0]?.id ? " arrival" : "")
                    }
                    onClick={() => inspect(m.id)}
                  >
                    <span>{m.email}</span>
                    <time>{m.time}</time>
                    <ChevronRight />
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      </section>
      <InboxPreview
        key={resetId}
        messages={messages}
        paused={paused}
        onPause={() => {
          pause(!paused);
          accept(false);
          fail(false);
        }}
      />
    </>
  );
}

const questions = [
  [
    "Do I need JavaScript?",
    "Plain HTML works. Set the method to POST and paste your endpoint into the form’s action. Use Fetch if you want to show a confirmation without leaving the page.",
  ],
  [
    "What happens to invalid submissions?",
    "The endpoint returns a 422 response with a validation error. The inbox only stores valid submissions.",
  ],
  [
    "Can I take my data with me?",
    "Download CSV or JSON from the inbox. You can export everything or just the replies that match your filters.",
  ],
  [
    "Can I host open-forms myself?",
    "Yes. The code is available under the MIT license. Run it locally with Docker Compose or deploy it on your own infrastructure. You choose where replies are stored and who can access the database.",
  ],
  [
    "Can I use this on a live site?",
    "Yes. Use the endpoint from your hosted dashboard or deploy your own API. A localhost URL only works on your machine.",
  ],
];
function FAQ() {
  const [active, setActive] = useState<number | null>(null);
  return (
    <section
      className="example faq-section"
      id="faq"
      tabIndex={-1}
      aria-labelledby="faq-heading"
    >
      <div>
        <h2 id="faq-heading">
          Before you <em>start.</em>
        </h2>
        <Link className="textlink" to="/docs" hash="responses">
          Response codes <ArrowRight />
        </Link>
        <Link className="textlink safety-link" to="/security">
          Self-hosting safeguards <ArrowRight />
        </Link>
      </div>
      <div className="faq">
        {questions.map(([question, answer], index) => {
          const expanded = active === index;
          return (
            <div key={question}>
              <h3>
                <button
                  aria-expanded={expanded}
                  aria-controls={`answer-${index}`}
                  onClick={() => setActive(expanded ? null : index)}
                >
                  {question}
                  <Plus aria-hidden="true" />
                </button>
              </h3>
              <div
                className="answer"
                id={`answer-${index}`}
                aria-hidden={!expanded}
              >
                <div>
                  <p>{answer}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function LandingPage() {
  const { data } = useSession();
  return (
    <>
      <Header />
      <main className="landing">
        <div className="wrap">
          <section className="hero">
            <div>
              <h1>
                A home for your
                <br />
                <em>form submissions.</em>
              </h1>
              <p>
                An open-source backend for React and HTML forms. Validate and
                export replies from one inbox.
              </p>
              <div className="actions">
                <Link
                  className="btn primary"
                  to={data ? "/dashboard" : "/signup"}
                >
                  {data ? "Open dashboard" : "Get started"} <ArrowRight />
                </Link>
                <SectionLink className="btn" target="preview">
                  Try a sample
                </SectionLink>
              </div>
            </div>
            <div className="mailbox">
              <img
                width="1536"
                height="1024"
                className="art"
                src="/mailbox.png"
                alt="A bluebird perched on a red mailbox full of letters among daisies"
              />
              <span className="fireflies" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="butterfly" aria-hidden="true">
                <i />
                <i />
              </span>
            </div>
          </section>
          <section className="example connect">
            <div>
              <img
                className="courier"
                src="/courier.svg"
                width="86"
                height="56"
                alt=""
              />
              <h2>
                Keep your <em>markup.</em>
              </h2>
              <p>
                Define your fields, then connect your React component or HTML
                form to the endpoint.
              </p>
              <Link className="textlink" to="/docs">
                Read the docs <ArrowRight />
              </Link>
            </div>
            <Examples color />
          </section>
          <Walkthrough />
          <FAQ />
        </div>
      </main>
      <Footer illustrated />
    </>
  );
}
export function Missing() {
  return (
    <>
      <Header title="Page not found (404)" />
      <main className="wrap missing">
        <div className="lost-letter">
          <img src="/courier.svg" width="129" height="84" alt="" />
          <span aria-label="Error 404">404</span>
        </div>
        <h1>
          Wrong <em>address.</em>
        </h1>
        <p>
          We couldn’t find this page. Check the link or start again from home.
        </p>
        <div className="actions">
          <Link className="btn primary" to="/">
            Back home <ArrowRight />
          </Link>
          <Link className="btn" to="/docs">
            Read the docs
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
