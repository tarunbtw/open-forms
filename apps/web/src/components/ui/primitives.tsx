import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
} from "react";
import { Check, Copy, Laptop, Moon, Search, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "../../lib/config";
import { useTheme, type ThemeMode } from "../../lib/theme";
import { FormsyMascot } from "./stickers";

export function Logo({
  className,
  suffix,
}: {
  className?: string;
  suffix?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <FormsyMascot className="h-6 w-6" />
      <span className="text-[18px] font-bold tracking-[-0.03em] text-foreground">
        Formsy
      </span>
      {suffix && (
        <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
          {suffix}
        </span>
      )}
    </span>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "bevel" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[26px] font-semibold transition-all disabled:pointer-events-none disabled:opacity-50",
        variant === "primary" && "btn-terracotta",
        variant === "bevel" && "btn-bevel",
        variant === "secondary" && "btn-soft",
        variant === "ghost" && "text-muted-foreground hover:bg-muted hover:text-foreground",
        variant === "danger" &&
          "bg-destructive text-white hover:brightness-95 border border-destructive",
        size === "sm" && "h-8 px-3.5 text-xs",
        size === "md" && "h-10 px-4 text-[13.5px]",
        size === "lg" && "h-12 px-6 text-[15px]",
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "info" | "primary";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[26px] border px-2.5 py-0.5 text-[11px] font-semibold",
        tone === "neutral" && "border-border bg-muted text-muted-foreground",
        tone === "primary" &&
          "border-primary/25 bg-[var(--landing-tint)] text-[var(--landing-ink)]",
        tone === "success" &&
          "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        tone === "warning" &&
          "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300",
        tone === "danger" &&
          "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-400",
        tone === "info" &&
          "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-400",
        className
      )}
    >
      {children}
    </span>
  );
}

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-[14px] border border-input bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20",
        className
      )}
      {...props}
    />
  );
}

export function Label({
  children,
  className,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("mb-1.5 block text-xs font-semibold text-foreground/85", className)}
      {...props}
    >
      {children}
    </label>
  );
}

export function CopyButton({
  value,
  label = "Copy",
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[26px] border border-border bg-card px-2.5 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        className
      )}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
}

export function CodeBlock({
  code,
  filename,
  className,
}: {
  code: string;
  filename?: string;
  className?: string;
}) {
  return (
    <div className={cn("tray-shell max-w-full min-w-0", className)}>
      {filename && (
        <div className="flex items-center justify-between px-3 py-1.5">
          <span className="truncate font-mono text-xs font-medium text-muted-foreground">
            {filename}
          </span>
          <CopyButton value={code} />
        </div>
      )}
      <div className="tray-inner overflow-hidden">
        <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed text-foreground">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}

export function ThemeSegmentedToggle({ className }: { className?: string }) {
  const { mode, setMode } = useTheme();
  const options: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: "system", label: "System theme", icon: Laptop },
    { id: "light", label: "Light theme", icon: Sun },
    { id: "dark", label: "Dark theme", icon: Moon },
  ];

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border border-border bg-card p-0.5",
        className
      )}
      role="group"
      aria-label="Appearance"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            title={opt.label}
            aria-label={opt.label}
            onClick={() => setMode(opt.id)}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors",
              active
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        );
      })}
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]">
      <div className={cn("tray-shell w-full shadow-2xl", maxWidth)}>
        <div className="tray-inner overflow-hidden">
          <div className="flex items-start justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="text-base font-bold tracking-tight text-foreground">{title}</h2>
              {description && (
                <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="p-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

export interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  onSelect: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
  items,
  placeholder = "Search pages, forms, and actions...",
}: {
  open: boolean;
  onClose: () => void;
  items: readonly CommandItem[];
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = items.filter((item) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      item.label.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      (item.hint?.toLowerCase().includes(q) ?? false)
    );
  });

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, filtered, onClose, open]);

  if (!open) return null;

  const grouped = new Map<string, CommandItem[]>();
  for (const item of filtered) {
    const list = grouped.get(item.group) ?? [];
    list.push(item);
    grouped.set(item.group, list);
  }

  let runningIndex = -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="tray-shell w-full max-w-xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3.5 py-2.5">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={placeholder}
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="tray-inner max-h-[52vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-muted-foreground">
              No matching commands found.
            </p>
          ) : (
            Array.from(grouped.entries()).map(([group, groupItems]) => (
              <div key={group} className="mb-2 last:mb-0">
                <p className="px-3 py-1.5 text-[11px] font-semibold text-muted-foreground">
                  {group}
                </p>
                {groupItems.map((item) => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        item.onSelect();
                        onClose();
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-[14px] px-3 py-2 text-left text-sm transition-colors",
                        isActive
                          ? "bg-muted font-semibold text-foreground"
                          : "text-foreground/80 hover:bg-muted/60"
                      )}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <span className="text-muted-foreground">{item.icon}</span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.hint && (
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                          {item.hint}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between px-3.5 py-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-3 font-mono">
            <span>↑ ↓ Navigate</span>
            <span>↵ Select</span>
          </div>
          <span className="font-mono">Esc Close</span>
        </div>
      </div>
    </div>
  );
}
