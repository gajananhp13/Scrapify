import { NextRequest, NextResponse } from "next/server";
import { fetchAndExtractMarkdown } from "@/lib/markdown-extract";
import { incrementScrapedLinks } from "@/lib/stats-storage";
import {
  formatMarkdown,
  estimateTokens,
  countMarkdownWords,
  DEFAULT_FORMAT_SETTINGS,
  type FormatSettings,
} from "@/lib/markdown-format";

function isValidUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function parseBool(v: string | null, fallback: boolean): boolean {
  if (v === null) return fallback;
  return v === "1" || v.toLowerCase() === "true";
}

/**
 * GET /api/markdown?url=https://example.com
 * Optional format flags (default from DEFAULT_FORMAT_SETTINGS):
 *   includeImages, includeLinks, includePageInfo, includeMap, includeSourceUrl (1/0)
 *   raw=1 → skip formatMarkdown, return raw Defuddle markdown
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const url = params.get("url");

  if (!url) {
    return NextResponse.json({ error: "URL parameter is required" }, { status: 400 });
  }
  if (!isValidUrl(url)) {
    return NextResponse.json({ error: "Invalid URL format provided" }, { status: 400 });
  }

  const format: FormatSettings = {
    includeImages: parseBool(params.get("includeImages"), DEFAULT_FORMAT_SETTINGS.includeImages),
    includeLinks: parseBool(params.get("includeLinks"), DEFAULT_FORMAT_SETTINGS.includeLinks),
    includePageInfo: parseBool(params.get("includePageInfo"), DEFAULT_FORMAT_SETTINGS.includePageInfo),
    includeMap: parseBool(params.get("includeMap"), DEFAULT_FORMAT_SETTINGS.includeMap),
    includeSourceUrl: parseBool(params.get("includeSourceUrl"), DEFAULT_FORMAT_SETTINGS.includeSourceUrl),
  };
  const raw = parseBool(params.get("raw"), false);

  try {
    const pageData = await fetchAndExtractMarkdown(url);
    const markdown = raw ? pageData.markdown : formatMarkdown(pageData, format);

    if (!markdown) {
      return NextResponse.json(
        { error: "No readable content found on this page.", pageData },
        { status: 422 }
      );
    }

    try {
      await incrementScrapedLinks(1);
    } catch (statsError) {
      console.error("Error updating scraped links count:", statsError);
    }

    return NextResponse.json(
      {
        pageData,
        markdown,
        format,
        tokens: estimateTokens(markdown),
        words: countMarkdownWords(markdown),
        chars: markdown.length,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Markdown conversion failed:", error);
    const msg = error instanceof Error ? error.message : "Unknown error during markdown conversion.";
    if (msg.startsWith("HTTP error!")) {
      return NextResponse.json({ error: `Could not reach URL: ${url}. ${msg}` }, { status: 400 });
    }
    return NextResponse.json({ error: `Markdown conversion failed: ${msg}` }, { status: 500 });
  }
}
