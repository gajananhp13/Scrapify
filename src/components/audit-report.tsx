"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2, AlertTriangle, XCircle, Info, ChevronDown, Wrench, Download, ExternalLink,
  Link2, Image as ImageIcon, Mail, Tag, Database, Plug, Map as MapIcon, Braces, Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CATEGORY_LABELS, type AuditCategory, type AuditCheck, type AuditReport, type AuditStatus } from "@/lib/audit-types";

/* ── status visuals: always icon + label, never colour alone ── */
const STATUS: Record<AuditStatus, { label: string; icon: React.ElementType; color: string; bg: string }> = {
  fail: { label: "Fail", icon: XCircle, color: "hsl(var(--destructive))", bg: "hsl(var(--destructive) / 0.10)" },
  warn: { label: "Warn", icon: AlertTriangle, color: "hsl(var(--warning))", bg: "hsl(var(--warning) / 0.12)" },
  pass: { label: "Pass", icon: CheckCircle2, color: "hsl(var(--success))", bg: "hsl(var(--success) / 0.10)" },
  info: { label: "Info", icon: Info, color: "hsl(var(--muted-foreground))", bg: "hsl(var(--muted))" },
};

/** Severity colour for a 0–100 score: the meter fill carries the state. */
function scoreTone(score: number) {
  if (score >= 75) return "--success";
  if (score >= 50) return "--warning";
  return "--destructive";
}

function StatusBadge({ status }: { status: AuditStatus }) {
  const s = STATUS[status];
  const Icon = s.icon;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
      style={{ color: s.color, background: s.bg }}
    >
      <Icon className="h-3.5 w-3.5" />
      {s.label}
    </span>
  );
}

