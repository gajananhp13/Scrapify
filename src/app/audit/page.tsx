"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, Eye, FileSearch, Plug, Lock } from "lucide-react";
import { UrlInputForm } from "@/components/url-input-form";
import { AuditReportView } from "@/components/audit-report";
import { ToolPage, ToolHeader, EmptyState, ErrorState, LoadingState } from "@/components/tool-layout";
import { useToast } from "@/hooks/use-toast";
import type { AuditReport } from "@/lib/audit-types";

const WHAT_WE_CHECK = [
  { icon: Eye, title: "Data exposure", desc: "Emails, phones, prices, embedded app state and leaked keys a plain request can read." },
  { icon: FileSearch, title: "Bot & crawler rules", desc: "Bot-protection layer, robots.txt, AI-crawler policy and sitemap exposure." },
  { icon: Plug, title: "API surface & headers", desc: "Endpoints visible in your JS, source maps, CORS and security headers." },
];

export default function AuditPage() {
  const [report, setReport] = useState<AuditReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  const handleSubmit = async (url: string) => {
    setIsLoading(true);
    setError(null);
    setReport(null);
    try {
      const res = await fetch(`/api/audit?url=${encodeURIComponent(url)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP error! status: ${res.status}`);
      const r = data as AuditReport;
      setReport(r);
      toast({ title: `Audit complete: ${r.score}/100`, description: `${r.counts.fail} failed · ${r.counts.warn} warnings on ${r.host}` });
    } catch (err) {
      const msg = (err as Error).message || "An unknown error occurred.";
      setError(msg);
      toast({ variant: "destructive", title: "Audit failed", description: msg });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ToolPage className="max-w-6xl">
      <ToolHeader
        icon={ShieldCheck}
        eyebrow="Security"
        title="Scrape-resistance audit"
        description="See your site the way a scraper does. Scrapify reads your page, robots.txt, sitemap and JS bundles, then scores how easily your data can be copied and tells you how to fix it."
      />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="surface-raised mb-3 p-4 sm:p-5"
      >
        <UrlInputForm
          onSubmit={handleSubmit}
          isLoading={isLoading}
          submitLabel="Run audit"
          placeholder="https://your-site.com"
          examples={["https://news.ycombinator.com", "https://vercel.com", "https://example.com"]}
        />
      </motion.div>
      <p className="mb-8 flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Passive checks only: we fetch what any visitor&apos;s browser would (about 4–9 requests), never call the APIs we find, and never burst-test.
        Active tests like rate limits and API probing will require proof that you own the site.
      </p>

      <AnimatePresence mode="wait">
        {error && <ErrorState key="error" title="Audit failed" message={error} onDismiss={() => setError(null)} />}
        {isLoading && (
          <LoadingState
            key="loading"
            title="Auditing like a scraper would…"
            description="Usually takes a few seconds."
            steps={["Fetching page", "Reading robots.txt", "Checking sitemap", "Scanning JS bundles", "Scoring"]}
          />
        )}
        {report && !isLoading && (
          <motion.div
            key="report"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <AuditReportView report={report} />
          </motion.div>
        )}
        {!isLoading && !report && !error && (
          <EmptyState
            key="empty"
            icon={ShieldCheck}
            title="How scrapable is your site?"
            description="Enter a URL above. You'll get a score out of 100, everything a basic scraper could pull, and a fix for every issue."
          >
            <div className="mx-auto grid max-w-3xl gap-3 text-left sm:grid-cols-3">
              {WHAT_WE_CHECK.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="rounded-lg border bg-background p-4">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{desc}</p>
                </div>
              ))}
            </div>
          </EmptyState>
        )}
      </AnimatePresence>
    </ToolPage>
  );
}
