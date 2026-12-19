import { Link } from "@tanstack/react-router";
import { ArrowRight, Menu, Moon, Sun, X } from "lucide-react";
import { useState } from "react";
import { useSession } from "../../lib/auth";
import { useTheme } from "../../lib/theme";
import { Button, Logo } from "./primitives";
import { FormsyMascot } from "./stickers";

export function PublicHeader() {
  const { data: session } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="w-full bg-background">
      <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-between px-5 sm:px-10">
        <Link to="/" className="flex items-center">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          <Link
            to="/pricing"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Pricing
          </Link>
          <Link
            to="/docs"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Docs
          </Link>
          <Link
            to="/demo"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Demo
          </Link>
          {session?.user ? (
            <Link to="/dashboard">
              <Button variant="bevel" size="sm">
                Dashboard
              </Button>
            </Link>
          ) : (
            <Link to="/login">
              <Button variant="bevel" size="sm" className="px-4">
                Sign in
              </Button>
            </Link>
          )}
        </nav>

        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card md:hidden"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-y border-border bg-card px-5 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            <Link
              to="/pricing"
              onClick={() => setMobileOpen(false)}
              className="rounded-[14px] px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-muted"
            >
              Pricing
            </Link>
            <Link
              to="/docs"
              onClick={() => setMobileOpen(false)}
              className="rounded-[14px] px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-muted"
            >
              Docs
            </Link>
            <Link
              to="/demo"
              onClick={() => setMobileOpen(false)}
              className="rounded-[14px] px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-muted"
            >
              Live Demo
            </Link>
            <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
              {session?.user ? (
                <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full">Open Dashboard</Button>
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="bevel" className="w-full">
                      Sign in
                    </Button>
                  </Link>
                  <Link to="/signup" onClick={() => setMobileOpen(false)}>
                    <Button className="w-full">Start collecting</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

export function PublicFooter() {
  const { resolved, setMode } = useTheme();

  return (
    <footer className="mx-auto mt-16 max-w-[1280px] px-4 pb-6 sm:px-8">
      <div className="relative pt-12">
        <div className="pointer-events-none absolute right-8 top-0 z-10 sm:right-16">
          <FormsyMascot peeking className="h-16 sm:h-20" />
        </div>

        <div className="relative overflow-hidden rounded-[28px] bg-primary text-primary-foreground">
          <div className="px-7 pb-6 pt-12 sm:px-12 sm:pt-16">
            <div className="max-w-lg">
              <h2 className="text-3xl font-semibold leading-[1.08] tracking-[-0.04em] sm:text-5xl">
                Your next inbox
                <br />
                starts here.
              </h2>
              <p className="mt-4 text-sm opacity-90 sm:text-base">
                Schema-first form endpoints. A calmer backend.
              </p>
              <Link to="/signup" className="mt-6 inline-block">
                <span className="inline-flex h-11 items-center gap-2 rounded-[26px] bg-primary-foreground px-5 text-sm font-semibold text-primary shadow-sm transition-transform hover:-translate-y-0.5">
                  Start collecting
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            </div>

            <div className="mt-12 grid max-w-md grid-cols-2 gap-8 text-sm">
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider opacity-70">
                  Explore
                </p>
                <ul className="space-y-2 opacity-90">
                  <li>
                    <Link to="/pricing" className="underline-offset-4 hover:underline">
                      Pricing
                    </Link>
                  </li>
                  <li>
                    <Link to="/demo" className="underline-offset-4 hover:underline">
                      Live demo
                    </Link>
                  </li>
                  <li>
                    <Link to="/login" className="underline-offset-4 hover:underline">
                      Dashboard
                    </Link>
                  </li>
                </ul>
              </div>
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider opacity-70">
                  Resources
                </p>
                <ul className="space-y-2 opacity-90">
                  <li>
                    <Link to="/docs" className="underline-offset-4 hover:underline">
                      Documentation
                    </Link>
                  </li>
                  <li>
                    <Link to="/signup" className="underline-offset-4 hover:underline">
                      Create account
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-10 select-none overflow-hidden leading-[0.82]">
              <span className="block text-[clamp(64px,18vw,220px)] font-bold tracking-[-0.06em]">
                Formsy
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-primary-foreground/20 px-7 py-4 text-xs opacity-90 sm:px-12">
            <div className="flex flex-wrap items-center gap-4">
              <span>© 2026 Formsy</span>
              <Link to="/docs" className="hover:underline">
                Security
              </Link>
              <Link to="/pricing" className="hover:underline">
                Billing
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setMode(resolved === "dark" ? "light" : "dark")}
              title="Toggle color theme"
              aria-label="Toggle color theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-primary-foreground/30 transition-colors hover:bg-primary-foreground/15"
            >
              {resolved === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
