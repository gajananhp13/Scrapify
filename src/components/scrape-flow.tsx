"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ShieldCheck, Braces, Globe } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Small "what Scrapify does" animation: a web page gets scanned, data flows
 * across, and comes out as JSON (scrape) or a score (audit).
 */

const JSON_LINES: [string, string][] = [
  ['"title"', '"Ember Roasters — Shop"'],
  ['"price"', "18.50"],
  ['"links"', "42"],
  ['"images"', "12"],
];

const AUDIT_LINES: { label: string; status: "pass" | "warn" | "fail" }[] = [
  { label: "robots.txt & AI bots", status: "pass" },
  { label: "Embedded app data", status: "warn" },
  { label: "Bot protection", status: "fail" },
  { label: "Security headers", status: "warn" },
];

const STATUS_STYLE = {
  pass: "bg-success/15 text-success",
  warn: "bg-warning/15 text-warning",
  fail: "bg-destructive/15 text-destructive",
} as const;

function PageCard({ rm }: { rm: boolean }) {
  return (
    <div className="relative h-full overflow-hidden rounded-xl border bg-card shadow-[0_8px_30px_-16px_hsl(var(--shadow-color)/0.35)]">
      <div className="flex items-center gap-1.5 border-b px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-muted-foreground/25" />
        <span className="h-2 w-2 rounded-full bg-muted-foreground/25" />
        <span className="h-2 w-2 rounded-full bg-muted-foreground/25" />
        <span className="ml-2 flex min-w-0 items-center gap-1 truncate rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
          <Globe className="h-2.5 w-2.5 shrink-0" />
          ember-roasters.example
        </span>
      </div>
      <div className="space-y-2 p-3">
        <div className="h-2.5 w-2/3 rounded bg-foreground/15" />
        <div className="flex gap-2">
          <div className="h-12 w-14 shrink-0 rounded-md bg-primary/15" />
          <div className="flex-1 space-y-1.5 pt-0.5">
            <div className="h-1.5 w-full rounded bg-muted-foreground/20" />
            <div className="h-1.5 w-5/6 rounded bg-muted-foreground/20" />
            <div className="h-1.5 w-1/2 rounded bg-muted-foreground/20" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-3 rounded bg-muted-foreground/10" />
          ))}
        </div>
      </div>
      {!rm && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 h-10 bg-gradient-to-b from-transparent via-primary/20 to-transparent"
          initial={{ top: "-20%" }}
          animate={{ top: ["-20%", "100%"] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut", repeatDelay: 0.4 }}
        >
          <div className="absolute inset-x-0 top-1/2 h-px bg-primary/70" />
        </motion.div>
      )}
    </div>
  );
}

function Connector({ rm }: { rm: boolean }) {
  return (
    <div className="relative mx-3 hidden h-px w-14 bg-gradient-to-r from-border via-primary/40 to-border sm:block lg:w-20" aria-hidden="true">
      {!rm &&
        [0, 0.6, 1.2].map((d) => (
          <motion.span
            key={d}
            className="absolute -top-[3px] h-[7px] w-[7px] rounded-full bg-primary"
            initial={{ left: "0%", opacity: 0 }}
            animate={{ left: ["0%", "100%"], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.8, delay: d, repeat: Infinity, ease: "linear" }}
          />
        ))}
    </div>
  );
}

function useTicker(length: number, rm: boolean, ms = 450) {
  const [n, setN] = useState(rm ? length : 0);
  useEffect(() => {
    if (rm) return;
    setN(0);
    const id = setInterval(() => setN((v) => (v >= length + 4 ? 0 : v + 1)), ms);
    return () => clearInterval(id);
  }, [length, rm, ms]);
  return Math.min(n, length);
}

