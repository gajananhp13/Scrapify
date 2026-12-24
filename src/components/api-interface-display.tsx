"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  HTTP_METHODS,
  type ApiEndpoint,
  type ApiInterface,
  type HttpMethod,
} from "@/lib/api-endpoints";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Download,
  Route,
  Server,
  FileCode2,
  FileJson,
  Layers,
  Search,
  Lock,
  Inbox,
} from "lucide-react";

export interface ApiRoutesResult {
  api: ApiInterface;
  files: { typescript: string; openapi: string };
  stats: {
    total: number;
    byMethod: Record<HttpMethod, number>;
    fromSpec: number;
    fromHeuristic: number;
    fromLlm: number;
    collections: number;
  };
  warnings: string[];
}

/** Tailwind classes per HTTP method — readable in both themes. */
const METHOD_STYLES: Record<HttpMethod, string> = {
  GET: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400",
  POST: "bg-blue-500/10 text-blue-700 ring-blue-500/25 dark:text-blue-400",
  PUT: "bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400",
  PATCH: "bg-violet-500/10 text-violet-700 ring-violet-500/25 dark:text-violet-400",
  DELETE: "bg-red-500/10 text-red-700 ring-red-500/25 dark:text-red-400",
  HEAD: "bg-zinc-500/10 text-zinc-600 ring-zinc-500/25 dark:text-zinc-400",
  OPTIONS: "bg-zinc-500/10 text-zinc-600 ring-zinc-500/25 dark:text-zinc-400",
};

const SOURCE_LABEL: Record<ApiEndpoint["source"], string> = {
  spec: "Spec",
  llm: "AI",
  heuristic: "Heuristic",
};

type Tab = "endpoints" | "typescript" | "openapi" | "json";

function MethodBadge({ method, className }: { method: HttpMethod; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-[60px] shrink-0 items-center justify-center rounded-md px-2 py-1 font-mono text-[11px] font-semibold ring-1 ring-inset",
        METHOD_STYLES[method],
        className
      )}
    >
      {method}
    </span>
  );
}

function FieldRow({ name, type, extra, required, description }: {
  name: string; type?: string; extra?: string; required?: boolean; description?: string;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-1.5 text-xs sm:grid-cols-[180px_1fr]">
      <div className="flex min-w-0 items-baseline gap-2 font-mono">
        <span className="truncate text-foreground">{name}</span>
        {required && <span className="text-[10px] font-sans font-medium text-destructive">required</span>}
      </div>
      <div className="flex min-w-0 items-baseline gap-2">
        {type && <span className="font-mono text-primary/90">{type}</span>}
        {extra && <span className="rounded bg-muted px-1 text-[10px] text-muted-foreground">{extra}</span>}
        {description && <span className="hidden truncate text-muted-foreground sm:inline">{description}</span>}
      </div>
    </div>
  );
}

function DetailBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">{title}</p>
      <div className="divide-y rounded-md border bg-background px-3">{children}</div>
    </div>
  );
}

