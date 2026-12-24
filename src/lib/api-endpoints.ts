import { parse as parseYaml } from "yaml";

/**
 * API endpoint discovery + modelling.
 *
 * Three discovery strategies are merged (hybrid approach):
 *   1. "spec"      — an OpenAPI 3.x / Swagger 2.0 document, parsed exactly.
 *   2. "heuristic" — endpoint-looking strings scraped from HTML/JS.
 *   3. "llm"       — endpoints inferred by the model from docs prose.
 *
 * Self-contained: no dependency on other features.
 */

export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS";

export const HTTP_METHODS: HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];

export interface ApiParameter {
  name: string;
  in: "path" | "query" | "header" | "cookie" | "body";
  required: boolean;
  type?: string;
  description?: string;
  example?: string;
}

export interface ApiSchemaField {
  name: string;
  type: string;
  required?: boolean;
  description?: string;
}

export interface ApiRequestBody {
  contentType?: string;
  required?: boolean;
  fields: ApiSchemaField[];
}

export interface ApiResponse {
  status: number;
  description?: string;
  fields: ApiSchemaField[];
}

export type EndpointSource = "spec" | "heuristic" | "llm";

export interface ApiEndpoint {
  id: string;
  method: HttpMethod;
  path: string;
  summary?: string;
  description?: string;
  tags: string[];
  auth?: string;
  parameters: ApiParameter[];
  requestBody?: ApiRequestBody;
  responses?: ApiResponse[];
  source: EndpointSource;
  confidence: number;
}

export interface ApiInterface {
  url: string;
  title: string;
  description?: string;
  baseUrl?: string;
  version?: string;
  sourceType: "openapi" | "docs" | "html";
  endpoints: ApiEndpoint[];
  collections: string[];
  generatedAt: string;
}

export interface ApiRoutesHistoryItem extends ApiInterface {
  id: string;
}

/* ────────────────────────── helpers ────────────────────────── */

export function endpointId(method: string, path: string): string {
  return `${method.toUpperCase()} ${path}`.toLowerCase().replace(/\s+/g, " ").trim();
}

export function normalizeMethod(method: string): HttpMethod | null {
  const m = method.trim().toUpperCase();
  return (HTTP_METHODS as string[]).includes(m) ? (m as HttpMethod) : null;
}

const SOURCE_RANK: Record<EndpointSource, number> = {
  spec: 3,
  llm: 2,
  heuristic: 1,
};

function collectionFor(endpoint: ApiEndpoint): string {
  if (endpoint.tags.length > 0) return endpoint.tags[0];
  const seg = endpoint.path.replace(/^\/+/, "").split("/")[0];
  if (!seg || seg.startsWith("{")) return "General";
  return seg.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function deriveCollections(endpoints: ApiEndpoint[]): string[] {
  const set = new Set<string>();
  endpoints.forEach((e) => set.add(collectionFor(e)));
  return Array.from(set).sort();
}

/** Merges duplicate METHOD+path endpoints, preferring higher-quality sources. */
export function dedupeEndpoints(endpoints: ApiEndpoint[]): ApiEndpoint[] {
  const map = new Map<string, ApiEndpoint>();
  for (const ep of endpoints) {
    const key = endpointId(ep.method, ep.path);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, ep);
      continue;
    }
    const preferred = SOURCE_RANK[ep.source] >= SOURCE_RANK[existing.source] ? ep : existing;
    const other = preferred === ep ? existing : ep;
    map.set(key, {
      ...preferred,
      summary: preferred.summary || other.summary,
      description: preferred.description || other.description,
      auth: preferred.auth || other.auth,
      tags: Array.from(new Set([...preferred.tags, ...other.tags])),
      parameters: preferred.parameters.length >= other.parameters.length
        ? preferred.parameters
        : other.parameters,
      requestBody: preferred.requestBody ?? other.requestBody,
      responses: preferred.responses?.length ? preferred.responses : other.responses,
      confidence: Math.max(preferred.confidence, other.confidence),
    });
  }
  return Array.from(map.values()).sort((a, b) => a.path.localeCompare(b.path));
}

