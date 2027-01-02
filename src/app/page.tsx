"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ScanSearch, ShieldCheck, Globe, FileText, Table2, Image as ImageIcon, Brain, FileJson,
  Eye, FileSearch, Plug, Lock, Github, ChevronRight, type LucideIcon,
} from "lucide-react";
import { UrlInputForm } from "@/components/url-input-form";
import { ScrapeResultDisplay } from "@/components/scrape-result-display";
import { MarkdownResultDisplay, type MarkdownResult } from "@/components/markdown-result-display";
import { ScrapeFlow } from "@/components/scrape-flow";
import { HomeStats } from "@/components/home-stats";
import { ScrapeResultSkeleton } from "@/components/scrape-result-skeleton";
import { AuditReportView } from "@/components/audit-report";
import { ErrorState, LoadingState } from "@/components/tool-layout";
import { useToast } from "@/hooks/use-toast";
import useLocalStorage from "@/hooks/use-local-storage";
import { cn, generateUniqueId } from "@/lib/utils";
import type { ScrapedData, ScrapeHistoryItem } from "@/lib/types";
import type { AuditReport } from "@/lib/audit-types";

type Mode = "scrape" | "audit";
type Busy = null | "scrape" | "markdown" | "audit";

const MODES: { id: Mode; label: string; icon: LucideIcon; hint: string }[] = [
  { id: "scrape", label: "Scrape", icon: ScanSearch, hint: "Extract content, links, images & tables. Or convert to Markdown." },
  { id: "audit", label: "Audit", icon: ShieldCheck, hint: "Score how easily a site can be scraped, with a fix for every issue." },
];

const SCRAPE_CAPS: { icon: LucideIcon; label: string }[] = [
  { icon: Globe, label: "Metadata & headings" },
  { icon: FileText, label: "Paragraphs & links" },
  { icon: ImageIcon, label: "Images" },
  { icon: Table2, label: "Tables" },
  { icon: Brain, label: "AI summary" },
  { icon: FileJson, label: "JSON / CSV export" },
];

const AUDIT_CAPS: { icon: LucideIcon; label: string }[] = [
  { icon: Eye, label: "Data exposure" },
  { icon: FileSearch, label: "Bot & crawler rules" },
  { icon: Plug, label: "API surface" },
  { icon: Lock, label: "Security headers" },
];

const fade = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] as const },
};

