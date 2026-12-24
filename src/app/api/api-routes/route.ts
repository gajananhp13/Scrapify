import { NextRequest, NextResponse } from "next/server";
import {
  dedupeEndpoints,
  deriveCollections,
  detectSpecLinks,
  extractEndpointCandidates,
  isLikelySpecUrl,
  looksLikeSpecContent,
  parseSpec,
  countByMethod,
  type ApiEndpoint,
  type ApiInterface,
} from "@/lib/api-endpoints";
import { toTypeScriptClient, toOpenApiJson } from "@/lib/api-interface-export";
import { extractApiEndpoints } from "@/ai/flows/extract-api-endpoints";
import { extractMarkdownFromHtml } from "@/lib/markdown-extract";

// Free-tier models are reasoning models and can be slow; give the AI pass
// room before degrading gracefully to spec + heuristic results.
const AI_TIMEOUT_MS = 150_000;
const MAX_HTML_BYTES = 6_000_000;

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "ScrapifyBot/1.0 (+api-routes)",
      Accept: "text/html,application/json,application/yaml,text/yaml,*/*",
    },
  });
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status} for URL: ${url}`);
  }
  const text = await response.text();
  return text.length > MAX_HTML_BYTES ? text.slice(0, MAX_HTML_BYTES) : text;
}

/**
 * GET /api/api-routes?url=https://...
 *
 * Hybrid discovery: parses OpenAPI/Swagger specs directly, scrapes endpoint
 * candidates heuristically, then enriches with an LLM pass over the docs.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url");

  if (!url) {
    return NextResponse.json({ error: "URL parameter is required" }, { status: 400 });
  }
  if (!isValidUrl(url)) {
    return NextResponse.json({ error: "Invalid URL format provided" }, { status: 400 });
  }

  try {
    const text = await fetchText(url);

    let api: ApiInterface | null = null;
    const warnings: string[] = [];
    let aiEndpoints: ApiEndpoint[] = [];

    // 1) Direct spec URL.
    if (isLikelySpecUrl(url) || looksLikeSpecContent(text)) {
      try {
        api = parseSpec(text, url);
      } catch (specError) {
        warnings.push(
          `Failed to parse document as OpenAPI/Swagger: ${
            specError instanceof Error ? specError.message : String(specError)
          }`
        );
      }
    }

    // 2) Documentation page pipeline.
    if (!api || api.endpoints.length === 0) {
      const specLinks = detectSpecLinks(text, url);
      let specApi: ApiInterface | null = null;

      if (specLinks.length > 0) {
        for (const link of specLinks.slice(0, 3)) {
          try {
            const specText = await fetchText(link);
            if (looksLikeSpecContent(specText) || isLikelySpecUrl(link)) {
              specApi = parseSpec(specText, link);
              break;
            }
          } catch {
            // Try the next candidate link.
          }
        }
      }

      const page = await extractMarkdownFromHtml(text, url).catch(() => null);
      const pageText = page?.markdown || "";
      const pageTitle = page?.title || "API";

      const heuristicEndpoints = extractEndpointCandidates(text, url, pageText);

      const candidates = [...(specApi?.endpoints || []), ...heuristicEndpoints]
        .map((e) => `${e.method} ${e.path}`)
        .slice(0, 150);

      const llmResult = await withTimeout(
        extractApiEndpoints({
          url,
          title: pageTitle,
          description: page?.description,
          pageText,
          candidates,
          baseUrl: specApi?.baseUrl,
        }).catch((aiError) => {
          console.error("Error in extractApiEndpoints AI flow:", aiError);
          warnings.push(
            `AI extraction unavailable: ${
              aiError instanceof Error ? aiError.message : String(aiError)
            }`
          );
          return undefined;
        }),
        AI_TIMEOUT_MS
      );

      aiEndpoints = llmResult?.endpoints || [];

      const endpoints = dedupeEndpoints([
        ...(specApi?.endpoints || []),
        ...(llmResult?.endpoints || []),
        ...heuristicEndpoints,
      ]);

      api = {
        url,
        title: specApi?.title || llmResult?.title || pageTitle,
        description: specApi?.description || llmResult?.description || page?.description,
        baseUrl: specApi?.baseUrl || llmResult?.baseUrl,
        version: specApi?.version || llmResult?.version,
        sourceType: specApi ? "openapi" : pageText ? "docs" : "html",
        endpoints,
        collections: deriveCollections(endpoints),
        generatedAt: new Date().toISOString(),
      };
    }

    if (!api.endpoints.length) {
      warnings.push(
        "No API endpoints were detected. The page may not be API documentation, or it renders its docs client-side."
      );
    }

    const files = {
      typescript: toTypeScriptClient(api),
      openapi: toOpenApiJson(api),
    };

    const stats = {
      total: api.endpoints.length,
      byMethod: countByMethod(api.endpoints),
      fromSpec: api.endpoints.filter((e) => e.source === "spec").length,
      fromHeuristic: api.endpoints.filter((e) => e.source === "heuristic").length,
      fromLlm: api.endpoints.filter((e) => e.source === "llm").length,
      collections: api.collections.length,
    };

    void aiEndpoints;

    return NextResponse.json({ api, files, stats, warnings }, { status: 200 });
  } catch (error) {
    console.error("API route discovery failed:", error);
    const message = error instanceof Error ? error.message : "Unknown error.";
    if (message.startsWith("HTTP error!")) {
      return NextResponse.json({ error: `Could not reach URL: ${url}. ${message}` }, { status: 400 });
    }
    return NextResponse.json({ error: `API discovery failed: ${message}` }, { status: 500 });
  }
}