function EndpointCard({
  endpoint,
  expanded,
  onToggle,
}: {
  endpoint: ApiEndpoint;
  expanded: boolean;
  onToggle: () => void;
}) {
  const hasDetails =
    endpoint.parameters.length > 0 ||
    Boolean(endpoint.requestBody?.fields.length) ||
    Boolean(endpoint.responses?.some((r) => r.fields.length));

  return (
    <div className={cn("transition-colors", expanded && "bg-muted/30")}>
      <button
        type="button"
        onClick={onToggle}
        disabled={!hasDetails}
        aria-expanded={hasDetails ? expanded : undefined}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors enabled:hover:bg-muted/40"
      >
        <MethodBadge method={endpoint.method} />
        <div className="min-w-0 flex-1">
          <code className="block truncate font-mono text-sm text-foreground">{endpoint.path}</code>
          {(endpoint.summary || endpoint.description) && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{endpoint.summary || endpoint.description}</p>
          )}
        </div>
        {endpoint.auth && <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Requires auth" />}
        <span
          className="hidden shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline"
          title={`Source: ${endpoint.source} · confidence ${Math.round(endpoint.confidence * 100)}%`}
        >
          {SOURCE_LABEL[endpoint.source]}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-180",
            !hasDetails && "invisible"
          )}
        />
      </button>

      {expanded && hasDetails && (
        <div className="space-y-4 px-4 pb-4 sm:pl-[92px]">
          {endpoint.auth && (
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Auth:</span> {endpoint.auth}
            </p>
          )}

          {endpoint.parameters.length > 0 && (
            <DetailBlock title="Parameters">
              {endpoint.parameters.map((p, i) => (
                <FieldRow
                  key={`${p.name}-${i}`}
                  name={p.name}
                  type={p.type}
                  extra={p.in}
                  required={p.required}
                  description={p.description}
                />
              ))}
            </DetailBlock>
          )}

          {endpoint.requestBody && endpoint.requestBody.fields.length > 0 && (
            <DetailBlock title={`Request body · ${endpoint.requestBody.contentType || "application/json"}`}>
              {endpoint.requestBody.fields.map((f, i) => (
                <FieldRow key={`${f.name}-${i}`} name={f.name} type={f.type} required={f.required} />
              ))}
            </DetailBlock>
          )}

          {endpoint.responses
            ?.filter((r) => r.fields.length > 0)
            .slice(0, 2)
            .map((r, i) => (
              <DetailBlock key={i} title={`Response ${r.status}${r.description ? ` · ${r.description}` : ""}`}>
                {r.fields.map((f, j) => (
                  <FieldRow key={`${f.name}-${j}`} name={f.name} type={f.type} />
                ))}
              </DetailBlock>
            ))}
        </div>
      )}
    </div>
  );
}

function CodePanel({ content, language, filename }: { content: string; language: string; filename: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      toast({ title: "Copied", description: `${filename} copied to clipboard.` });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Couldn't copy", description: String(e?.message || e) });
    }
  };

  const download = () => {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast({ title: `Saved ${filename}` });
  };

  return (
    <div className="p-5 sm:p-6">
      <div className="overflow-hidden rounded-lg border border-[hsl(var(--code-border))] bg-[hsl(var(--code-bg))]">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2">
          <div className="flex min-w-0 items-center gap-2 text-xs text-white/55">
            <FileCode2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-mono">{filename}</span>
            <span className="hidden text-white/30 sm:inline">· {language}</span>
          </div>
          <div className="flex gap-1">
            <button
              onClick={copy}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors hover:bg-white/10",
                copied ? "text-emerald-300" : "text-white/60 hover:text-white"
              )}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              onClick={download}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          </div>
        </div>
        <pre className="max-h-[560px] overflow-auto p-4 font-mono text-[12.5px] leading-relaxed text-white/85">
          <code>{content}</code>
        </pre>
      </div>
    </div>
  );
}

