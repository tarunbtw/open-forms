import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { useSession } from "../../lib/auth";
import { Button, Logo } from "./primitives";

export function PublicHeader() {
  const { data: session } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-center">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-6 md:flex">
            <Link
              to="/"
              className="text-sm text-zinc-600 transition-colors hover:text-zinc-950"
            >
              Product
            </Link>
            <Link
              to="/pricing"
              className="text-sm text-zinc-600 transition-colors hover:text-zinc-950"
            >
              Pricing
            </Link>
            <Link
              to="/docs"
              className="text-sm text-zinc-600 transition-colors hover:text-zinc-950"
            >
              Docs
            </Link>
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          {session?.user ? (
            <Link to="/dashboard">
              <Button size="sm">Open Dashboard</Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Log in
                </Button>
              </Link>
              <Link to="/signup">
                <Button size="sm">Get Started</Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 md:hidden"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-zinc-200 bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-2">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-2 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              Product
            </Link>
            <Link
              to="/pricing"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-2 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              Pricing
            </Link>
            <Link
              to="/docs"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-2 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              Docs
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t border-zinc-100 pt-3">
              {session?.user ? (
                <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full">Open Dashboard</Button>
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="secondary" className="w-full">
                      Log in
                    </Button>
                  </Link>
                  <Link to="/signup" onClick={() => setMobileOpen(false)}>
                    <Button className="w-full">Get Started</Button>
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
  return (
    <footer className="border-t border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-1.5">
          <Logo />
          <p className="text-xs text-zinc-500">
            Schema-first form backend running on Cloudflare Workers, Neon Postgres, and R2.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-xs text-zinc-600">
          <Link to="/pricing" className="hover:text-zinc-950">
            Pricing
          </Link>
          <Link to="/docs" className="hover:text-zinc-950">
            Documentation
          </Link>
          <Link to="/login" className="hover:text-zinc-950">
            Dashboard
          </Link>
          <span className="text-zinc-400">Formsy SaaS Engine</span>
        </div>
      </div>
    </footer>
  );
}
