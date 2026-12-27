import { Link, Navigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { signIn, signUp, useSession } from "../lib/auth";
import { Header } from "./LandingPage";

export function Account({ mode }: { mode: "signup" | "login" }) {
  const login = mode === "login";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const session = useSession();
  if (session.data && !busy) return <Navigate to="/dashboard" replace />;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    const name = String(data.get("name")).trim();
    if (!login && !name) return setError("Enter your name.");
    setBusy(true);
    setError("");
    try {
      const result = login
        ? await signIn.email({ email, password })
        : await signUp.email({ name, email, password });
      if (!result.error) {
        window.location.replace("/dashboard");
        return;
      }
      setError(
        result.error.status === 429
          ? "Too many attempts. Try again shortly."
          : result.error.status >= 500 || !result.error.status
            ? "Cannot reach the API. Try again."
            : login
              ? "Check your email and password."
              : "Could not create your account. Check your details or try signing in.",
      );
    } catch {
      setError("Cannot reach the API. Try again.");
    }
    setBusy(false);
  }
  return (
    <>
      <Header />
      <main className="account">
        <h2>{login ? "Welcome back" : "Create an account"}</h2>
        <form onSubmit={submit}>
          <fieldset disabled={busy || session.isPending}>
            {!login && (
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
            <label>
              Email
              <input
                required
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                required
                name="password"
                type="password"
                autoComplete={login ? "current-password" : "new-password"}
                minLength={login ? 1 : 12}
                maxLength={128}
                placeholder={login ? "Your password" : "At least 12 characters"}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="btn primary">
              {busy
                ? login
                  ? "Signing in…"
                  : "Creating account…"
                : login
                  ? "Sign in"
                  : "Create account"}
            </button>
          </fieldset>
        </form>
        <p>
          {login ? "New here? " : "Have an account? "}
          <Link to={login ? "/signup" : "/login"}>
            {login ? "Create an account" : "Sign in"}
          </Link>
        </p>
      </main>
    </>
  );
}
