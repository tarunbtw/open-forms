import { Link, Navigate } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import {
  authClient,
  signIn,
  signUp,
  signOut,
  useAccountSession,
} from "../lib/auth";
import { Header } from "./LandingPage";

type Mode = "signup" | "login" | "forgot" | "verify" | "reset";
const titles = {
  signup: "Create an account",
  login: "Welcome back",
  forgot: "Reset your password",
  verify: "Verify your email",
  reset: "Set a new password",
};
const labels = {
  signup: "Create account",
  login: "Sign in",
  forgot: "Send reset link",
  verify: "Verify email",
  reset: "Update password",
};

export function Account({ mode }: { mode: Mode }) {
  const session = useAccountSession();
  const [token, clearToken] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get("token"),
  );
  useEffect(() => {
    if (mode !== "verify" && mode !== "reset") return;
    const reload = () => window.location.reload();
    window.addEventListener("hashchange", reload);
    return () => window.removeEventListener("hashchange", reload);
  }, [mode]);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [sent, setSent] = useState("");
  const [done, finish] = useState(false);
  const [invalid, expire] = useState(false);
  const [seconds, count] = useState(0);
  const login = mode === "login",
    signup = mode === "signup",
    verify = mode === "verify",
    reset = mode === "reset",
    forgot = mode === "forgot";
  const address =
    sent || (session.needsVerification ? session.data?.user.email : "");
  const confirm = verify && !!token && !invalid;
  const waiting = !!address && !confirm && !reset && !forgot && !invalid;
  useEffect(() => {
    if (!seconds) return;
    const id = setTimeout(() => count((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);
  if ((login || signup) && session.data && !session.isPending && !busy && !sent)
    return (
      <Navigate
        to={session.needsVerification ? "/verify-email" : "/dashboard"}
        replace
      />
    );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    const password = String(data.get("password") ?? "");
    if (signup && !name && !waiting) return fail("Enter your name.");
    if (reset && password !== data.get("confirm"))
      return fail("Passwords do not match.");
    setBusy(true);
    fail("");
    try {
      if (waiting || (verify && !confirm)) {
        const target = address || email;
        const result = await authClient.sendVerificationEmail({
          email: target,
        });
        if (result.error && result.error.status !== 429)
          return fail("Could not request a verification email. Try again.");
        setSent(target);
        expire(false);
        count(60);
        if (result.error) fail("Please wait before requesting another email.");
        return;
      }
      if (confirm) {
        const result = await authClient.verifyEmail({ query: { token } });
        if (result.error) {
          if (
            result.error.status === 400 ||
            result.error.status === 401 ||
            result.error.status === 403
          ) {
            clearToken(null);
            expire(true);
            return;
          }
          return fail("Could not verify your email. Try again shortly.");
        }
        window.location.replace("/dashboard");
        return;
      }
      if (forgot) {
        const result = await authClient.requestPasswordReset({ email });
        if (result.error && result.error.status !== 429)
          return fail("Could not request a reset. Try again.");
        setSent(email);
        count(60);
        return;
      }
      if (reset) {
        if (!token) return;
        const result = await authClient.resetPassword({
          token,
          newPassword: password,
        });
        if (result.error) {
          if (result.error.code === "INVALID_TOKEN") expire(true);
          else fail("Could not change your password. Try again shortly.");
          return;
        }
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname,
        );
        finish(true);
        return;
      }
      const result = login
        ? await signIn.email({ email, password })
        : await signUp.email({ email, password, name });
      if (
        result.error?.code === "EMAIL_NOT_VERIFIED" ||
        (signup && result.data && !result.data.token)
      ) {
        setSent(email);
        if (signup) count(60);
        return;
      }
      if (!result.error) {
        window.location.replace("/dashboard");
        return;
      }
      fail(
        result.error.status === 429
          ? "Too many attempts. Try again shortly."
          : result.error.status >= 500 || !result.error.status
            ? "Cannot reach the API. Try again."
            : login
              ? "Check your email and password."
              : "Could not create your account. Check your details or try signing in.",
      );
    } catch {
      fail("Cannot reach the API. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const expiredReset = reset && !done && (!token || invalid);
  const emailed = forgot && !!sent;
  const needsMail = waiting && !signup && !seconds;
  const button = needsMail
    ? "Send verification email"
    : waiting
      ? "Resend verification email"
      : verify && !confirm
        ? "Send verification email"
        : labels[mode];
  return (
    <>
      <Header />
      <main className="account">
        <h2>
          {done
            ? "Password updated"
            : expiredReset
              ? "Reset link unavailable"
              : invalid
                ? "Verification link expired"
                : needsMail
                  ? "Verify your email"
                  : emailed || waiting
                    ? "Check your email"
                    : titles[mode]}
        </h2>
        {done ? (
          <p>
            Your sessions have been signed out. Sign in with your new password.
          </p>
        ) : expiredReset ? (
          <p>
            This link is invalid, expired or already used.{" "}
            <Link to="/forgot-password">Request a new link</Link>
          </p>
        ) : emailed ? (
          <>
            <p role="status">
              If an account exists for {sent}, a reset link will arrive shortly.
              It expires in 15 minutes.
            </p>
            <button
              className="btn"
              disabled={seconds > 0}
              onClick={() => setSent("")}
            >
              {seconds
                ? "Try again in " + seconds + "s"
                : "Request another link"}
            </button>
          </>
        ) : (
          <>
            {waiting ? (
              <p role="status">
                Verify {address} to continue. Verification links expire in one
                hour.
              </p>
            ) : confirm ? (
              <p>Confirm your email address to open your dashboard.</p>
            ) : verify ? (
              <p>
                Enter your account email to request a new verification link.
              </p>
            ) : forgot ? (
              <p>Enter your account email to receive a password reset link.</p>
            ) : null}
            <form onSubmit={submit}>
              <fieldset disabled={busy || session.isPending}>
                {!waiting && !confirm && (
                  <>
                    {signup && (
                      <label>
                        Name
                        <input
                          required
                          name="name"
                          autoComplete="name"
                          maxLength={80}
                          placeholder="Your name"
                        />
                      </label>
                    )}
                    {!reset && (
                      <label>
                        Email
                        <input
                          required
                          name="email"
                          type="email"
                          maxLength={254}
                          autoComplete="email"
                          placeholder="you@example.com"
                        />
                      </label>
                    )}
                    {!verify && !forgot && (
                      <label>
                        {reset ? "New password" : "Password"}
                        <input
                          required
                          name="password"
                          type="password"
                          autoComplete={
                            login ? "current-password" : "new-password"
                          }
                          minLength={login ? 1 : 12}
                          maxLength={128}
                          placeholder={
                            login ? "Your password" : "At least 12 characters"
                          }
                        />
                      </label>
                    )}
                    {reset && (
                      <label>
                        Confirm password
                        <input
                          required
                          type="password"
                          name="confirm"
                          autoComplete="new-password"
                          maxLength={128}
                        />
                      </label>
                    )}
                  </>
                )}
                {error && <p role="alert">{error}</p>}
                <button className="btn primary" disabled={seconds > 0}>
                  {busy
                    ? "Please wait…"
                    : seconds
                      ? button + " in " + seconds + "s"
                      : button}
                </button>
              </fieldset>
            </form>
          </>
        )}
        {login && !waiting && (
          <p>
            <Link to="/forgot-password">Forgot password?</Link>
          </p>
        )}
        {session.needsVerification && waiting ? (
          <button
            className="btn"
            onClick={async () => {
              await signOut();
              window.location.replace("/login");
            }}
          >
            Sign out
          </button>
        ) : login && waiting ? (
          <button
            className="btn"
            onClick={() => {
              setSent("");
              count(0);
              fail("");
            }}
          >
            Back to sign in
          </button>
        ) : (
          <p>
            {login ? "New here? " : signup ? "Have an account? " : ""}
            <Link to={login ? "/signup" : "/login"}>
              {login ? "Create an account" : "Sign in"}
            </Link>
          </p>
        )}
      </main>
    </>
  );
}