function JsonCard({ rm }: { rm: boolean }) {
  const shown = useTicker(JSON_LINES.length, rm);
  return (
    <div className="h-full overflow-hidden rounded-xl border bg-[hsl(var(--code-bg))] font-mono text-[11px] leading-[1.7] shadow-[0_8px_30px_-16px_hsl(var(--shadow-color)/0.35)]">
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2 text-[10px] text-white/50">
        <Braces className="h-3 w-3" />
        result.json
      </div>
      <div className="px-3 py-2 text-white/80">
        <div className="text-white/40">{"{"}</div>
        {JSON_LINES.map(([k, v], i) => (
          <motion.div
            key={k}
            initial={false}
            animate={{ opacity: i < shown ? 1 : 0, x: i < shown ? 0 : -6 }}
            transition={{ duration: 0.25 }}
            className="truncate pl-3"
          >
            <span className="text-sky-300">{k}</span>
            <span className="text-white/40">: </span>
            <span className={v.startsWith('"') ? "text-emerald-300" : "text-violet-300"}>{v}</span>
            {i < JSON_LINES.length - 1 && <span className="text-white/40">,</span>}
          </motion.div>
        ))}
        <div className="text-white/40">{"}"}</div>
      </div>
    </div>
  );
}

function AuditCard({ rm }: { rm: boolean }) {
  const shown = useTicker(AUDIT_LINES.length, rm, 550);
  return (
    <div className="h-full overflow-hidden rounded-xl border bg-card shadow-[0_8px_30px_-16px_hsl(var(--shadow-color)/0.35)]">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
          <ShieldCheck className="h-3 w-3" />
          Scrape-resistance
        </span>
        <span className="font-mono text-xs font-semibold text-foreground">
          {shown >= AUDIT_LINES.length ? "62" : "··"}
          <span className="text-muted-foreground">/100</span>
        </span>
      </div>
      <ul className="space-y-1.5 px-3 py-2.5">
        {AUDIT_LINES.map((l, i) => (
          <motion.li
            key={l.label}
            initial={false}
            animate={{ opacity: i < shown ? 1 : 0.25 }}
            className="flex items-center justify-between gap-2 text-[11px]"
          >
            <span className="truncate text-foreground/80">{l.label}</span>
            <span className={cn("rounded px-1.5 py-px text-[9px] font-semibold uppercase", i < shown ? STATUS_STYLE[l.status] : "bg-muted text-muted-foreground")}>
              {i < shown ? l.status : "···"}
            </span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

function Step({ n, title, sub, children, className }: { n: number; title: string; sub: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex w-full max-w-[250px] flex-col", className)}>
      <div className="h-[150px]">{children}</div>
      <div className="mt-3 flex items-start gap-2 px-0.5 text-left">
        <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full border bg-card font-mono text-[9px] font-semibold text-muted-foreground">{n}</span>
        <span>
          <span className="block text-xs font-medium text-foreground">{title}</span>
          <span className="block text-[11px] text-muted-foreground">{sub}</span>
        </span>
      </div>
    </div>
  );
}

export function ScrapeFlow({ mode, className }: { mode: "scrape" | "audit"; className?: string }) {
  const rm = !!useReducedMotion();
  return (
    <div className={cn("mx-auto flex w-full max-w-2xl items-start justify-center gap-3 sm:gap-0", className)}>
      <Step n={1} title="Paste any URL" sub={mode === "scrape" ? "Scrapify reads the page" : "We visit it like a scraper"}>
        <PageCard rm={rm} />
      </Step>
      <div className="flex h-[150px] items-center">
        <Connector rm={rm} />
      </div>
      <Step
        n={2}
        className="hidden sm:flex"
        title={mode === "scrape" ? "Get structured data" : "Get a score & fixes"}
        sub={mode === "scrape" ? "JSON · CSV · XLSX · Markdown" : "Exposure, bot rules, API, headers"}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={mode}
            className="h-full"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
          >
            {mode === "scrape" ? <JsonCard rm={rm} /> : <AuditCard rm={rm} />}
          </motion.div>
        </AnimatePresence>
      </Step>
    </div>
  );
}
