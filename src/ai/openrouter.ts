import { z } from "zod";

/**
 * Minimal OpenRouter client.
 *
 * OpenRouter exposes an OpenAI-compatible Chat Completions API. We call it
 * directly (no SDK) so the project can run entirely on OpenRouter's free
 * tier models. Every call validates the model output against a Zod schema
 * and falls back through a list of models if one fails or is rate limited.
 */

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const DEFAULT_MODEL = "nvidia/nemotron-3-super-120b-a12b:free";

export class OpenRouterError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "OpenRouterError";
  }
}

function getApiKey(): string {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw new OpenRouterError(
      "OPENROUTER_API_KEY is not set. Add it to your .env file."
    );
  }
  return key;
}

function getModels(explicit?: string): string[] {
  const primary = explicit || process.env.OPENROUTER_MODEL || DEFAULT_MODEL;
  const fallbacks = (process.env.OPENROUTER_FALLBACK_MODELS || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return Array.from(new Set([primary, ...fallbacks]));
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string; code?: number };
}

/**
 * Extracts JSON from a (possibly messy) model response.
 *
 * Reasoning models sometimes wrap JSON in prose/fences, emit trailing junk,
 * or get truncated by the token budget. This finds the first balanced
 * {...}/[...] block, and — if it was cut off — appends the missing closers
 * so a partial result can still be salvaged.
 */
function parseJsonLoose(raw: string): unknown {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const start = text.search(/[[{]/);
  if (start === -1) return JSON.parse(text);

  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  let end = text.length;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") {
      stack.pop();
      if (stack.length === 0) {
        end = i + 1;
        break;
      }
    }
  }

  let candidate = text.slice(start, end);

  if (stack.length > 0) {
    // Truncated: close any open strings/containers to salvage the JSON.
    if (inString) candidate += '"';
    for (let i = stack.length - 1; i >= 0; i--) {
      candidate += stack[i] === "{" ? "}" : "]";
    }
  }

  return JSON.parse(candidate);
}

async function chatOnce(
  model: string,
  messages: ChatMessage[],
  opts: { temperature: number; maxTokens: number; json: boolean; timeoutMs: number }
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getApiKey()}`,
        "Content-Type": "application/json",
        // OpenRouter attribution headers (optional but recommended).
        "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "https://scrapify.app",
        "X-Title": "Scrapify",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts.temperature,
        max_tokens: opts.maxTokens,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as
      | ChatCompletionResponse
      | null;

    if (!response.ok) {
      const detail = data?.error?.message || response.statusText;
      throw new OpenRouterError(`OpenRouter ${response.status}: ${detail}`, response.status);
    }

    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new OpenRouterError("OpenRouter returned an empty response.");
    return content;
  } catch (error) {
    if (error instanceof OpenRouterError) throw error;
    if ((error as Error)?.name === "AbortError") {
      throw new OpenRouterError(`OpenRouter request timed out for model ${model}.`);
    }
    throw new OpenRouterError(String((error as Error)?.message || error));
  } finally {
    clearTimeout(timer);
  }
}

export interface GenerateOptions {
  /** Override the primary model for this call. */
  model?: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

/**
 * Runs a prompt through OpenRouter and validates the JSON output against
 * `schema`. Tries each configured model until one yields valid output.
 */
export async function generateJson<S extends z.ZodTypeAny>(
  schema: S,
  prompt: string,
  options: GenerateOptions = {}
): Promise<z.infer<S>> {
  const messages: ChatMessage[] = [];
  if (options.system) messages.push({ role: "system", content: options.system });
  messages.push({ role: "user", content: prompt });

  const models = getModels(options.model);
  const errors: string[] = [];

  for (const model of models) {
    try {
      const raw = await chatOnce(model, messages, {
        temperature: options.temperature ?? 0.2,
        maxTokens: options.maxTokens ?? 8192,
        json: true,
        timeoutMs: options.timeoutMs ?? 90_000,
      });
      return schema.parse(parseJsonLoose(raw));
    } catch (error) {
      const message =
        error instanceof z.ZodError
          ? `schema validation failed: ${error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`
          : String((error as Error)?.message || error);
      errors.push(`${model} → ${message}`);
      console.warn(`[openrouter] ${model} failed: ${message}`);
    }
  }

  throw new OpenRouterError(
    `All OpenRouter models failed.\n${errors.join("\n")}`
  );
}

/** Runs a prompt through OpenRouter and returns plain text. */
export async function generateText(
  prompt: string,
  options: GenerateOptions = {}
): Promise<string> {
  const messages: ChatMessage[] = [];
  if (options.system) messages.push({ role: "system", content: options.system });
  messages.push({ role: "user", content: prompt });

  const models = getModels(options.model);
  const errors: string[] = [];

  for (const model of models) {
    try {
      return await chatOnce(model, messages, {
        temperature: options.temperature ?? 0.3,
        maxTokens: options.maxTokens ?? 2048,
        json: false,
        timeoutMs: options.timeoutMs ?? 60_000,
      });
    } catch (error) {
      const message = String((error as Error)?.message || error);
      errors.push(`${model} → ${message}`);
      console.warn(`[openrouter] ${model} failed: ${message}`);
    }
  }

  throw new OpenRouterError(`All OpenRouter models failed.\n${errors.join("\n")}`);
}
