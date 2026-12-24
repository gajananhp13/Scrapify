"use client";

import { useState, useEffect, useMemo } from "react";
import useLocalStorage from "@/hooks/use-local-storage";
import type { ScrapeHistoryItem } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  ExternalLink, Trash2, FileDown, History, Globe, Search, X, Sparkles, ScanSearch, Link2, Image as ImageIcon, Eye,
} from "lucide-react";
import Link from "next/link";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrapeResultDisplay } from "@/components/scrape-result-display";
import { downloadHistoryCsv } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { ToolPage, ToolHeader, EmptyState } from "@/components/tool-layout";

const HISTORY_STORAGE_KEY = "scrapifyHistory";

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/* ── Row ──────────────────────────────────────── */
function HistoryRow({ item, index, onDelete }: { item: ScrapeHistoryItem; index: number; onDelete: (id: string) => void }) {
  let hostname = item.url;
  try { hostname = new URL(item.url).hostname; } catch {}

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.03, 0.3) }}
      className="group"
    >
      <div className="flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-muted/30 sm:flex-row sm:items-start">
        <div className="icon-tile h-9 w-9 text-muted-foreground">
          <Globe className="h-4 w-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Dialog>
              <DialogTrigger asChild>
                <button className="truncate text-left text-[15px] font-medium text-foreground hover:underline hover:underline-offset-4">
                  {item.title || hostname}
                </button>
              </DialogTrigger>
              <HistoryDialog item={item} />
            </Dialog>
            {item.aiContentType && <span className="badge-primary">{item.aiContentType}</span>}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono hover:text-foreground"
            >
              {hostname}
              <ExternalLink className="h-3 w-3" />
            </a>
            <span title={new Date(item.scrapedAt).toLocaleString()}>{relativeTime(item.scrapedAt)}</span>
            {item.links?.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Link2 className="h-3 w-3" />
                {item.links.length}
              </span>
            )}
            {item.images?.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <ImageIcon className="h-3 w-3" />
                {item.images.length}
              </span>
            )}
          </div>

          {item.aiSummary && (
            <p className="mt-2 line-clamp-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">{item.aiSummary}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:opacity-70 sm:transition-opacity sm:group-hover:opacity-100">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Eye />
                View
              </Button>
            </DialogTrigger>
            <HistoryDialog item={item} />
          </Dialog>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label={`Delete ${hostname} from history`}
              >
                <Trash2 className="!size-3.5" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes <span className="font-medium text-foreground">{hostname}</span> from your local history.
                  This can&apos;t be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => onDelete(item.id)}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </motion.li>
  );
}

function HistoryDialog({ item }: { item: ScrapeHistoryItem }) {
  return (
    <DialogContent className="max-h-[92vh] max-w-5xl gap-0 p-0">
      <DialogHeader className="border-b px-6 py-4">
        <DialogTitle className="truncate pr-8 text-base font-semibold">{item.title || item.url}</DialogTitle>
      </DialogHeader>
      <ScrollArea className="h-[calc(92vh-4.5rem)]">
        <div className="p-4 sm:p-6">
          <ScrapeResultDisplay data={item} />
        </div>
      </ScrollArea>
    </DialogContent>
  );
}

/* ── Page ─────────────────────────────────────── */
export default function HistoryPage() {
  const [history, setHistory] = useLocalStorage<ScrapeHistoryItem[]>(HISTORY_STORAGE_KEY, []);
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => setMounted(true), []);

  const deleteItem = (id: string) => setHistory((prev) => prev.filter((item) => item.id !== id));
  const clearHistory = () => setHistory([]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        item.title?.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.aiContentType?.toLowerCase().includes(q)
    );
  }, [history, search]);

  const summary = useMemo(() => {
    const domains = new Set<string>();
    let links = 0;
    for (const h of history) {
      try { domains.add(new URL(h.url).hostname); } catch {}
      links += h.links?.length || 0;
    }
    return { pages: history.length, domains: domains.size, links };
  }, [history]);

  return (
    <ToolPage>
      <ToolHeader
        icon={History}
        eyebrow="Workspace"
        title="History"
        description="Every page you scrape is saved in this browser. Nothing is stored on our servers."
        actions={
          mounted && history.length > 0 ? (
            <>
              <Button variant="outline" size="sm" onClick={() => downloadHistoryCsv(history)}>
                <FileDown />
                Export CSV
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                    <Trash2 />
                    Clear all
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Clear all history?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This permanently deletes all {history.length} saved scrape{history.length !== 1 ? "s" : ""} from this
                      browser. This can&apos;t be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={clearHistory}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Clear all
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          ) : null
        }
      />

      {!mounted ? (
        <div className="surface divide-y">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex gap-4 px-5 py-4">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/4" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : history.length === 0 ? (
        <EmptyState
          icon={History}
          title="No scrapes yet"
          description="Pages you scrape will appear here automatically, so you can revisit and re-export them any time."
        >
          <Button asChild>
            <Link href="/chat">
              <ScanSearch />
              Open the scraper
            </Link>
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-3 gap-2">
            {[
              { label: "Pages scraped", value: summary.pages },
              { label: "Unique domains", value: summary.domains },
              { label: "Links collected", value: summary.links },
            ].map((s) => (
              <div key={s.label} className="surface px-4 py-3.5">
                <span className="text-xs text-muted-foreground">{s.label}</span>
                <span className="mt-1 block text-2xl font-semibold tabular-nums text-foreground">{s.value.toLocaleString()}</span>
              </div>
            ))}
          </div>

          <div className="surface-raised overflow-hidden">
            <div className="flex flex-col gap-3 border-b px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search title, URL or content type…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 w-full rounded-md border bg-background pl-9 pr-9 text-sm placeholder:text-muted-foreground/70 focus:border-primary/50 focus:outline-none focus:ring-4 focus:ring-primary/10"
                />
                {search && (
                  <button
                    onClick={() => setSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {filtered.length === history.length
                  ? `${history.length} ${history.length === 1 ? "entry" : "entries"}`
                  : `${filtered.length} of ${history.length} entries`}
              </p>
            </div>

            {filtered.length === 0 ? (
              <div className="flex flex-col items-center py-16 text-center">
                <Search className="h-5 w-5 text-muted-foreground" />
                <p className="mt-3 text-sm text-muted-foreground">No results for &ldquo;{search}&rdquo;</p>
              </div>
            ) : (
              <ul className="divide-y">
                <AnimatePresence initial={false}>
                  {filtered.map((item, i) => (
                    <HistoryRow key={item.id} item={item} index={i} onDelete={deleteItem} />
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </div>

          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Sparkles className="h-3 w-3" />
            The 50 most recent scrapes are kept.
          </p>
        </>
      )}
    </ToolPage>
  );
}
