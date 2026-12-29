import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Header, Footer } from "./LandingPage";
import { Examples, Snippet } from "./Examples";
import { API_BASE_URL } from "../lib/config";

const sections = [
  ["start", "Quickstart"],
  ["connect", "Connect your form"],
  ["fields", "Field rules"],
  ["responses", "Response codes"],
  ["retries", "Limits and retries"],
  ["inbox", "Inbox and exports"],
  ["manage", "Manage endpoints"],
  ["account", "Account access"],
  ["local", "Run locally"],
] as const;
const statuses = [
  ["201", "Saved. Keep the returned submission ID."],
  ["400", "Check the request syntax and the idempotency key."],
  ["403", "Collection is paused. Resume it from Form actions."],
  ["404", "Check the URL. Archived forms and replaced URLs also return 404."],
  [
    "409",
    "This key was used with different data. Use a new key for a new submission.",
  ],
  ["413", "Reduce the request body to 256 KiB or less."],
  ["415", "Send JSON or form data. File uploads are unsupported."],
  ["422", "Correct missing, unexpected or invalid fields."],
  ["429", "Wait the number of seconds in the Retry-After header."],
];
function Contents() {
  const [active, set] = useState<string>("start");
  useEffect(() => {
    const nodes = sections.map(([id]) => document.getElementById(id)!);
    function track() {
      const last =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;
      const current = nodes
        .filter((node) => node.getBoundingClientRect().top <= 140)
        .at(-1);
      set(last ? "local" : (current?.id ?? "start"));
    }
    track();
    window.addEventListener("scroll", track, { passive: true });
    return () => window.removeEventListener("scroll", track);
  }, []);
  return (
    <aside className="guide-index" aria-label="Documentation sections">
      <small>Documentation</small>
      <div>
        {sections.map(([id, title]) => (
          <a
            key={id}
            href={"#" + id}
            aria-current={active === id ? "location" : undefined}
          >
            {title}
          </a>
        ))}
      </div>
      <select
        aria-label="Jump to section"
        value={active}
        onChange={(e) => {
          window.location.hash = e.target.value;
        }}
      >
        {sections.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </aside>
  );
}

export function Docs() {
  return (
    <>
      <Header title="Documentation" />
      <main className="guide wrap">
        <Contents />
        <div className="guide-body">
          <section id="start">
            <h1>Your first endpoint</h1>
            <p>
              Build a waitlist with one required email field. Use sample data
              while running locally.
            </p>
            <ol>
              <li>
                <Link to="/signup">Create an account</Link> and verify your
                email. For local testing, open{" "}
                <a href="http://127.0.0.1:8025">Mailpit</a> to find the link.
              </li>
              <li>
                Choose <Link to="/dashboard/new">New form</Link>, enter a name,
                then select <strong>Waitlist</strong> and{" "}
                <strong>Create endpoint</strong>.
              </li>
              <li>
                Open <strong>Test form</strong>. Choose{" "}
                <strong>Fill sample</strong>, then{" "}
                <strong>Send test submission</strong>. Open{" "}
                <strong>View inbox</strong>. A successful test saves a real
                submission.
              </li>
            </ol>
          </section>
          <section id="connect">
            <h2>Connect your form</h2>
            <p>
              Copy the full URL from <strong>Endpoint</strong> and replace the
              example URL below. Each input’s <code>name</code> must match a
              field key.
            </p>
            <Examples />
            <p>
              A standard HTML submission opens the JSON response in the browser.
              Use Fetch or the{" "}
              <a href="https://github.com/tarunbtw/open-forms/tree/main/packages/react">
                React component
              </a>{" "}
              to stay on the page. Install the React package from source before
              using the example.
            </p>
            <p>
              The URL accepts public POST requests. Reading entries requires a
              signed-in owner. Keep dashboard credentials out of client code.
            </p>
          </section>
          <section id="fields">
            <h2>Field rules</h2>
            <p>
              Use up to 100 unique keys. Start with a letter and use letters,
              digits or underscores. Keys can be up to 64 characters long.
            </p>
            <dl className="reference">
              <div>
                <dt>text, textarea</dt>
                <dd>Set minimum and maximum lengths under Validation rules.</dd>
              </div>
              <div>
                <dt>email, url</dt>
                <dd>
                  Send a valid address or a full URL such as{" "}
                  <code>{"https://example.com"}</code>.
                </dd>
              </div>
              <div>
                <dt>number</dt>
                <dd>
                  Set a numeric range. Numeric strings from HTML inputs also
                  work.
                </dd>
              </div>
              <div>
                <dt>boolean</dt>
                <dd>
                  Send <code>true</code> or <code>false</code>. An unchecked
                  HTML checkbox may omit the field.
                </dd>
              </div>
              <div>
                <dt>date, phone</dt>
                <dd>Stored as text. Validate the format in your form.</dd>
              </div>
            </dl>
            <p>
              The endpoint accepts JSON objects, URL-encoded forms and text-only
              multipart forms. Missing required fields and extra keys return
              422.
            </p>
          </section>
          <section id="responses">
            <h2>Response codes</h2>
            <p>
              On success the API returns <code>201 Created</code>. The version
              identifies the schema used to validate the entry.
            </p>
            <Snippet
              code={
                '{\n  "id": "70ac0a95-0bfe-42e6-b680-bc7639d613cf",\n  "received": true,\n  "version": 1\n}'
              }
            />
            <dl className="reference codes">
              {statuses.map(([code, label]) => (
                <div key={code}>
                  <dt>{code}</dt>
                  <dd>{label}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section id="retries">
            <h2>Limits and retries</h2>
            <p>
              In any 60 seconds, one IP can make 20 attempts per form and 60
              across forms. Each form accepts up to 120 attempts across all IPs.
              Invalid submissions and retries count toward these request limits.
            </p>
            <p>
              Check the dashboard for account limits. Only new, accepted
              submissions count toward monthly usage. Deleting a form keeps that
              usage until the next month starts at 00:00 UTC.
            </p>
            <p>
              For each new submission, generate an <code>Idempotency-Key</code>.
              If a request times out, retry with the same key and fields.
            </p>
            <Snippet
              code={`const key = crypto.randomUUID();
const send = () => fetch(
  "${API_BASE_URL}/v1/f/YOUR_FORM_ID",
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key
    },
    body: JSON.stringify({ email: "alex@example.com" })
  }
);
const response = await send();`}
            />
            <p>
              Call <code>send()</code> again to retry. A replay returns the
              original receipt and <code>Idempotency-Replayed: true</code>.
              Without a key, each valid request creates a new row.
            </p>
          </section>
          <section id="inbox">
            <h2>Inbox and exports</h2>
            <p>
              The <Link to="/dashboard/inbox">inbox</Link> combines active and
              paused forms. Search by form name or submitted value. Select{" "}
              <strong>Unread</strong> to narrow the results.
            </p>
            <p>
              Load 25 more entries at a time. New replies wait behind{" "}
              <strong>New submissions available</strong> so you can keep
              reading.
            </p>
            <p>
              Choose <strong>Export</strong> for CSV or JSON. Downloads include
              all pages, with an option to keep your filters. A submission that
              arrives during a download appears in the next export.
            </p>
          </section>
          <section id="manage">
            <h2>Manage endpoints</h2>
            <p>Open a form and choose the three-dot menu beside its name.</p>
            <dl className="reference">
              <div>
                <dt>Pause</dt>
                <dd>Stop new submissions. Resume at the same URL.</dd>
              </div>
              <div>
                <dt>Archive</dt>
                <dd>
                  Move the form to{" "}
                  <Link to="/dashboard/archived">Archived</Link>. You can still
                  read and export replies. Restoring leaves collection paused.
                </dd>
              </div>
              <div>
                <dt>Delete</dt>
                <dd>
                  Open an archived form and choose <strong>Delete form</strong>.
                  Export any replies you need, then type the exact form name.
                  This permanently deletes the form and its replies.
                </dd>
              </div>
              <div>
                <dt>Regenerate</dt>
                <dd>
                  Replace the public URL immediately. Update every integration.
                  Existing entries stay in your inbox.
                </dd>
              </div>
            </dl>
          </section>
          <section id="account">
            <h2>Account access</h2>
            <p>
              Use the method you chose at signup. Each email has one sign-in
              method. If you chose <strong>Continue with Google</strong>, use
              Google every time. Only password accounts can request a reset
              link.
            </p>
            <p>
              Verification links expire after one hour.{" "}
              <Link to="/verify-email">Request a new link</Link> if yours has
              expired. For local development, check Mailpit.
            </p>
            <p>
              Use <Link to="/forgot-password">Forgot password?</Link> to request
              a reset link. It expires after 15 minutes. Choose a password with
              at least 12 characters. Resetting your password signs you out on
              all devices.
            </p>
            <p>
              To delete your account, open{" "}
              <strong>Account → Delete account</strong>. Download all
              submissions, including archived replies, before you continue.
              Verify with your password or original Google account, then type{" "}
              <code>DELETE</code> within five minutes. This removes every form
              and ends all sessions. Your Google account is unaffected.
            </p>
          </section>
          <section id="local">
            <h2>Run locally</h2>
            <p>
              For a local Docker setup, follow the{" "}
              <a href="https://github.com/tarunbtw/open-forms#run-locally">
                Compose guide
              </a>
              . It includes PostgreSQL and Mailpit. Keep the test inbox private.
              Before collecting real replies, read the{" "}
              <Link to="/security">self-hosting checklist</Link>.
            </p>
            <h3>Using npm</h3>
            <p>
              Start with Node.js 22.12 or later, npm, PostgreSQL and Mailpit.
              From the repository root, install dependencies and copy the
              example files on a fresh checkout.
            </p>
            <Snippet
              code={
                "npm ci\ncp -n apps/api/.env.example apps/api/.env\ncp -n apps/web/.env.example apps/web/.env\nopenssl rand -hex 32"
              }
            />
            <p>
              In <code>apps/api/.env</code>, set <code>DATABASE_URL</code> to
              your development database and <code>BETTER_AUTH_SECRET</code> to
              the generated value. Keep secrets out of the web environment.
            </p>
            <p>
              Run <code>npm run mailpit</code> in one terminal. In a second
              terminal, migrate the database and start both servers.
            </p>
            <Snippet code={"npm run db:migrate\nnpm run dev"} />
            <p>
              Open <a href="http://127.0.0.1:5173">127.0.0.1:5173</a>. Local
              endpoints only work on this computer.
            </p>
          </section>
          <div className="split guide-end">
            <Link className="textlink" to="/dashboard/new">
              Create a form <ArrowRight />
            </Link>
            <a href="#start">
              Back to top <ArrowUp />
            </a>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
