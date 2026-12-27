import { Link } from "@tanstack/react-router";
import { Header } from "./LandingPage";
const titles = {
  login: "Welcome back",
  signup: "Create an account",
  forgot: "Forgot password?",
  reset: "Set a new password",
};
export function Account({ mode }: { mode: keyof typeof titles }) {
  const login = mode === "login";
  return (
    <>
      <Header />
      <main className="account">
        <h2>{titles[mode]}</h2>
        <p>
          Account access is coming soon. You can{" "}
          <Link to="/dashboard">try the demo</Link> without signing in.
        </p>
        <fieldset disabled>
          {mode === "signup" && (
            <label>
              Name
              <input placeholder="Your name" />
            </label>
          )}
          {mode !== "reset" && (
            <label>
              Email
              <input type="email" placeholder="you@example.com" />
            </label>
          )}
          {mode !== "forgot" && (
            <label>
              Password
              <input type="password" placeholder="At least 8 characters" />
            </label>
          )}
          <button className="btn primary">
            {login
              ? "Sign in"
              : mode === "forgot"
                ? "Send reset link"
                : mode === "reset"
                  ? "Update password"
                  : "Create account"}
          </button>
        </fieldset>
        {login && <Link to="/forgot-password">Forgot password?</Link>}
        <p>
          {login ? "New here? " : ""}
          <Link to={login ? "/signup" : "/login"}>
            {login ? "Create an account" : "Back to sign in"}
          </Link>
        </p>
      </main>
    </>
  );
}
