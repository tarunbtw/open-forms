import { useState } from "react";

import { useAuthSettings } from "../lib/auth";

export function googleError() {
  const error = new URLSearchParams(window.location.search).get("error");
  switch (error) {
    case null:
      return "";
    case "access_denied":
      return "Google sign-in cancelled.";
    case "account_not_linked":
      return "This email is already in use. Sign in with your email and password.";
    case "GOOGLE_EMAIL_UNVERIFIED":
      return "Choose a verified Google email.";
    default:
      return "Google sign-in failed or expired. Please try again.";
  }
}

export function GoogleButton({ disabled }: { disabled: boolean }) {
  const settings = useAuthSettings().data;
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  if (!settings?.googleEnabled) return null;
  if (settings.appOrigin !== window.location.origin)
    return (
      <a className="textlink" href={settings.appOrigin + "/login"}>
        Open the configured site for Google sign-in
      </a>
    );
  async function start() {
    setBusy(true);
    fail("");
    try {
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "google" }),
      });
      if (!response.ok) throw Error();
      const url = new URL((await response.json()).url);
      if (url.origin !== "https://accounts.google.com") throw Error();
      window.location.assign(url.href);
    } catch {
      fail("Could not start Google sign-in. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="google-entry">
      <button
        type="button"
        className="btn"
        disabled={disabled || busy}
        onClick={start}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6a5.1 5.1 0 0 1-2.2 3.3v2.8h3.6c2.1-2 3.2-4.8 3.2-8.1"
          />
          <path
            fill="#34A853"
            d="M12 23c3 0 5.5-1 7.4-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6H2v2.9A11 11 0 0 0 12 23"
          />
          <path
            fill="#FBBC05"
            d="M5.7 14a6.7 6.7 0 0 1 0-4V7.1H2a11 11 0 0 0 0 9.8z"
          />
          <path
            fill="#EA4335"
            d="M12 5.4c1.7 0 3.2.6 4.3 1.7l3.2-3.2A10.9 10.9 0 0 0 2 7.1L5.7 10A6.6 6.6 0 0 1 12 5.4"
          />
        </svg>
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>
      {error && <p role="alert">{error}</p>}
      <span>or use email</span>
    </div>
  );
}
