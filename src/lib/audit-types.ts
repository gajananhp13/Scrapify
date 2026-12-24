/* Shared types for the scrape-resistance audit (used by the API route and the UI). */

export type AuditStatus = "pass" | "warn" | "fail" | "info";

export type AuditCategory = "exposure" | "bot-defense" | "crawler-rules" | "api-surface" | "headers";

export const CATEGORY_LABELS: Record<AuditCategory, string> = {
  exposure: "Data exposure",
  "bot-defense": "Bot defense",
  "crawler-rules": "Crawler rules",
  "api-surface": "API surface",
  headers: "Security headers",
};

export interface AuditCheck {
  id: string;
  category: AuditCategory;
  title: string;
  status: AuditStatus;
  /** One or two sentences: what we found. */
  detail: string;
  /** Concrete findings (already masked where sensitive). */
  evidence?: string[];
  /** What to change. */
  fix?: string;
  /** Relative importance in the score. `info` checks are never scored. */
  weight: number;
}

export interface ScraperHaul {
  links: number;
  images: number;
  emails: number;
  phones: number;
  prices: number;
  jsonLdBlocks: number;
  hydrationKb: number;
  endpoints: number;
  sitemapUrls: number | null;
}

export interface AuditReport {
  url: string;
  finalUrl: string;
  host: string;
  httpStatus: number;
  fetchedAt: string;
  durationMs: number;
  requestsMade: number;
  score: number;
  grade: "A" | "B" | "C" | "D" | "F";
  counts: Record<AuditStatus, number>;
  categoryScores: { category: AuditCategory; score: number | null; checks: number }[];
  haul: ScraperHaul;
  /** Rough time for a naive script to download every sitemap URL, when it can be estimated. */
  copyEstimate: string | null;
  checks: AuditCheck[];
}
