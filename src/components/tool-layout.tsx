"use client";

import { motion } from "framer-motion";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* ── Page shell for tool pages ─────────────────── */
export function ToolPage({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-grid mask-fade-b opacity-40" aria-hidden="true" />
      <div className={cn("content-container max-w-5xl pb-24 pt-10 md:pt-14", className)}>{children}</div>
    </div>
  );
}

export function ToolHeader({
  icon: Icon,
  eyebrow,
  title,
  description,
  actions,
}: {
  icon: React.ElementType;
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between"
    >
      <div className="flex items-start gap-4">
        <div className="icon-tile mt-0.5 h-11 w-11">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          {eyebrow && <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{eyebrow}</p>}
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-foreground md:text-[28px]">{title}</h1>
          {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </motion.header>
  );
}

/* ── States ─────────────────────────────────────── */
export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
  className,
}: {
  icon: React.ElementType;
  title: string;
  description: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      key="empty"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.3 }}
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed bg-card/50 px-6 py-16 text-center md:py-20",
        className
      )}
    >
      <div className="icon-tile h-12 w-12 text-muted-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-5 text-base font-semibold text-foreground">{title}</h3>
      <div className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</div>
      {children && <div className="mt-8 w-full">{children}</div>}
    </motion.div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onDismiss,
}: {
  title?: string;
  message: string;
  onDismiss: () => void;
}) {
  return (
    <motion.div
      key="error"
      role="alert"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.25 }}
      className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/[0.06] px-4 py-4"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="mt-1 break-words text-sm leading-relaxed text-muted-foreground">{message}</p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        onClick={onDismiss}
        className="-mr-1 -mt-1 h-7 w-7 text-muted-foreground"
        aria-label="Dismiss error"
      >
        <X className="h-4 w-4" />
      </Button>
    </motion.div>
  );
}

export function LoadingState({ title, description, steps }: { title: string; description?: string; steps?: string[] }) {
  return (
    <motion.div
      key="loading"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="surface overflow-hidden"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="relative h-0.5 overflow-hidden bg-muted">
        <div className="progress-bar-indeterminate absolute inset-y-0 w-1/3 bg-primary" />
      </div>
      <div className="px-6 py-10 text-center">
        <p className="text-sm font-medium text-foreground">{title}</p>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        {steps && (
          <ul className="mx-auto mt-6 flex max-w-md flex-wrap justify-center gap-2">
            {steps.map((s) => (
              <li key={s} className="pill">
                {s}
              </li>
            ))}
          </ul>
        )}
      </div>
    </motion.div>
  );
}
