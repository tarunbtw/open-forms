import { Link, useNavigate } from "@tanstack/react-router";
import { Github, Loader2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button, Input, Label, Logo } from "../components/ui/primitives";
import { authClient, signIn, signUp } from "../lib/auth";

function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#fafafa] px-4 py-12">
      <Link to="/" className="mb-8">
        <Logo />
      </Link>
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950">{title}</h1>
        <p className="mt-1 text-xs text-zinc-500">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
      <div className="mt-5 text-xs text-zinc-500">{footer}</div>
    </div>
  );
}

function OAuthButtons() {
  const [loading, setLoading] = useState<"github" | "google" | null>(null);

  const handleOAuth = async (provider: "github" | "google") => {
    setLoading(provider);
    try {
      await signIn.social({
        provider,
        callbackURL: `${window.location.origin}/dashboard`,
      });
    } catch {
      toast.error(`Failed to start ${provider} sign in`);
      setLoading(null);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Button
        type="button"
        variant="secondary"
        onClick={() => void handleOAuth("github")}
        disabled={loading !== null}
      >
        {loading === "github" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Github className="h-3.5 w-3.5" />
        )}
        GitHub
      </Button>
      <Button
        type="button"
        variant="secondary"
        onClick={() => void handleOAuth("google")}
        disabled={loading !== null}
      >
        {loading === "google" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <span className="text-xs font-semibold">G</span>
        )}
        Google
      </Button>
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await signIn.email({ email, password });
      if (res.error) {
        setError(res.error.message ?? "Invalid email or password");
        return;
      }
      await navigate({ to: "/dashboard" });
    } catch {
      setError("Could not connect to authentication server");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to manage forms, schemas, and submissions."
      footer={
        <>
          No account yet?{" "}
          <Link to="/signup" className="font-medium text-zinc-950 underline underline-offset-4">
            Create one
          </Link>
        </>
      }
    >
      <OAuthButtons />
      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-zinc-200" />
        <span className="text-[11px] uppercase tracking-wider text-zinc-400">or</span>
        <span className="h-px flex-1 bg-zinc-200" />
      </div>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        <div>
          <Label htmlFor="login-email">Email</Label>
          <Input
            id="login-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="login-password" className="text-xs font-medium text-zinc-700">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-[11px] text-zinc-500 hover:text-zinc-950"
            >
              Forgot?
            </Link>
          </div>
          <Input
            id="login-password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Sign in
        </Button>
      </form>
    </AuthShell>
  );
}

export function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await signUp.email({
        name,
        email,
        password,
        callbackURL: `${window.location.origin}/dashboard`,
      });
      if (res.error) {
        setError(res.error.message ?? "Could not create account");
        return;
      }
      setSent(true);
    } catch {
      setError("Could not connect to authentication server");
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <AuthShell
        title="Check your email"
        subtitle={`We sent a verification link to ${email}.`}
        footer={
          <Link to="/login" className="font-medium text-zinc-950 underline underline-offset-4">
            Back to sign in
          </Link>
        }
      >
        <p className="text-sm leading-relaxed text-zinc-600">
          Open the link in your inbox to verify your email address and unlock your Formsy
          dashboard.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Free tier includes 250 clean submissions and 3 forms."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-zinc-950 underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <OAuthButtons />
      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-zinc-200" />
        <span className="text-[11px] uppercase tracking-wider text-zinc-400">or</span>
        <span className="h-px flex-1 bg-zinc-200" />
      </div>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        <div>
          <Label htmlFor="signup-name">Name</Label>
          <Input
            id="signup-name"
            name="name"
            type="text"
            required
            autoComplete="name"
            placeholder="Alex Mercer"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="signup-email">Email</Label>
          <Input
            id="signup-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="signup-password">Password</Label>
          <Input
            id="signup-password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setSent(true);
    } catch {
      toast.error("Failed to send reset link");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Reset password"
      subtitle="Enter your email to receive a password reset link."
      footer={
        <Link to="/login" className="font-medium text-zinc-950 underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <p className="text-sm text-zinc-600">
          If an account exists for {email}, a reset link is on its way.
        </p>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <Label htmlFor="forgot-email">Email</Label>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    if (!token) {
      setError("Reset token is missing from the URL.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await authClient.resetPassword({ newPassword: password, token });
      if (res.error) {
        setError(res.error.message ?? "Could not reset password");
        return;
      }
      toast.success("Password updated");
      await navigate({ to: "/login" });
    } catch {
      setError("Could not reset password");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Set new password"
      subtitle="Choose a strong password of at least 8 characters."
      footer={
        <Link to="/login" className="font-medium text-zinc-950 underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        <div>
          <Label htmlFor="reset-password">New Password</Label>
          <Input
            id="reset-password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Update password
        </Button>
      </form>
    </AuthShell>
  );
}
