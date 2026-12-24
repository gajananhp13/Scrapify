"use client";

import { useEffect, useRef, useState } from "react";
import { UrlInputForm } from "@/components/url-input-form";
import { ScrapeResultDisplay } from "@/components/scrape-result-display";
import { MarkdownResultDisplay, type MarkdownResult } from "@/components/markdown-result-display";
import type { ScrapedData, ScrapeHistoryItem } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import useLocalStorage from "@/hooks/use-local-storage";
import { generateUniqueId } from "@/lib/utils";
import { ScrapeResultSkeleton } from "@/components/scrape-result-skeleton";
import { motion, AnimatePresence } from "framer-motion";
import { ScanSearch, Globe, Brain, FileJson, FileText, Table2, Image as ImageIcon } from "lucide-react";
import { ToolPage, ToolHeader, EmptyState, ErrorState } from "@/components/tool-layout";

const HISTORY_STORAGE_KEY = "scrapifyHistory";

const CAPABILITIES = [
  { icon: Globe, label: "Metadata & headings" },
  { icon: FileText, label: "Paragraphs & links" },
  { icon: ImageIcon, label: "Images" },
  { icon: Table2, label: "Tables" },
  { icon: Brain, label: "AI summary" },
  { icon: FileJson, label: "JSON / CSV export" },
];

export default function ChatPage() {
  const [scrapedData, setScrapedData] = useState<ScrapedData | null>(null);
  const [markdownResult, setMarkdownResult] = useState<MarkdownResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isMarkdownLoading, setIsMarkdownLoading] = useState(false);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [initialUrl, setInitialUrl] = useState<string | undefined>();
  const { toast } = useToast();
  const [, setHistory] = useLocalStorage<ScrapeHistoryItem[]>(HISTORY_STORAGE_KEY, []);
  const autoRan = useRef(false);

  const handleScrape = async (url: string) => {
    setIsLoading(true);
    setError(null);
    setScrapedData(null);
    setMarkdownResult(null);

    try {
      const response = await fetch(`/api/scrape?url=${encodeURIComponent(url)}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `HTTP error! status: ${response.status}`);
      }

      setScrapedData(data as ScrapedData);
      toast({
        title: "Scrape complete",
        description: `Extracted data from ${new URL(url).hostname}`,
      });

      const historyItem: ScrapeHistoryItem = { ...data, id: generateUniqueId() };
      setHistory((prev) => [historyItem, ...prev.slice(0, 49)]);
    } catch (err: any) {
      const msg = err.message || "An unknown error occurred.";
      setError({ title: "We couldn't scrape that page", message: msg });
      toast({ variant: "destructive", title: "Scraping failed", description: msg });
    } finally {
      setIsLoading(false);
    }
  };

  const handleMarkdown = async (url: string) => {
    setIsMarkdownLoading(true);
    setError(null);
    setScrapedData(null);
    setMarkdownResult(null);

    try {
      const response = await fetch(`/api/markdown?url=${encodeURIComponent(url)}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `HTTP error! status: ${response.status}`);
      }

      setMarkdownResult(data as MarkdownResult);
      toast({
        title: "Markdown ready",
        description: `Converted ${new URL(url).hostname} — ${data.words?.toLocaleString?.() || ""} words`,
      });
    } catch (err: any) {
      const msg = err.message || "An unknown error occurred.";
      setError({ title: "Markdown conversion failed", message: msg });
      toast({ variant: "destructive", title: "Markdown conversion failed", description: msg });
    } finally {
      setIsMarkdownLoading(false);
    }
  };

  // Deep link from the landing page: /chat?url=...&mode=scrape|markdown
  useEffect(() => {
    if (autoRan.current) return;
    const params = new URLSearchParams(window.location.search);
    const url = params.get("url");
    if (!url) return;
    autoRan.current = true;
    setInitialUrl(url);
    window.history.replaceState(null, "", "/chat");
    if (params.get("mode") === "markdown") handleMarkdown(url);
    else handleScrape(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const busy = isLoading || isMarkdownLoading;

  return (
    <ToolPage>
      <ToolHeader
        icon={ScanSearch}
        eyebrow="Workspace"
        title="Web Scraper"
        description={
          <>
            Extract structured content from any public page, with an AI summary and classification. Use{" "}
            <span className="font-medium text-foreground">Markdown</span> for clean, LLM-ready text.
          </>
        }
      />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="surface-raised mb-8 p-4 sm:p-5"
      >
        <UrlInputForm
          onSubmit={handleScrape}
          onMarkdownSubmit={handleMarkdown}
          isLoading={isLoading}
          isMarkdownLoading={isMarkdownLoading}
          initialUrl={initialUrl}
        />
      </motion.div>

      <AnimatePresence mode="wait">
        {error && (
          <ErrorState key="error" title={error.title} message={error.message} onDismiss={() => setError(null)} />
        )}

        {busy && (
          <motion.div
            key="loading"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            <ScrapeResultSkeleton label={isMarkdownLoading ? "Converting page to Markdown…" : "Fetching and analyzing page…"} />
          </motion.div>
        )}

        {scrapedData && !isLoading && (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <ScrapeResultDisplay data={scrapedData} />
          </motion.div>
        )}

        {markdownResult && !isMarkdownLoading && (
          <motion.div
            key="markdown-results"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <MarkdownResultDisplay result={markdownResult} />
          </motion.div>
        )}

        {!busy && !scrapedData && !markdownResult && !error && (
          <EmptyState
            key="empty"
            icon={ScanSearch}
            title="Ready when you are"
            description="Paste a URL above and press Scrape. Results appear here and are saved to your local history."
          >
            <ul className="mx-auto flex max-w-xl flex-wrap justify-center gap-2">
              {CAPABILITIES.map(({ icon: Icon, label }) => (
                <li key={label} className="pill">
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </li>
              ))}
            </ul>
          </EmptyState>
        )}
      </AnimatePresence>
    </ToolPage>
  );
}
