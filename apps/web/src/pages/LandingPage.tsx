import { Link } from "@tanstack/react-router";
import { email } from "../lib/preview";
import { validate } from "../lib/localSchema";
import {
  Mail,
  ArrowRight,
  ArrowUpRight,
  Sun,
  Moon,
  Copy,
  Check,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useTheme } from "../lib/theme";

const repo = "https://github.com/tarunbtw/open-forms";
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
      className="icon"
      aria-label={dark ? "Use light theme" : "Use dark theme"}
      onClick={() => setMode(dark ? "light" : "dark")}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
export function Header() {
  return (
    <header className="wrap">
      <Brand />
      <nav>
        <Link to="/docs">Docs</Link>
        <a href={repo}>
          GitHub <ArrowUpRight size={14} />
        </a>
      </nav>
      <div className="actions">
        <ThemeButton />
        <Link to="/login" className="btn small">
          Sign in
        </Link>
      </div>
    </header>
  );
}
export function Snippet({ code }: { code: string }) {
  const [copied, set] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      set(true);
      setTimeout(() => set(false), 1600);
    } catch {
      toast.error("Select the text to copy it manually.");
    }
  }
  return (
    <div className="snippet">
      <pre>{code}</pre>
      <button className="icon" onClick={copy} aria-label="Copy example">
        {copied ? <Check /> : <Copy />}
      </button>
    </div>
  );
}
function Walkthrough() {
  const [address, set] = useState("alex@example.com");
  const [received, accept] = useState("");
  const [error, fail] = useState(false);
  return (
    <>
      <section className="example try">
        <div className="paper-demo">
          <div className="split">
            <small>Newsletter</small>
            <img src="/favicon.svg" width="26" alt="" />
          </div>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const result = validate([email], { email: address });
              fail(result.status !== 201);
              accept(result.body.entry?.values.email ?? "");
            }}
          >
            <label>
              Email address
              <input
                type="email"
                value={address}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <button className="btn primary">
              Try submission <ArrowRight />
            </button>
            <output aria-live="polite">
              {error
                ? "422 · Enter a valid email address."
                : received
                  ? "201 · Received " + received
                  : "Browser preview · No email is sent."}
            </output>
          </form>
        </div>
        <div>
          <h2>
            Catch mistakes <em>early.</em>
          </h2>
          <p>
            Require an email, check a date, or reject unexpected fields. Try
            changing the example address to see how the schema responds.
          </p>
        </div>
      </section>
      <section className="example">
        <div>
          <h2>Read every reply.</h2>
          <p>
            Search your inbox, filter unread messages, or take the whole set
            with you as a CSV or JSON file.
          </p>
          <Link className="textlink" to="/dashboard/inbox">
            Explore the inbox <ArrowRight />
          </Link>
        </div>
        <div className="paper-demo">
          <div className="split">
            <small>Inbox preview</small>
            <Mail />
          </div>
          {[
            received || "alex@example.com",
            "maya@example.com",
            "jon@example.com",
          ].map((v, i) => (
            <div className="mail-preview" key={i}>
              <i className={!i ? "dot" : ""} />
              <span>{v}</span>
              <time>{!i ? "Just now" : i === 1 ? "Yesterday" : "Monday"}</time>
            </div>
          ))}
        </div>
      </section>
      <section className="example">
        <h2>Before you start</h2>
        <div className="faq">
          {[
            [
              "Do I need a JavaScript library?",
              "No. A standard HTML form with a POST action works. You can also send JSON using fetch.",
            ],
            [
              "Where do demo submissions go?",
              "Your inbox lives in this browser. The local development server holds recent requests in memory until it restarts. Use sample data only.",
            ],
            [
              "Can I use the endpoint on my live site?",
              "The current demo is for local testing. Public deployment and self-hosting instructions are still in development.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}

export function LandingPage() {
  return (
    <>
      <Header />
      <main className="wrap">
        <section className="hero">
          <div>
            <h1>
              A home for your
              <br />
              <em>form submissions.</em>
            </h1>
            <p>
              Keep your own HTML. Point it at one endpoint to validate, collect,
              and export responses.
            </p>
            <div className="actions">
              <Link className="btn primary" to="/dashboard">
                Try the demo <ArrowRight />
              </Link>
              <Link className="btn" to="/docs">
                Read the docs
              </Link>
            </div>
          </div>
          <img
            width="1536"
            height="1024"
            className="art"
            src="/mailbox.png"
            alt="A bluebird perched on a red mailbox full of letters among daisies"
          />
        </section>
        <section className="example">
          <div>
            <h2>Start with a form.</h2>
            <p>
              Define the fields you expect, then set your form’s action to its
              endpoint. Your styles and markup stay yours.
            </p>
            <Link className="textlink" to="/docs">
              See how it works <ArrowRight />
            </Link>
          </div>
          <Snippet
            code={
              '<form action="/v1/f/contact" method="post">\n  <input name="email" type="email" required />\n  <button>Subscribe</button>\n</form>'
            }
          />
        </section>
        <Walkthrough />
      </main>
      <footer className="wrap">
        <Brand />
        <a href={repo}>
          Source on GitHub <ArrowUpRight />
        </a>
      </footer>
    </>
  );
}
export function Docs() {
  return (
    <>
      <Header />
      <main className="reading">
        <small>Documentation</small>
        <h2>Your first endpoint</h2>
        <p>
          Use sample data only. The dashboard keeps your inbox in this browser.
          Local endpoints run with the development server.
        </p>
        <h3>1. Define the fields</h3>
        <p>
          Choose <Link to="/dashboard/new">New form</Link>, enter a name and
          select Waitlist. You’ll get a required email field. Field keys must
          start with a letter and contain only letters, digits and underscores.
        </p>
        <h3>2. Create the endpoint</h3>
        <p>
          Choose Create endpoint. Copy the URL or a generated HTML, cURL or
          Fetch example. The local URL works on this machine. Reopen the
          dashboard after restarting the server to register it again.
        </p>
        <h3>3. Test a submission</h3>
        <p>
          Open Test form. Try an invalid address to see a 422 response, then
          submit alex@example.com. Choose View inbox after the 201 response. On
          a static preview, the same validation runs in the browser without an
          HTTP endpoint.
        </p>
        <h3>4. Connect your HTML</h3>
        <p>
          Replace the example URL below with your local endpoint. The name on
          each input must match its field key.
        </p>
        <Snippet
          code={
            '<form action="https://forms.example.com/v1/f/contact"\n      method="post">\n  <input type="email" name="email" required />\n  <button type="submit">Join</button>\n</form>'
          }
        />
        <h3>Self-hosting</h3>
        <p>
          Docker setup is still in development. Follow the{" "}
          <a href={repo}>repository on GitHub</a> for updates.
        </p>
      </main>
    </>
  );
}
export function Missing() {
  return (
    <>
      <Header />
      <main className="center">
        <small>Error 404</small>
        <h2>Wrong address.</h2>
        <p>There’s no page at this URL.</p>
        <Link className="btn primary" to="/">
          Back home <ArrowRight />
        </Link>
      </main>
    </>
  );
}
