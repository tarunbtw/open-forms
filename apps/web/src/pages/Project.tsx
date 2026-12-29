import { Link, useLocation } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Header, Footer, repo } from "./LandingPage";
import license from "../../../../LICENSE?raw";
import "./project.css";

const operator = import.meta.env.VITE_OPERATOR_NAME?.trim();
const contact = import.meta.env.VITE_CONTACT_EMAIL?.trim();
const details = import.meta.env.VITE_PRIVACY_DETAILS?.trim();

function Contact() {
  return (
    <section>
      <h2>Contact</h2>
      <p>
        {operator && (
          <>
            Run by <strong>{operator}</strong>.{" "}
          </>
        )}
        {contact ? (
          <>
            Email <a href={"mailto:" + contact}>{contact}</a> for help or
            incident reports.
          </>
        ) : (
          "No operator email is listed. Ask whoever gave you access before sharing personal data."
        )}{" "}
        Keep passwords, reset links and replies out of public issues.
      </p>
    </section>
  );
}

function About() {
  return (
    <>
      <p className="lead">
        open-forms is an open-source backend for React and HTML forms.
      </p>
      <p>
        Define your fields and add the endpoint to your form. Valid replies
        appear in your private inbox. Pause collection, replace the URL or
        export replies as CSV or JSON.
      </p>
      <p>
        <Link to="/" hash="preview">
          Try the sample
        </Link>{" "}
        in your browser or{" "}
        <Link to="/docs" hash="local">
          run your own copy
        </Link>{" "}
        with its own accounts and database. Review the{" "}
        <Link to="/security">security checklist</Link> before going live.
      </p>
      <p>
        <a href={repo}>
          Source code <ArrowUpRight />
        </a>
        {" · "}
        <Link to="/license">MIT license</Link>
      </p>
    </>
  );
}

function Privacy() {
  return (
    <>
      <p className="operator-details">
        {details ||
          "Hosting, providers and retention schedules are unspecified. Use sample data until the operator confirms them."}
      </p>
      <h2>Form replies</h2>
      <p>
        Form owners decide what to collect and why. They can read and export
        replies. Database and backup administrators may also have access.
        Self-hosted copies don’t forward replies to project maintainers by
        default.
      </p>
      <p>
        We store accepted answers, submission time, form and schema IDs, read
        status and, for retries, the supplied key and request fingerprint.
      </p>
      <h2>Accounts and sessions</h2>
      <p>
        Sign-in uses your name, email, verification status and password hash or
        Google ID. Google may supply a profile image. We discard Google tokens
        after sign-in. The mail provider handles verification and recovery
        messages.
      </p>
      <p>
        Cookies support sign-in and verification. Sessions may record IP and
        browser details. Request limits use temporary keyed hashes of IP
        addresses and emails. Hosts may log IPs, times and URLs. Your theme
        stays in local storage and the sample stays in browser memory.
      </p>
      <h2>Retention and requests</h2>
      <p>
        Replies never expire automatically. Pausing or archiving keeps them.
        Deleting an archived form or account removes its replies from the live
        database. Exports, emails, logs and backups may remain.
      </p>
      <p>
        Ask the form owner for access, corrections or deletion. Include the form
        name and approximate submission time. Contact the operator for account
        requests or help finding the owner. Rights and complaint options vary by
        jurisdiction.
      </p>
      <Contact />
    </>
  );
}

function Terms() {
  return (
    <>
      <p className="lead">
        These terms apply to this service. The{" "}
        <Link to="/license">MIT license</Link> covers the code.
      </p>
      <h2>Using open-forms</h2>
      <p>
        Secure your account, sign out on shared devices and report suspicious
        activity. Access only authorized records. No spam, impersonation,
        phishing, unlawful collection, disruption or bypassing access controls
        and rate limits.
      </p>
      <h2>Running a form</h2>
      <p>
        Explain why you collect data, obtain required permissions and collect
        only what you need. Offer a contact for corrections and deletion.
        Protect exports and delete unneeded copies.
      </p>
      <p>
        Anyone with the URL can submit. Treat replies as untrusted. Never
        request passwords, financial credentials, medical records or other
        sensitive data.
      </p>
      <h2>Access and deletion</h2>
      <p>
        The operator may restrict access for maintenance, abuse or legal
        reasons. Availability and recovery aren’t guaranteed. Export records
        before permanent deletion. You cannot undo it.
      </p>
      <p>
        Your statutory rights remain protected. See the{" "}
        <Link to="/privacy">privacy policy</Link>.
      </p>
      <Contact />
    </>
  );
}

function Security() {
  return (
    <>
      <p className="lead">
        Anyone can submit to a public endpoint. Only the signed-in owner can
        read replies in the dashboard.
      </p>
      <p>
        Schema checks validate fields. Retry keys reduce duplicates. Rate limits
        persist across restarts. None of these checks verifies sender identity.
      </p>
      <p>
        PostgreSQL stores readable JSON without end-to-end encryption. Restrict
        database and backup access.
      </p>
      <h2>Before going live</h2>
      <ol>
        <li>
          Keep Compose and Mailpit private. Mailpit exposes verification and
          reset links.
        </li>
        <li>
          Use one HTTPS origin and a trusted proxy. Keep Node and PostgreSQL
          private. Restrict signups for private sites.
        </li>
        <li>
          Use unique secrets and verified email delivery. Encrypt storage and
          backups. Test restores.
        </li>
        <li>
          Update dependencies, monitor abuse, minimize logs and publish
          retention periods and incident contacts.
        </li>
      </ol>
      <p>
        <a href={repo + "/blob/main/docs/setup.md#https-deployments"}>
          Deployment instructions <ArrowUpRight />
        </a>
      </p>
      <h2>Compliance</h2>
      <p>
        Review your hosting, contracts and data flows. The project claims no SOC
        2 attestation, ISO 27001 certification, GDPR compliance or guaranteed
        data region.
      </p>
      <Contact />
    </>
  );
}

function License() {
  return (
    <>
      <div className="license-copy">
        {license
          .trim()
          .split(/\n\n+/)
          .slice(1)
          .map((text) => (
            <p key={text}>{text}</p>
          ))}
      </div>
      <h2>Third-party notices</h2>
      <p>
        Dependencies retain their licenses. Local fonts use the{" "}
        <a href="/font-licenses.txt">SIL Open Font License</a>.
      </p>
    </>
  );
}

const pages = [
  { path: "/about", title: "About open-forms", Body: About },
  { path: "/privacy", title: "Privacy policy", Body: Privacy },
  { path: "/terms", title: "Terms of use", Body: Terms },
  { path: "/security", title: "Security", Body: Security },
  { path: "/license", title: "MIT license", Body: License },
] as const;

export function Project() {
  const path = useLocation().pathname.replace(/\/$/, "");
  const page = pages.find((item) => item.path === path) ?? pages[0];
  return (
    <>
      <Header title={page.title} />
      <main className="guide wrap project">
        <aside className="project-index" aria-label="Project pages">
          <small>open-forms</small>
          {pages.map((item) => (
            <Link key={item.path} to={item.path}>
              {item.title}
            </Link>
          ))}
        </aside>
        <article className="guide-body">
          <h1>{page.title}</h1>
          {page.path !== "/about" && page.path !== "/license" && (
            <time dateTime="2026-12-28">Updated December 28, 2026</time>
          )}
          <page.Body />
        </article>
      </main>
      <Footer />
    </>
  );
}