export function isLikelySpecUrl(url: string): boolean {
  try {
    const { pathname, search } = new URL(url);
    const target = `${pathname}${search}`.toLowerCase();
    const hasSpecName = /(openapi|swagger|api-?docs?|api-?spec|redoc)/.test(target);
    const isDataFile = /\.(json|ya?ml)(\?.*)?$/.test(target);
    return hasSpecName && isDataFile;
  } catch {
    return false;
  }
}

export function looksLikeSpecContent(text: string): boolean {
  const head = text.slice(0, 4000);
  if (/^\s*\{/.test(head)) return /"(openapi|swagger)"\s*:/.test(head);
  return /^\s*(openapi|swagger)\s*:/m.test(head);
}

/* ────────────────────── OpenAPI / Swagger parser ────────────────────── */

type Json = Record<string, any>;

function resolveRef(ref: string, spec: Json): Json | null {
  if (!ref.startsWith("#/")) return null;
  return ref
    .slice(2)
    .split("/")
    .reduce<any>((node, part) => (node ? node[part.replace(/~1/g, "/").replace(/~0/g, "~")] : null), spec) || null;
}

function describeType(schema: Json | undefined, spec: Json, depth = 0): string {
  if (!schema || depth > 6) return "unknown";
  if (schema.$ref) {
    const name = String(schema.$ref).split("/").pop() || "object";
    return name;
  }
  if (schema.allOf) {
    return schema.allOf
      .map((s: Json) => describeType(s, spec, depth + 1))
      .filter((t: string) => t !== "unknown")
      .join(" & ") || "object";
  }
  if (schema.oneOf || schema.anyOf) {
    const list = schema.oneOf || schema.anyOf;
    return list.map((s: Json) => describeType(s, spec, depth + 1)).join(" | ");
  }
  if (schema.enum) {
    return schema.enum.map((v: unknown) => JSON.stringify(v)).join(" | ");
  }
  const type = schema.type;
  if (type === "array") {
    return `${describeType(schema.items, spec, depth + 1)}[]`;
  }
  if (type === "object" || schema.properties) {
    return "object";
  }
  if (type) return schema.format ? `${type}(${schema.format})` : type;
  if (schema.properties) return "object";
  return "unknown";
}

function schemaToFields(
  schema: Json | undefined,
  spec: Json,
  depth = 0,
  seen = new Set<string>()
): ApiSchemaField[] {
  if (!schema || depth > 4) return [];
  if (schema.$ref) {
    if (seen.has(schema.$ref) || seen.size > 40) return [];
    const resolved = resolveRef(schema.$ref, spec);
    if (!resolved) return [];
    return schemaToFields(resolved, spec, depth + 1, new Set([...seen, schema.$ref]));
  }
  if (schema.allOf) {
    return schema.allOf.flatMap((s: Json) => schemaToFields(s, spec, depth + 1, seen));
  }
  const props = schema.properties;
  if (!props) return [];
  const required: string[] = schema.required || [];
  return Object.entries<Json>(props).map(([name, prop]) => ({
    name,
    type: describeType(prop, spec, depth + 1),
    required: required.includes(name),
    description: prop?.description,
  }));
}

function extractAuth(operation: Json, spec: Json): string | undefined {
  const security = operation.security ?? spec.security;
  if (!Array.isArray(security) || security.length === 0) return undefined;
  const schemes = spec.components?.securitySchemes || spec.securityDefinitions || {};
  const names = Object.keys(security[0] || {});
  if (names.length === 0) return "none";
  const details = names.map((n) => {
    const scheme = schemes[n];
    if (!scheme) return n;
    return scheme.type === "apiKey"
      ? `${n} (apiKey${scheme.in ? `; ${scheme.in}` : ""}${scheme.name ? `; ${scheme.name}` : ""})`
      : scheme.type === "http"
        ? `${n} (${scheme.scheme || "http"})`
        : `${n} (${scheme.type || "auth"})`;
  });
  return details.join(", ");
}

function bodyFromOas3(requestBody: Json | undefined, spec: Json): ApiRequestBody | undefined {
  if (!requestBody) return undefined;
  const rb = requestBody.$ref ? resolveRef(requestBody.$ref, spec) : requestBody;
  if (!rb) return undefined;
  const content = rb.content || {};
  const contentType = content["application/json"]
    ? "application/json"
    : Object.keys(content)[0];
  const schema = contentType ? content[contentType]?.schema : undefined;
  return {
    contentType,
    required: Boolean(rb.required),
    fields: schemaToFields(schema, spec),
  };
}

function bodyFromSwagger2(parameters: Json[], spec: Json): ApiRequestBody | undefined {
  const bodyParam = parameters.find((p) => p.in === "body");
  if (!bodyParam) return undefined;
  return {
    contentType: bodyParam.consumes?.[0] || "application/json",
    required: Boolean(bodyParam.required),
    fields: schemaToFields(bodyParam.schema, spec),
  };
}

function responsesFrom(content: Json, spec: Json, oas3: boolean): ApiResponse[] {
  return Object.entries<Json>(content).map(([status, raw]) => {
    const response = raw.$ref ? resolveRef(raw.$ref, spec) || raw : raw;
    let schema: Json | undefined;
    if (oas3) {
      schema = response.content?.["application/json"]?.schema;
    } else {
      schema = response.schema;
    }
    const numeric = Number(status);
    return {
      status: Number.isFinite(numeric) ? numeric : 200,
      description: typeof response.description === "string" ? response.description : undefined,
      fields: schemaToFields(schema, spec),
    };
  });
}

function paramsFrom(raw: Json[], spec: Json, oas3: boolean): ApiParameter[] {
  return raw
    .filter((p) => p.in !== "body")
    .map((p) => {
      const param = p.$ref ? resolveRef(p.$ref, spec) || p : p;
      const schema = oas3 ? param.schema : param;
      return {
        name: param.name,
        in: param.in,
        required: Boolean(param.required || param.in === "path"),
        type: describeType(schema, spec),
        description: param.description,
        example:
          param.example ??
          schema?.example ??
          (Array.isArray(schema?.enum) ? schema.enum[0] : undefined),
      } as ApiParameter;
    });
}

export function parseSpec(text: string, sourceUrl: string): ApiInterface {
  const spec = (looksLikeSpecContent(text) && !text.trim().startsWith("{")
    ? parseYaml(text)
    : JSON.parse(text)) as Json;

  const oas3 = typeof spec.openapi === "string";
  const version = oas3 ? spec.openapi : spec.swagger;

  let baseUrl = "";
  if (oas3) {
    baseUrl = spec.servers?.[0]?.url || "";
  } else if (spec.host) {
    const scheme = spec.schemes?.[0] || "https";
    baseUrl = `${scheme}://${spec.host}${spec.basePath || ""}`;
  }
  if (baseUrl && !/^https?:\/\//.test(baseUrl)) {
    try {
      baseUrl = new URL(baseUrl, sourceUrl).href;
    } catch {
      // Keep as-is.
    }
  }

  const globalParams = (spec.paths && undefined) || [];
  const endpoints: ApiEndpoint[] = [];

  for (const [path, pathItemRaw] of Object.entries<Json>(spec.paths || {})) {
    const pathItem = pathItemRaw.$ref ? resolveRef(pathItemRaw.$ref, spec) || pathItemRaw : pathItemRaw;
    const pathLevelParams = (pathItem.parameters || []) as Json[];

    for (const [methodRaw, operationRaw] of Object.entries<Json>(pathItem)) {
      const method = normalizeMethod(methodRaw);
      if (!method) continue;
      const operation = operationRaw as Json;

      const rawParams = [...pathLevelParams, ...((operation.parameters || []) as Json[])];
      const parameters = paramsFrom(rawParams, spec, oas3);
      const requestBody = oas3
        ? bodyFromOas3(operation.requestBody, spec)
        : bodyFromSwagger2(rawParams, spec);

      endpoints.push({
        id: endpointId(method, path),
        method,
        path,
        summary: operation.summary,
        description: operation.description,
        tags: Array.isArray(operation.tags) && operation.tags.length ? operation.tags : [],
        auth: extractAuth(operation, spec),
        parameters,
        requestBody,
        responses: responsesFrom(operation.responses || {}, spec, oas3),
        source: "spec",
        confidence: 1,
      });
    }
  }
  void globalParams;

  const endpoints_ = dedupeEndpoints(endpoints);

  return {
    url: sourceUrl,
    title: spec.info?.title || "API",
    description: spec.info?.description,
    baseUrl: baseUrl || undefined,
    version: spec.info?.version || (version ? String(version) : undefined),
    sourceType: "openapi",
    endpoints: endpoints_,
    collections: deriveCollections(endpoints_),
    generatedAt: new Date().toISOString(),
  };
}

/* ────────────────────── HTML heuristics ────────────────────── */

/** Finds links to an OpenAPI/Swagger document inside a docs page. */
export function detectSpecLinks(html: string, baseUrl: string): string[] {
  const found = new Set<string>();
  const hrefRe = /(?:href|src|content)\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRe.exec(html))) {
    const candidate = match[1];
    if (!/(openapi|swagger|api-?docs?|api-?spec)\.(json|ya?ml)/i.test(candidate)) continue;
    // Ignore obvious schema.org / json-ld references.
    if (/schema\.org|json-ld/i.test(candidate)) continue;
    try {
      found.add(new URL(candidate, baseUrl).href);
    } catch {
      // Skip malformed.
    }
  }
  return Array.from(found);
}

