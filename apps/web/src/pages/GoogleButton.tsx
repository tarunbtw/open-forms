import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { authClient, useAuthSettings } from "../lib/auth";

export function googleError() {
  const error = new URLSearchParams(window.location.search).get("error");
  switch (error) {
    case null:
      return "";
    case "access_denied":
      return "Google sign-in cancelled.";
    case "account_not_linked":
      return "Sign in with your password first. Then open Account and choose Link Google.";
    case "email_does_not_match":
      return "Choose the Google account with the same email address.";
    case "GOOGLE_EMAIL_UNVERIFIED":
      return "Choose a verified Google email.";
    default:
      return "Google sign-in failed or expired. Please try again.";
  }
}

export function GoogleButton({
  user,
  disabled,
}: {
  user?: { id: string; emailVerified: boolean };
  disabled: boolean;
}) {
  const settings = useAuthSettings().data;
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const accounts = useQuery({
    queryKey: ["linked-accounts", user?.id],
    enabled: !!user && !!settings?.googleEnabled,
    queryFn: async () => {
      const result = await authClient.listAccounts();
      if (result.error) throw Error();
      return result.data.some((a) => a.providerId === "google");
    },
  });
  if (!settings?.googleEnabled) return null;
  if (settings.appOrigin !== window.location.origin)
    return (
      <a
        className="textlink"
        href={settings.appOrigin + (user ? "/dashboard" : "/login")}
      >
        Open the configured site for Google sign-in
      </a>
    );
  if (user) {
    if (accounts.isPending) return <span>Checking Google connection…</span>;
    if (accounts.isError)
      return (
        <button className="textlink" onClick={() => void accounts.refetch()}>
          Retry checking Google connection
        </button>
      );
    if (accounts.data) return <span role="status">Google connected</span>;
    if (!user.emailVerified)
      return <Link to="/verify-email">Verify your email to link Google</Link>;
  }
  async function start() {
    setBusy(true);
    fail("");
    try {
      const response = await fetch(
        "/api/auth/" + (user ? "link-social" : "sign-in/social"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider: "google" }),
        },
      );
      if (!response.ok) throw Error();
      const url = new URL((await response.json()).url);
      if (url.origin !== "https://accounts.google.com") throw Error();
      window.location.assign(url.href);
    } catch {
      fail("Could not start Google sign-in. Try again.");
      setBusy(false);
    }
  }
  const message = error || (user ? googleError() : "");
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
        {busy
          ? "Opening Google…"
          : user
            ? "Link Google"
            : "Continue with Google"}
      </button>
      {message && <p role="alert">{message}</p>}
      {!user && <span>or use email</span>}
    </div>
  );
}
