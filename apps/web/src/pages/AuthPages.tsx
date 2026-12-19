import { Link, useNavigate } from "@tanstack/react-router";
import { Github, Loader2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import {
  Button,
  Input,
  Label,
  Logo,
  ThemeSegmentedToggle,
} from "../components/ui/primitives";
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
    <div className="min-h-screen bg-sidebar p-2 sm:p-4">
      <div className="relative flex min-h-[calc(100vh-2rem)] flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card">
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-6 pt-8 pb-4 sm:pt-10">
          <div className="flex items-center justify-between">
            <Link to="/">
              <Logo />
            </Link>
            <Link
              to="/docs"
              className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              Docs
            </Link>
          </div>

          <div className="mt-8">
            <h1 className="text-[clamp(32px,4.2vw,42px)] font-normal leading-[1.1] tracking-[-0.03em] text-foreground">
              {title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
          </div>

          <div className="mt-6">{children}</div>
          <div className="mt-4 text-xs text-muted-foreground">{footer}</div>
        </div>

        <div className="relative mt-4 flex flex-col items-center justify-end overflow-hidden pb-4 pt-12">
          <div className="pointer-events-none absolute bottom-[-165px] h-[240px] w-[540px] max-w-[130%] rounded-[100%] border border-border bg-muted/40" />
          <span className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground shadow-sm">
            250 free / mo
          </span>
          <div className="relative z-10">
            <ThemeSegmentedToggle />
          </div>
        </div>
      </div>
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
    <div className="space-y-2.5">
      <Button
        type="button"
        className="w-full"
        size="lg"
        onClick={() => void handleOAuth("google")}
        disabled={loading !== null}
      >
        {loading === "google" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <span className="text-sm font-bold">G</span>
        )}
        Continue with Google
      </Button>
      <Button
        type="button"
        variant="bevel"
        className="w-full"
        size="lg"
        onClick={() => void handleOAuth("github")}
        disabled={loading !== null}
      >
        {loading === "github" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Github className="h-4 w-4" />
        )}
        Continue with GitHub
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
      title="A clearer inbox starts here."
      subtitle="Sign in to manage schemas, keys, webhooks, and submissions."
      footer={
        <>
          No account yet?{" "}
          <Link to="/signup" className="font-semibold text-foreground underline underline-offset-4">
            Create one
          </Link>
        </>
      }
    >
      <OAuthButtons />
      <p className="mt-4 font-mono text-[11px] text-muted-foreground">
        Or continue with email and password.
      </p>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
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
            <label htmlFor="login-password" className="text-xs font-semibold text-foreground/85">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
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
        <Button type="submit" variant="secondary" className="w-full" size="md" disabled={submitting}>
          {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Sign in with email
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
        title="Check your email."
        subtitle={`We sent a verification link to ${email}.`}
        footer={
          <Link to="/login" className="font-semibold text-foreground underline underline-offset-4">
            Back to sign in
          </Link>
        }
      >
        <p className="text-sm leading-relaxed text-muted-foreground">
          Open the link in your inbox to verify your email address and unlock your Formsy
          workspace.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your workspace."
      subtitle="Free tier includes 250 clean submissions and 3 active forms."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <OAuthButtons />
      <p className="mt-4 font-mono text-[11px] text-muted-foreground">
        Or register with your email address.
      </p>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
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
        <Button type="submit" variant="secondary" className="w-full" size="md" disabled={submitting}>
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
      title="Reset password."
      subtitle="Enter your email to receive a password reset link."
      footer={
        <Link to="/login" className="font-semibold text-foreground underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <p className="text-sm text-muted-foreground">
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
          <Button type="submit" className="w-full" size="lg" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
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
      title="Set new password."
      subtitle="Choose a strong password of at least 8 characters."
      footer={
        <Link to="/login" className="font-semibold text-foreground underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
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
        <Button type="submit" className="w-full" size="lg" disabled={submitting}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Update password
        </Button>
      </form>
    </AuthShell>
  );
}