/** Scrapes endpoint-looking strings from docs HTML and inline scripts. */
export function extractEndpointCandidates(
  html: string,
  baseUrl: string,
  jsText = ""
): ApiEndpoint[] {
  const text = `${html}\n${jsText}`;
  const results = new Map<string, ApiEndpoint>();

  const add = (method: HttpMethod | null, raw: string) => {
    if (!method || !raw) return;
    let path = raw.trim();
    if (/^https?:\/\//i.test(path)) {
      try {
        path = new URL(path).pathname;
      } catch {
        return;
      }
    }
    path = path.split("?")[0].split("#")[0];
    if (!path.startsWith("/") || path.length < 2 || path === "/") return;
    if (/\.(png|jpg|jpeg|gif|svg|css|js|woff2?|ico|html?)$/i.test(path)) return;
    const id = endpointId(method, path);
    if (!results.has(id)) {
      results.set(id, {
        id,
        method,
        path,
        tags: [],
        parameters: [],
        source: "heuristic",
        confidence: 0.4,
      });
    }
  };

  let match: RegExpExecArray | null;

  // 1) "GET /path" style.
  const methodRe =
    /\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b[\s"'`:=,()]*["'`]?(\/[A-Za-z0-9_\-./{}:]+)/gi;
  while ((match = methodRe.exec(text)) && results.size < 120) {
    add(normalizeMethod(match[1]), match[2]);
  }

  // 2) fetch("https://host/path", { method: "POST" })
  const fetchRe = /fetch\(\s*(["'`])([^"'`]+)\1([\s\S]{0,240}?)\)/gi;
  while ((match = fetchRe.exec(text)) && results.size < 120) {
    const methodHint = match[3].match(/method\s*:\s*["'`]([A-Za-z]+)["'`]/i);
    add(normalizeMethod(methodHint?.[1] || "GET"), match[2]);
  }

  // 3) axios.get("/path") / api.post("/path") / client.delete(...)
  const clientRe = /\.(get|post|put|patch|delete)\(\s*(["'`])([^"'`]+)\2/gi;
  while ((match = clientRe.exec(text)) && results.size < 120) {
    add(normalizeMethod(match[1]), match[3]);
  }

  void baseUrl;
  return Array.from(results.values());
}

export function countByMethod(endpoints: ApiEndpoint[]): Record<HttpMethod, number> {
  const counts = {} as Record<HttpMethod, number>;
  HTTP_METHODS.forEach((m) => (counts[m] = 0));
  endpoints.forEach((e) => (counts[e.method] += 1));
  return counts;
}
