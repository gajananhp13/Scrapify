"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";
import { Users, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface Stats {
  visitorCount: number;
  totalScrapedLinks: number;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const toStats = (d: Record<string, unknown>): Stats => ({
  visitorCount: num(d.visitorCount),
  totalScrapedLinks: num(d.totalScrapedLinks),
});

function Counter({ value }: { value: number }) {
  const rm = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (rm) {
      el.textContent = value.toLocaleString();
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: from.current === 0 ? 1.2 : 0.6,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => (el.textContent = Math.round(v).toLocaleString()),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, rm]);

  return <span ref={ref} className="tabular-nums">0</span>;
}

/**
 * Live visitor + scraped-link counters. Records one visit per browser session,
 * and refetches on the "scrapify:stats" window event (after a successful scrape).
 */
export function HomeStats({ className }: { className?: string }) {
  const [stats, setStats] = useState<Stats | null>(null);

  // Record the visit once per session, otherwise just read.
  useEffect(() => {
    const firstVisit = !sessionStorage.getItem("scrapify:visited");
    const req = firstVisit
      ? fetch("/api/stats", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "incrementVisitor" }),
        })
      : fetch("/api/stats", { cache: "no-store" });
    req
      .then((r) => r.json())
      .then((d) => {
        if (firstVisit) sessionStorage.setItem("scrapify:visited", "1");
        setStats(toStats(d));
      })
      .catch(() => setStats({ visitorCount: 0, totalScrapedLinks: 0 }));
  }, []);

  // Refresh after scrapes (pages dispatch "scrapify:stats").
  useEffect(() => {
    const refresh = () =>
      fetch("/api/stats", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => setStats(toStats(d)))
        .catch(() => {});
    window.addEventListener("scrapify:stats", refresh);
    return () => window.removeEventListener("scrapify:stats", refresh);
  }, []);

  const items = [
    { icon: Users, label: "visitors", value: stats?.visitorCount ?? 0 },
    { icon: Link2, label: "links scraped", value: stats?.totalScrapedLinks ?? 0 },
  ];

  return (
    <div
      className={cn(
        "inline-flex items-center divide-x divide-border rounded-full border bg-card/70 text-xs shadow-sm backdrop-blur",
        className
      )}
      aria-live="polite"
    >
      <span className="flex items-center gap-1.5 py-1.5 pl-3 pr-2.5 text-muted-foreground">
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
        </span>
        Live
      </span>
      {items.map(({ icon: Icon, label, value }) => (
        <span key={label} className="flex items-center gap-1.5 px-3 py-1.5">
          <Icon className="h-3.5 w-3.5 text-primary" />
          {stats ? (
            <span className="font-semibold text-foreground">
              <Counter value={value} />
            </span>
          ) : (
            <span className="h-3 w-8 animate-pulse rounded bg-muted" />
          )}
          <span className="text-muted-foreground">{label}</span>
        </span>
      ))}
    </div>
  );
}
