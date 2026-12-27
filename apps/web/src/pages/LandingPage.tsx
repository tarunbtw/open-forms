import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Sun, Moon, Copy, Check } from "lucide-react";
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
          The demo runs in your browser. Use sample data only. Submissions stay
          on this device and the example URLs below are illustrative.
        </p>
        <h3>1. Define the fields</h3>
        <p>
          Open the <Link to="/dashboard">demo dashboard</Link>, choose New form
          and give it a name. In Schema, add a required email field called
          “email”.
        </p>
        <h3>2. Test a submission</h3>
        <p>
          Open Test form and enter a sample address. Submit the form to see the
          response in your inbox. Select the row to read it or choose Export to
          download the data.
        </p>
        <h3>3. Connect your HTML</h3>
        <p>
          On a connected server, replace the example URL with your endpoint.
          Field names must match your schema.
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