function Meter({ value, className }: { value: number; className?: string }) {
  const tone = scoreTone(value);
  return (
    <div
      className={cn("h-2 w-full overflow-hidden rounded-full", className)}
      style={{ background: `hsl(var(${tone}) / 0.15)` }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <motion.div
        className="h-full rounded-full"
        style={{ background: `hsl(var(${tone}))` }}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(value, 2)}%` }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}

function compact(n: number) {
  return n >= 10_000 ? `${(n / 1000).toFixed(0)}K` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
}

/* ── summary ─────────────────────────────────────────────── */
function Summary({ report }: { report: AuditReport }) {
  const { haul } = report;
  const tiles = [
    { label: "Links", value: compact(haul.links), icon: Link2 },
    { label: "Images", value: compact(haul.images), icon: ImageIcon },
    { label: "Emails", value: compact(haul.emails), icon: Mail, alert: haul.emails > 0 },
    { label: "Prices", value: compact(haul.prices), icon: Tag },
    { label: "Embedded data", value: `${compact(haul.hydrationKb)} KB`, icon: Database, alert: haul.hydrationKb > 25 },
    { label: "API endpoints", value: compact(haul.endpoints), icon: Plug, alert: haul.endpoints > 0 },
    { label: "Sitemap URLs", value: haul.sitemapUrls === null ? "—" : compact(haul.sitemapUrls), icon: MapIcon },
    { label: "JSON-LD blocks", value: compact(haul.jsonLdBlocks), icon: Braces },
  ];

  return (
    <div className="surface-raised grid overflow-hidden md:grid-cols-[minmax(0,300px)_1fr]">
      <div className="border-b p-6 md:border-b-0 md:border-r">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Scrape-resistance score</p>
        <div className="mt-3 flex items-end gap-3">
          <span className="text-6xl font-semibold leading-none tracking-[-0.04em] tabular-nums text-foreground">{report.score}</span>
          <span className="pb-1.5 text-sm text-muted-foreground">/ 100</span>
          <span
            className="mb-1 ml-auto rounded-md px-2 py-1 text-sm font-semibold"
            style={{ color: `hsl(var(${scoreTone(report.score)}))`, background: `hsl(var(${scoreTone(report.score)}) / 0.12)` }}
            aria-label={`Grade ${report.grade}`}
          >
            Grade {report.grade}
          </span>
        </div>
        <Meter value={report.score} className="mt-5" />

        <ul className="mt-5 grid grid-cols-2 gap-2 text-sm">
          {(["fail", "warn", "pass", "info"] as AuditStatus[]).map((s) => {
            const Icon = STATUS[s].icon;
            return (
              <li key={s} className="flex items-center gap-2 text-muted-foreground">
                <Icon className="h-4 w-4" style={{ color: STATUS[s].color }} />
                <span className="font-semibold tabular-nums text-foreground">{report.counts[s]}</span>
                {s === "fail" ? "failed" : s === "warn" ? "warnings" : s === "pass" ? "passed" : "info"}
              </li>
            );
          })}
        </ul>

        <div className="mt-6 border-t pt-4 text-xs text-muted-foreground">
          <a href={report.finalUrl} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full items-center gap-1 font-medium text-foreground hover:underline">
            <span className="truncate">{report.host}</span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
          <p className="mt-1 font-mono">
            HTTP {report.httpStatus} · {report.requestsMade} requests · {report.durationMs} ms
          </p>
        </div>
      </div>

      <div className="p-6">
        <p className="text-sm font-semibold text-foreground">What a 10-line scraper got from one visit</p>
        <p className="mt-1 text-xs text-muted-foreground">No browser, no login, no evasion: just a plain HTTP request that says it's a bot.</p>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map(({ label, value, icon: Icon, alert }) => (
            <div key={label} className="rounded-lg border bg-background px-3 py-3">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
                {alert && <AlertTriangle className="ml-auto h-3 w-3 shrink-0" style={{ color: STATUS.warn.color }} aria-label="Worth reviewing" />}
              </div>
              <div className="mt-1.5 text-xl font-semibold tabular-nums text-foreground">{value}</div>
            </div>
          ))}
        </div>
        {report.copyEstimate && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
            <Timer className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
            <span>
              Estimate: a naive script at 10 requests/second could fetch every sitemap URL in{" "}
              <strong className="font-semibold text-foreground">{report.copyEstimate}</strong>, since no bot protection was detected.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── category meter list (doubles as the filter) ─────────── */
function Categories({
  report, active, onSelect,
}: { report: AuditReport; active: AuditCategory | "all"; onSelect: (c: AuditCategory | "all") => void }) {
  return (
    <div className="surface p-2">
      <button
        type="button"
        onClick={() => onSelect("all")}
        className={cn(
          "flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors",
          active === "all" ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
        )}
        aria-pressed={active === "all"}
      >
        All checks
        <span className="tabular-nums">{report.checks.length}</span>
      </button>
      {report.categoryScores.map(({ category, score, checks }) => (
        <button
          key={category}
          type="button"
          onClick={() => onSelect(category)}
          aria-pressed={active === category}
          className={cn(
            "grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 rounded-md px-3 py-2.5 text-left transition-colors",
            active === category ? "bg-muted" : "hover:bg-muted/60"
          )}
        >
          <span className={cn("text-sm", active === category ? "font-medium text-foreground" : "text-muted-foreground")}>
            {CATEGORY_LABELS[category]}
            <span className="ml-1.5 text-xs text-muted-foreground/70">{checks}</span>
          </span>
          <span className="text-sm font-semibold tabular-nums text-foreground">{score ?? "—"}</span>
          <span className="col-span-2">{score === null ? <div className="h-2 rounded-full bg-muted" /> : <Meter value={score} />}</span>
        </button>
      ))}
    </div>
  );
}

/* ── one check ───────────────────────────────────────────── */
function CheckRow({ check }: { check: AuditCheck }) {
  const [open, setOpen] = useState(check.status === "fail" || check.status === "warn");
  const hasMore = !!(check.evidence?.length || (check.fix && check.status !== "pass"));

  return (
    <div className="surface overflow-hidden">
      <button
        type="button"
        onClick={() => hasMore && setOpen((o) => !o)}
        aria-expanded={hasMore ? open : undefined}
        className={cn("flex w-full items-start gap-3 px-4 py-3.5 text-left", hasMore && "hover:bg-muted/40")}
      >
        <StatusBadge status={check.status} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-sm font-medium text-foreground">{check.title}</span>
            <span className="text-xs text-muted-foreground">{CATEGORY_LABELS[check.category]}</span>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{check.detail}</p>
        </div>
        {hasMore && <ChevronDown className={cn("mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />}
      </button>

      {hasMore && open && (
        <div className="space-y-3 border-t bg-muted/20 px-4 py-3.5 sm:pl-[4.75rem]">
          {!!check.evidence?.length && (
            <div className="flex flex-wrap gap-1.5">
              {check.evidence.map((e) => (
                <code key={e} className="max-w-full truncate rounded border bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground/80">
                  {e}
                </code>
              ))}
            </div>
          )}
          {check.fix && check.status !== "pass" && (
            <div className="flex items-start gap-2 text-sm">
              <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <p className="leading-relaxed text-foreground/90">
                <span className="font-medium">How to fix: </span>
                {check.fix}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── report ──────────────────────────────────────────────── */
export function AuditReportView({ report }: { report: AuditReport }) {
  const [active, setActive] = useState<AuditCategory | "all">("all");
  const visible = useMemo(() => (active === "all" ? report.checks : report.checks.filter((c) => c.category === active)), [report, active]);

  const download = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `scrapify-audit-${report.host}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-6">
      <Summary report={report} />

      <div className="grid gap-6 lg:grid-cols-[260px_1fr] [&>*]:min-w-0">
        <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <Categories report={report} active={active} onSelect={setActive} />
          <Button variant="outline" className="w-full" onClick={download}>
            <Download className="h-4 w-4" />
            Download JSON report
          </Button>
        </aside>

        <div className="space-y-2.5">
          {visible.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </div>
      </div>
    </div>
  );
}
