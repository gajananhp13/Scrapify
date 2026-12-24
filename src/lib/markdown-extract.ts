/**
 * Server-side page → Markdown extraction.
 *
 * Logic ported from MD-This-Page (MD-This-Page-main/lib/extract-page-data.ts):
 *  1. Try Defuddle article extraction (via `defuddle/node`, JSDOM-compatible).
 *  2. If Defuddle returns nothing (or a tiny fragment of a large page),
 *     fall back to converting the whole main content to Markdown.
 *
 * Node adaptations (JSDOM has no layout engine):
 *  - No MutationObserver render-waiting — fetched HTML is static.
 *  - Visibility filtering uses explicit hidden markers only
 *    ([hidden], aria-hidden, display:none), not offsetParent/checkVisibility.
 *  - Whole-page fallback uses Turndown (Node-safe) instead of
 *    `createMarkdownContent` from `defuddle/full`, which requires `document`.
 *
 * No imports from MD-This-Page-main — this file is self-contained.
 * Safe to delete the MD-This-Page-main folder.
 */

import { JSDOM } from "jsdom";
import { Defuddle } from "defuddle/node";
import TurndownService from "turndown";
import { tables as gfmTables } from "turndown-plugin-gfm";
import type { PageData } from "./markdown-format";

const NOISE_SELECTORS =
  'script, style, link, meta, noscript, template, svg, canvas, iframe, nav, [aria-hidden="true"], [hidden]';

// Defuddle is built for articles. On app-like pages it can pick a tiny
// fragment. When its output is this small compared with the visible text,
// fall back to the whole page.
const MIN_EXTRACTED_WORDS = 150;
const FALLBACK_RATIO = 3;

let turndown: TurndownService | null = null;

function getTurndown(): TurndownService {
  if (!turndown) {
    turndown = new TurndownService({
      headingStyle: "atx",
      codeBlockStyle: "fenced",
    });
    turndown.use(gfmTables as never);
  }
  return turndown;
}

function countWords(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]+/gu);
  return matches ? matches.length : 0;
}

function visibleText(doc: Document): string {
  return ((doc.body?.textContent || "") as string)
    .replace(/\s+/g, " ")
    .trim();
}

/** Explicitly-hidden elements only (JSDOM has no layout engine). */
function isExplicitlyHidden(el: Element): boolean {
  if (el.hasAttribute("hidden")) return true;
  if (el.getAttribute("aria-hidden") === "true") return true;
  const style = (el as HTMLElement).getAttribute?.("style") || "";
  if (/display\s*:\s*none/i.test(style)) return true;
  if (/visibility\s*:\s*hidden/i.test(style)) return true;
  if ((el as HTMLInputElement).type === "hidden") return true;
  return false;
}

