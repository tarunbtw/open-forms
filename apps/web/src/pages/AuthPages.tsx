import { GoogleButton, googleError } from "./GoogleButton";
import { Link, Navigate } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import {
  authClient,
  signIn,
  signUp,
  signOut,
  useAccountSession,
} from "../lib/auth";
import { Eye, EyeOff, MailCheck } from "lucide-react";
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

function Password({
  login = false,
  confirm = false,
}: {
  login?: boolean;
  confirm?: boolean;
}) {
  const [shown, reveal] = useState(false);
  const id = confirm ? "confirm" : "password";
  const label = confirm
    ? "Confirm password"
    : login
      ? "Password"
      : "New password";
  return (
    <div className="password">
      <div className="split">
        <label htmlFor={id}>{label}</label>
        {login && <Link to="/forgot-password">Forgot password?</Link>}
      </div>
      <div className="password-input">
        <input
          id={id}
          required
          type={shown ? "text" : "password"}
          name={id}
          autoComplete={login ? "current-password" : "new-password"}
          minLength={login ? 1 : 12}
          maxLength={128}
          placeholder={
            login
              ? "Your password"
              : confirm
                ? "Repeat your password"
                : "At least 12 characters"
          }
        />
        <button
          className="icon"
          aria-label={
            (shown ? "Hide " : "Show ") +
            (confirm ? "confirmation" : "password")
          }
          type="button"
          onClick={() => reveal(!shown)}
        >
          {shown ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </div>
  );
}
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
  const [error, fail] = useState(() => (mode === "login" ? googleError() : ""));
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
      if (
        result.error.code === "EMAIL_IN_USE" ||
        result.error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
      )
        return fail("Email already in use. Please sign in.");
      if (result.error.code === "GOOGLE_DISABLED")
        return fail(
          "This account uses Google. Ask the administrator to enable Google sign-in.",
        );
      if (result.error.code === "GOOGLE_REQUIRED")
        return fail("This account uses Google. Continue with Google.");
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
        {(waiting || emailed || confirm || done) && (
          <MailCheck className="mail-state feedback" aria-hidden />
        )}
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
            You’re signed out on all devices. Use your new password to sign in.
          </p>
        ) : expiredReset ? (
          <p>
            This link is invalid, expired or already used.{" "}
            <Link to="/forgot-password">Request a new link</Link>
          </p>
        ) : emailed ? (
          <>
            <p role="status">
              If {sent} uses password sign-in, a reset link will arrive shortly.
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
                Confirm <strong>{address}</strong> to continue. The link expires
                in one hour.
              </p>
            ) : confirm ? (
              <p>Confirm your email address to open your dashboard.</p>
            ) : verify ? (
              <p>Enter your email for a new verification link.</p>
            ) : forgot ? (
              <p>
                Password accounts receive a reset link valid for 15 minutes. If
                you signed up with Google, use Google to sign in.
              </p>
            ) : null}
            {(login || signup) && !waiting && (
              <GoogleButton disabled={busy || session.isPending} />
            )}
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
                    {!verify && !forgot && <Password login={login} />}
                    {reset && <Password confirm />}
                  </>
                )}
                {error && <p role="alert">{error}</p>}
                <button
                  className="btn primary"
                  aria-busy={busy}
                  disabled={seconds > 0}
                >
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
        {(login || signup) && !waiting && (
          <div className="account-policies">
            <Link to="/terms">Terms of use</Link>
            <Link to="/privacy">Privacy policy</Link>
          </div>
        )}
      </main>
    </>
  );
}
