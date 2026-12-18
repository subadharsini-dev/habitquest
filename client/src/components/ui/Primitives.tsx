import React from "react";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "success" | "danger" | "outline";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      "bg-[var(--hq-primary)] hover:bg-[var(--hq-primary-hover)] text-white shadow-sm",
    secondary:
      "bg-[var(--hq-secondary)] text-[var(--hq-primary)] hover:opacity-90",
    ghost:
      "bg-transparent hover:bg-[var(--hq-secondary)] text-[var(--hq-text)]",
    success:
      "bg-[var(--hq-success)] hover:opacity-90 text-white shadow-sm",
    danger:
      "bg-[var(--hq-danger)] hover:opacity-90 text-white shadow-sm",
    outline:
      "border border-[var(--hq-border)] bg-[var(--hq-card)] hover:bg-[var(--hq-secondary)]/50 text-[var(--hq-text)]",
  };
  const sizes = {
    sm: "h-8 px-3 text-xs rounded-lg gap-1.5",
    md: "h-10 px-4 text-sm rounded-xl gap-2",
    lg: "h-11 px-5 text-sm rounded-xl gap-2",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-semibold transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("hq-card p-5", className)} {...props}>
      {children}
    </div>
  );
}

export function Badge({
  variant = "default",
  className,
  children,
}: {
  variant?: "default" | "success" | "warning" | "danger" | "muted";
  className?: string;
  children: React.ReactNode;
}) {
  const styles = {
    default: "bg-[var(--hq-secondary)] text-[var(--hq-primary)]",
    success: "bg-[#65B98A]/15 text-[#3B9463] dark:text-[#7CD3A2]",
    warning: "bg-[#F2A65A]/18 text-[#C47425] dark:text-[#F6BA7E]",
    danger: "bg-[#E06C75]/15 text-[#C64954] dark:text-[#F08E96]",
    muted: "bg-black/5 dark:bg-white/10 text-[var(--hq-muted)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        styles[variant],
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
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full h-10 rounded-xl border border-[var(--hq-border)] bg-[var(--hq-card)] px-3.5 text-sm text-[var(--hq-text)] placeholder:text-[var(--hq-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--hq-primary)]/40 focus:border-[var(--hq-primary)] transition",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-xl border border-[var(--hq-border)] bg-[var(--hq-card)] p-3 text-sm text-[var(--hq-text)] placeholder:text-[var(--hq-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--hq-primary)]/40 focus:border-[var(--hq-primary)] transition",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full h-10 rounded-xl border border-[var(--hq-border)] bg-[var(--hq-card)] px-3 text-sm text-[var(--hq-text)] focus:outline-none focus:ring-2 focus:ring-[var(--hq-primary)]/40 focus:border-[var(--hq-primary)] transition",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function ProgressBar({
  value,
  max = 100,
  color = "var(--hq-primary)",
  className,
}: {
  value: number;
  max?: number;
  color?: string;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;
  return (
    <div
      className={cn(
        "h-2.5 w-full overflow-hidden rounded-full bg-[var(--hq-secondary)]",
        className
      )}
    >
      <div
        className="h-full rounded-full transition-all duration-500 ease-out"
        style={{ width: `${pct}%`, backgroundColor: color }}
      />
    </div>
  );
}

export function Avatar({
  name,
  src,
  size = "md",
  className,
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = {
    sm: "w-8 h-8 text-xs",
    md: "w-10 h-10 text-sm",
    lg: "w-14 h-14 text-lg",
  };
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn(
          "rounded-full object-cover border border-[var(--hq-border)] shrink-0",
          sizes[size],
          className
        )}
      />
    );
  }
  return (
    <div
      className={cn(
        "rounded-full bg-[var(--hq-secondary)] text-[var(--hq-primary)] font-bold flex items-center justify-center shrink-0 border border-[var(--hq-primary)]/20",
        sizes[size],
        className
      )}
    >
      {initials || "HQ"}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          "hq-card w-full p-6 relative max-h-[90vh] overflow-y-auto hq-scrollbar",
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-lg font-bold text-[var(--hq-text)]">{title}</h3>
            {subtitle && (
              <p className="text-xs text-[var(--hq-muted)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[var(--hq-muted)] hover:bg-[var(--hq-secondary)] hover:text-[var(--hq-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200",
        checked ? "bg-[var(--hq-primary)]" : "bg-[var(--hq-muted)]/30"
      )}
    >
      <span
        className={cn(
          "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200",
          checked ? "translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  );
}