async function getJson(url: string) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP error! status: ${res.status}`);
  return data;
}

export default function Home() {
  const [mode, setMode] = useState<Mode>("scrape");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [scraped, setScraped] = useState<ScrapedData | null>(null);
  const [markdown, setMarkdown] = useState<MarkdownResult | null>(null);
  const [report, setReport] = useState<AuditReport | null>(null);
  const [statsKey, setStatsKey] = useState(0);
  const { toast } = useToast();
  const [, setHistory] = useLocalStorage<ScrapeHistoryItem[]>("scrapifyHistory", []);

  const reset = () => {
    setError(null);
    setScraped(null);
    setMarkdown(null);
    setReport(null);
  };

  const run = async (kind: Exclude<Busy, null>, url: string) => {
    reset();
    setBusy(kind);
    try {
      if (kind === "scrape") {
        const data = (await getJson(`/api/scrape?url=${encodeURIComponent(url)}`)) as ScrapedData;
        setScraped(data);
        setStatsKey((k) => k + 1);
        setHistory((prev) => [{ ...data, id: generateUniqueId() }, ...prev.slice(0, 49)]);
        toast({ title: "Scrape complete", description: `Extracted data from ${new URL(url).hostname}` });
      } else if (kind === "markdown") {
        const data = (await getJson(`/api/markdown?url=${encodeURIComponent(url)}`)) as MarkdownResult;
        setMarkdown(data);
        setStatsKey((k) => k + 1);
        toast({ title: "Markdown ready", description: `Converted ${new URL(url).hostname}` });
      } else {
        const r = (await getJson(`/api/audit?url=${encodeURIComponent(url)}`)) as AuditReport;
        setReport(r);
        toast({ title: `Audit complete: ${r.score}/100`, description: `${r.counts.fail} failed · ${r.counts.warn} warnings on ${r.host}` });
      }
    } catch (err) {
      const msg = (err as Error).message || "An unknown error occurred.";
      const title = kind === "audit" ? "Audit failed" : kind === "markdown" ? "Markdown conversion failed" : "We couldn't scrape that page";
      setError({ title, message: msg });
      toast({ variant: "destructive", title, description: msg });
    } finally {
      setBusy(null);
    }
  };

  const switchMode = (m: Mode) => {
    if (busy || m === mode) return;
    setMode(m);
    reset();
  };


  const hasResult = !!(scraped || markdown || report);
  const active = !!busy || hasResult || !!error;
  const caps = mode === "scrape" ? SCRAPE_CAPS : AUDIT_CAPS;

  return (
    <div className="relative isolate flex h-[calc(100dvh-3.5rem-1px)] flex-col overflow-hidden">
      {/* backdrop: masked grid + brand aurora (violet/teal from the logo) */}
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="absolute inset-x-0 top-0 h-[75%] bg-grid opacity-50 [mask-image:radial-gradient(ellipse_60%_60%_at_50%_0%,black,transparent)]" />
        <div className="absolute left-[28%] top-[-18%] h-[380px] w-[520px] rounded-full bg-violet-500/[0.13] blur-[90px] dark:bg-violet-500/[0.16]" />
        <div className="absolute right-[24%] top-[-8%] h-[320px] w-[420px] rounded-full bg-teal-400/[0.10] blur-[90px] dark:bg-teal-400/[0.10]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-background to-transparent" />
      </div>

      <div className={cn("content-container flex min-h-0 w-full max-w-5xl flex-1 flex-col", active ? "pt-4" : "overflow-y-auto py-6")}>
        {/* ── Hero copy ── */}
        <motion.div layout="position" transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className={cn("shrink-0", active ? "text-left" : "mt-auto text-center")}>
          {!active && (
            <motion.button
              type="button"
              onClick={() => switchMode(mode === "audit" ? "scrape" : "audit")}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="group mb-5 inline-flex items-center gap-2 rounded-full border bg-card/70 py-1 pl-1 pr-3 text-xs text-muted-foreground shadow-sm backdrop-blur transition-colors hover:border-primary/40 hover:text-foreground"
            >
              <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">New</span>
              {mode === "audit" ? "Back to scraping any page" : "Audit how scrapable your own site is"}
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </motion.button>
          )}
          <h1
            className={cn(
              "font-semibold tracking-[-0.04em] text-foreground",
              active ? "text-xl md:text-2xl" : "text-[36px] leading-[1.05] sm:text-5xl md:text-[60px]"
            )}
          >
            {active ? (
              <>
                Turn any website into <span className="text-gradient-brand">structured data</span>.
              </>
            ) : (
              <>
                Any website.
                <br />
                <span className="text-gradient-brand">Structured data</span> in seconds.
              </>
            )}
          </h1>
          {!active && (
            <p className="mx-auto mt-5 max-w-[34rem] text-[15px] leading-relaxed text-muted-foreground sm:text-base">
              Paste a link and get its content, links, images and tables as clean JSON, CSV or Markdown. Or audit how easily
              your own site can be scraped.
            </p>
          )}
        </motion.div>

        {/* ── Mode switch + input ── */}
        <motion.div
          layout="position"
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className={cn("relative w-full shrink-0", active ? "mt-3" : "mx-auto mt-8 max-w-2xl")}
        >
          {!active && (
            <div className="pointer-events-none absolute -inset-4 -z-10 rounded-[28px] bg-gradient-to-r from-violet-500/20 via-primary/10 to-teal-400/20 opacity-70 blur-2xl" aria-hidden="true" />
          )}
          <div className="rounded-2xl bg-gradient-to-b from-border via-border/60 to-border/30 p-px shadow-[0_24px_60px_-24px_hsl(var(--shadow-color)/0.35)]">
            <div className="rounded-[15px] bg-card/95 p-2.5 backdrop-blur sm:p-3">
              <div className="mb-2.5 flex items-center justify-between gap-3 px-0.5">
                <div role="tablist" aria-label="Tool" className="inline-flex rounded-lg border bg-muted/60 p-0.5">
                  {MODES.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      role="tab"
                      aria-selected={mode === id}
                      disabled={!!busy && mode !== id}
                      onClick={() => switchMode(id)}
                      className={cn(
                        "relative inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors disabled:opacity-50",
                        mode === id ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {mode === id && (
                        <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-md bg-background shadow-sm ring-1 ring-border" transition={{ duration: 0.25 }} />
                      )}
                      <Icon className="relative h-3.5 w-3.5" />
                      <span className="relative">{label}</span>
                    </button>
                  ))}
                </div>
                <span className="hidden truncate text-xs text-muted-foreground sm:block">{MODES.find((m) => m.id === mode)!.hint}</span>
              </div>
            {mode === "scrape" ? (
              <UrlInputForm
                key="scrape"
                onSubmit={(u) => run("scrape", u)}
                onMarkdownSubmit={(u) => run("markdown", u)}
                isLoading={busy === "scrape"}
                isMarkdownLoading={busy === "markdown"}
              />
            ) : (
              <UrlInputForm
                key="audit"
                onSubmit={(u) => run("audit", u)}
                isLoading={busy === "audit"}
                submitLabel="Run audit"
                placeholder="https://your-site.com"
                examples={["https://news.ycombinator.com", "https://vercel.com", "https://example.com"]}
              />
            )}
            </div>
          </div>
        </motion.div>

        {/* ── Idle: animation + capabilities ── */}
        {!active && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.4 }} className="mb-auto shrink-0">
            <ScrapeFlow mode={mode} className="mt-8" />
            <ul className="mx-auto mt-6 flex max-w-3xl flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
              {caps.map(({ icon: Icon, label }) => (
                <li key={label} className="inline-flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5 text-primary/80" />
                  {label}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-center">
              <HomeStats refreshKey={statsKey} />
            </div>
          </motion.div>
        )}

        {/* ── Results (scroll inside) ── */}
        {active && (
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4 [scrollbar-gutter:stable]">
            <AnimatePresence mode="wait" initial={false}>
              {error && (
                <motion.div key="error" {...fade}>
                  <ErrorState title={error.title} message={error.message} onDismiss={() => setError(null)} />
                </motion.div>
              )}
              {(busy === "scrape" || busy === "markdown") && (
                <motion.div key="loading-scrape" {...fade}>
                  <ScrapeResultSkeleton label={busy === "markdown" ? "Converting page to Markdown…" : "Fetching and analyzing page…"} />
                </motion.div>
              )}
              {busy === "audit" && (
                <motion.div key="loading-audit" {...fade}>
                  <LoadingState
                    title="Auditing like a scraper would…"
                    description="Usually takes a few seconds."
                    steps={["Fetching page", "Reading robots.txt", "Checking sitemap", "Scanning JS bundles", "Scoring"]}
                  />
                </motion.div>
              )}
              {scraped && !busy && (
                <motion.div key="scraped" {...fade}>
                  <ScrapeResultDisplay data={scraped} />
                </motion.div>
              )}
              {markdown && !busy && (
                <motion.div key="markdown" {...fade}>
                  <MarkdownResultDisplay result={markdown} />
                </motion.div>
              )}
              {report && !busy && (
                <motion.div key="report" {...fade}>
                  <AuditReportView report={report} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      <HomeFooter />
    </div>
  );
}

function HomeFooter() {
  return (
    <footer className="shrink-0 border-t bg-background/70 backdrop-blur">
      <div className="content-container flex h-12 items-center justify-between gap-4 text-xs text-muted-foreground">
        <div className="flex min-w-0 items-center gap-3">
          <span className="font-medium text-foreground">Scrapify</span>
          <span className="hidden truncate sm:inline">© {new Date().getFullYear()} · History stays in your browser</span>
        </div>
        <nav className="flex items-center gap-4" aria-label="Footer">
          <Link href="/privacy-policy" className="transition-colors hover:text-foreground">Privacy</Link>
          <Link href="/terms-of-service" className="transition-colors hover:text-foreground">Terms</Link>
          <a href="https://github.com" target="_blank" rel="noopener noreferrer" aria-label="GitHub" className="transition-colors hover:text-foreground">
            <Github className="h-4 w-4" />
          </a>
        </nav>
      </div>
    </footer>
  );
}