export function ApiInterfaceDisplay({ result }: { result: ApiRoutesResult }) {
  const { api, files, stats, warnings } = result;
  const [tab, setTab] = useState<Tab>("endpoints");
  const [query, setQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<HttpMethod | "ALL">("ALL");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return api.endpoints.filter((e) => {
      if (methodFilter !== "ALL" && e.method !== methodFilter) return false;
      if (!q) return true;
      return (
        e.path.toLowerCase().includes(q) ||
        e.method.toLowerCase().includes(q) ||
        (e.summary || "").toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [api.endpoints, query, methodFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, ApiEndpoint[]>();
    for (const ep of filtered) {
      const key = ep.tags[0] || "General";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ep);
    }
    return map;
  }, [filtered]);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: "endpoints", label: "Endpoints", icon: Route },
    { id: "typescript", label: "TypeScript", icon: FileCode2 },
    { id: "openapi", label: "OpenAPI", icon: Server },
    { id: "json", label: "Raw JSON", icon: FileJson },
  ];

  const STATS = [
    { label: "Endpoints", value: stats.total },
    { label: "Collections", value: stats.collections },
    { label: "From spec", value: stats.fromSpec },
    { label: "AI-inferred", value: stats.fromLlm },
    { label: "Heuristic", value: stats.fromHeuristic },
  ];

  return (
    <div className="surface-raised overflow-hidden">
      {/* Header */}
      <div className="border-b px-5 py-5 sm:px-6">
        <div className="flex items-start gap-3.5">
          <div className="icon-tile h-10 w-10">
            <Server className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-foreground">{api.title || "Discovered API"}</h2>
              {api.version && <span className="badge-primary">v{api.version}</span>}
              <span className="rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {api.sourceType}
              </span>
            </div>
            <p className="mt-1 truncate font-mono text-xs text-muted-foreground">{api.baseUrl || api.url}</p>
            {api.description && (
              <p className="mt-2 line-clamp-2 max-w-3xl text-sm text-muted-foreground">{api.description}</p>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {STATS.map((s) => (
            <div key={s.label} className="rounded-lg border bg-background px-3.5 py-3">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className="mt-1 block text-xl font-semibold tabular-nums text-foreground">{s.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="overflow-x-auto border-b px-3 sm:px-4" role="tablist">
        <div className="flex min-w-max gap-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "relative flex items-center gap-2 px-3 py-3 text-sm font-medium transition-colors",
                tab === id ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {tab === id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary" />}
            </button>
          ))}
        </div>
      </div>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="space-y-1.5 border-b bg-warning/[0.06] px-5 py-3 sm:px-6">
          {warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-foreground/80">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Body */}
      {tab === "endpoints" && (
        <div className="p-5 sm:p-6">
          {api.endpoints.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-14 text-center">
              <Inbox className="h-5 w-5 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">No endpoints were detected on this page.</p>
            </div>
          ) : (
            <>
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter by path, method, summary or tag…"
                    className="h-9 w-full rounded-md border bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground/70 focus:border-primary/50 focus:outline-none focus:ring-4 focus:ring-primary/10"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  <button
                    onClick={() => setMethodFilter("ALL")}
                    className={cn(
                      "rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors",
                      methodFilter === "ALL" ? "border-foreground/30 bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    ALL <span className="opacity-60">{stats.total}</span>
                  </button>
                  {HTTP_METHODS.filter((m) => stats.byMethod[m] > 0).map((m) => (
                    <button
                      key={m}
                      onClick={() => setMethodFilter(m)}
                      className={cn(
                        "rounded-md px-2.5 py-1.5 font-mono text-[11px] font-semibold ring-1 ring-inset transition-colors",
                        methodFilter === m ? METHOD_STYLES[m] : "text-muted-foreground ring-border hover:text-foreground"
                      )}
                    >
                      {m} <span className="opacity-60">{stats.byMethod[m]}</span>
                    </button>
                  ))}
                </div>
              </div>

              {filtered.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">No endpoints match your filters.</p>
              ) : (
                <div className="space-y-6">
                  {Array.from(grouped.entries()).map(([collection, endpoints]) => (
                    <section key={collection}>
                      <div className="mb-2 flex items-center gap-2">
                        <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                        <h3 className="text-sm font-semibold text-foreground">{collection}</h3>
                        <span className="rounded bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">
                          {endpoints.length}
                        </span>
                      </div>
                      <div className="divide-y overflow-hidden rounded-lg border">
                        {endpoints.map((ep) => (
                          <EndpointCard
                            key={ep.id}
                            endpoint={ep}
                            expanded={expanded.has(ep.id)}
                            onToggle={() => toggle(ep.id)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === "typescript" && <CodePanel content={files.typescript} language="TypeScript client" filename="api-client.ts" />}
      {tab === "openapi" && <CodePanel content={files.openapi} language="OpenAPI 3.0" filename="openapi.json" />}
      {tab === "json" && (
        <CodePanel content={JSON.stringify({ api, stats }, null, 2)} language="Raw discovery JSON" filename="api-routes.json" />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground sm:px-6">
        <span>Detected via spec parsing, heuristics and AI inference.</span>
        <span className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setTab("typescript")}>
            <FileCode2 className="!size-3.5" />
            View client
          </Button>
        </span>
      </div>
    </div>
  );
}
