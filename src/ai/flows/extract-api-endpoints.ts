import { generateText } from "@/ai/openrouter";
import {
  endpointId,
  normalizeMethod,
  type ApiEndpoint,
} from "@/lib/api-endpoints";

/**
 * Extracts API endpoints from documentation prose using an LLM (OpenRouter).
 * The final pass of the hybrid pipeline, after spec parsing and heuristic
 * scraping have already contributed candidates.
 *
 * Unlike a JSON-mode call — which free-tier reasoning models frequently
 * corrupt or truncate — the model is asked for a plain text list of
 * `METHOD /path` lines. This is parsed with a tolerant regex, so minor
 * formatting drift does not break extraction. Full parameter / body /
 * response detail comes from OpenAPI specs when one is available.
 */

export type ExtractApiEndpointsInput = {
  url: string;
  title: string;
  description?: string;
  pageText: string;
  candidates: string[];
  baseUrl?: string;
};

export interface ExtractApiEndpointsResult {
  endpoints: ApiEndpoint[];
  title?: string;
  description?: string;
  baseUrl?: string;
  version?: string;
}

const SYSTEM_PROMPT = `You are an expert API documentation analyst.
You list the exact HTTP API endpoints described by developer documentation.
Respond with the plain-text endpoint list only. Do not use JSON or markdown
tables, and do not explain your reasoning.

Rules:
- One endpoint per line: METHOD /path - short summary
- METHOD is one of GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS.
- Path must start with "/" and keep path parameters as {name} (e.g. /users/{id}).
- When the docs group endpoints, put a heading line before each group: ## Collection Name
- Only include endpoints present in the text. Never invent endpoints.`;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n\n…[truncated]`;
}

const LINE_RE =
  /^(?:[-*•]\s*)?(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\/[^\s`'"]*)\s*(?:[-–—:]\s*)?(.*)$/i;
const HEADING_RE = /^#{1,6}\s+(.+)$/;

export function parseEndpointList(text: string): ApiEndpoint[] {
  const endpoints: ApiEndpoint[] = [];
  const seen = new Set<string>();
  let collection = "";

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const heading = line.match(HEADING_RE);
    if (heading) {
      collection = heading[1].trim().replace(/[:#]+$/, "").trim();
      continue;
    }

    const match = line.match(LINE_RE);
    if (!match) continue;

    const method = normalizeMethod(match[1]);
    if (!method) continue;

    const path = match[2].replace(/[.,;]+$/, "").split("?")[0].split("#")[0];
    if (!path.startsWith("/") || path.length < 2) continue;

    const id = endpointId(method, path);
    if (seen.has(id)) continue;
    seen.add(id);

    const summary = match[3].replace(/[*_`]/g, "").trim() || undefined;
    endpoints.push({
      id,
      method,
      path,
      summary,
      tags: collection ? [collection] : [],
      parameters: [],
      responses: [],
      source: "llm",
      confidence: 0.7,
    });
  }

  return endpoints;
}

export async function extractApiEndpoints(
  input: ExtractApiEndpointsInput
): Promise<ExtractApiEndpointsResult> {
  const candidateList = input.candidates.slice(0, 80).join("\n");

  const prompt = `Page URL: ${input.url}
Page title: ${input.title}
${input.baseUrl ? `Detected base URL: ${input.baseUrl}` : ""}

Endpoint candidates already found by heuristics (may be incomplete or noisy):
${candidateList || "(none)"}

Documentation content:
---
${truncate(input.pageText, 7000)}
---

List every documented API endpoint now.`;

  const text = await generateText(prompt, {
    system: SYSTEM_PROMPT,
    temperature: 0.1,
    maxTokens: 2048,
    timeoutMs: 120_000,
  });

  return {
    endpoints: parseEndpointList(text),
  };
}