function absolutizeAttr(el: Element, attr: string, pageUrl: string): void {
  const value = el.getAttribute(attr);
  if (!value || /^(https?:|data:|mailto:|tel:|#)/i.test(value)) return;
  try {
    el.setAttribute(attr, new URL(value, pageUrl).href);
  } catch {
    // Leave as-is.
  }
}

const PROSE_IN_PRE = "h1, h2, h3, h4, h5, h6, p, ul, ol, table, blockquote";

function hasProseInPre(doc: Document): boolean {
  return Array.from(doc.querySelectorAll("pre")).some((pre) =>
    pre.querySelector(PROSE_IN_PRE)
  );
}

function unwrapProsePre(doc: Document): void {
  // Rich-text editors sometimes wrap whole documents in a <pre>;
  // unwrap so it doesn't come out as one giant code block.
  doc.querySelectorAll("pre").forEach((pre) => {
    if (!pre.querySelector(PROSE_IN_PRE)) return;
    const div = doc.createElement("div");
    div.className = (pre as HTMLElement).className || "";
    div.append(...Array.from(pre.childNodes));
    pre.replaceWith(div);
  });
}

/**
 * Converts the whole rendered page (minus obvious chrome) to Markdown.
 * Works on a clone so the source document is never modified.
 */
function wholePageMarkdown(doc: Document, pageUrl: string): string {
  const root =
    doc.querySelector<HTMLElement>('main, [role="main"]') || doc.body;
  if (!root) return "";

  const clone = root.cloneNode(true) as HTMLElement;
  // Drop explicitly-hidden subtrees (no layout info in JSDOM).
  const toRemove: Element[] = [];
  clone.querySelectorAll("*").forEach((el) => {
    if (isExplicitlyHidden(el)) toRemove.push(el);
  });
  toRemove.forEach((el) => el.remove());
  clone.querySelectorAll(NOISE_SELECTORS).forEach((el) => el.remove());
  clone.querySelectorAll("a[href]").forEach((a) => absolutizeAttr(a, "href", pageUrl));
  clone.querySelectorAll("img[src]").forEach((img) => absolutizeAttr(img, "src", pageUrl));

  try {
    return getTurndown().turndown(clone.innerHTML).trim();
  } catch (error) {
    console.warn("[scrapify/markdown] Turndown fallback failed:", error);
    return "";
  }
}

function resolveDomain(pageUrl: string, fallback = ""): string {
  if (fallback) return fallback;
  try {
    return new URL(pageUrl).hostname;
  } catch {
    return "";
  }
}

function resolveFavicon(pageUrl: string, doc: Document, favicon = ""): string {
  // Prefer <link rel="icon"> when Defuddle has nothing.
  if (!favicon) {
    const link =
      doc.querySelector<HTMLLinkElement>('link[rel="icon"]') ||
      doc.querySelector<HTMLLinkElement>('link[rel="shortcut icon"]') ||
      doc.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    favicon = link?.getAttribute("href") || "/favicon.ico";
  }
  try {
    const resolved = new URL(favicon, pageUrl);
    if (/^(https?|data):$/.test(resolved.protocol)) return resolved.href;
  } catch {
    // Leave empty.
  }
  return "";
}

/** Extract Markdown from already-fetched HTML. */
export async function extractMarkdownFromHtml(
  html: string,
  pageUrl: string
): Promise<PageData> {
  const dom = new JSDOM(html, { url: pageUrl });
  const doc = dom.window.document as unknown as Document;

  if (hasProseInPre(doc)) unwrapProsePre(doc);

  let content = "";
  let title = "";
  let author = "";
  let date = "";
  let description = "";
  let domain = "";
  let favicon = "";

  try {
    // defuddle/node handles JSDOM instances server-side.
    const result = await Defuddle(
      dom as unknown as {
        window: { document: Document; location: { href: string } };
      },
      pageUrl,
      { markdown: true, useAsync: false }
    );
    content = (result?.content || "").trim();
    title = result?.title || "";
    author = result?.author || "";
    date = result?.published || "";
    description = result?.description || "";
    domain = result?.domain || "";
    favicon = result?.favicon || "";
  } catch (error) {
    console.warn("[scrapify/markdown] Defuddle failed, using fallback:", error);
  }

  const extractedWords = countWords(content);
  const pageWords = countWords(visibleText(doc));

  if (
    !content ||
    (extractedWords < MIN_EXTRACTED_WORDS &&
      pageWords > extractedWords * FALLBACK_RATIO)
  ) {
    const fallback = wholePageMarkdown(doc, pageUrl);
    if (countWords(fallback) > extractedWords) content = fallback;
  }

  // Metadata fallbacks from the raw DOM when Defuddle comes up short.
  if (!title) {
    title =
      doc
        .querySelector('meta[property="og:title"]')
        ?.getAttribute("content")
        ?.trim() || doc.title ||
      "";
  }
  if (!description) {
    description =
      doc
        .querySelector('meta[name="description"]')
        ?.getAttribute("content")
        ?.trim() ||
      doc
        .querySelector('meta[property="og:description"]')
        ?.getAttribute("content")
        ?.trim() ||
      "";
  }

  const finalDomain = resolveDomain(pageUrl, domain);
  const finalFavicon = resolveFavicon(pageUrl, doc, favicon);

  dom.window.close?.();

  return {
    markdown: content,
    title,
    author,
    date,
    description,
    url: pageUrl,
    domain: finalDomain,
    favicon: finalFavicon,
    wordCount: countWords(content),
  };
}

async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { "User-Agent": "ScrapifyBot/1.0 (+markdown)" },
  });
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status} for URL: ${url}`);
  }
  return await response.text();
}

/** Fetch a URL and convert it to Markdown page data. */
export async function fetchAndExtractMarkdown(
  pageUrl: string
): Promise<PageData> {
  const html = await fetchHtml(pageUrl);
  return extractMarkdownFromHtml(html, pageUrl);
}
