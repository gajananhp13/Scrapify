"use client";

import { useMemo, useState } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  asPrompt,
  countMarkdownWords,
  estimateTokens,
  formatMarkdown,
  markdownFilename,
  DEFAULT_FORMAT_SETTINGS,
  type FormatSettings,
  type PageData,
} from "@/lib/markdown-format";
import {
  Check,
  Copy,
  Download,
  FileText,
  Sparkles,
  Eye,
  Code2,
  Columns2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface MarkdownResult {
  pageData: PageData;
  markdown: string;
  tokens: number;
  words: number;
  chars: number;
}

const TOGGLES: { key: keyof FormatSettings; label: string }[] = [
  { key: "includeImages", label: "Images" },
  { key: "includeLinks", label: "Links" },
  { key: "includePageInfo", label: "Page info" },
  { key: "includeMap", label: "Map" },
  { key: "includeSourceUrl", label: "Source" },
];

type View = "split" | "markdown" | "preview";

export function MarkdownResultDisplay({ result }: { result: MarkdownResult }) {
  const { toast } = useToast();
  const [format, setFormat] = useState<FormatSettings>(DEFAULT_FORMAT_SETTINGS);
  const [view, setView] = useState<View>("split");
  const [copied, setCopied] = useState<"md" | "prompt" | null>(null);

  // Re-format locally so toggles are instant (no refetch) — same logic as MD-This-Page.
  const markdown = useMemo(
    () => formatMarkdown(result.pageData, format),
    [result.pageData, format]
  );
  const tokens = useMemo(() => estimateTokens(markdown), [markdown]);
  const words = useMemo(() => countMarkdownWords(markdown), [markdown]);

  const previewHtml = useMemo(() => {
    try {
      const raw = marked.parse(markdown, { async: false }) as string;
      return DOMPurify.sanitize(raw);
    } catch {
      return "";
    }
  }, [markdown]);

  const copyText = async (text: string, kind: "md" | "prompt") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1500);
      toast({
        title: kind === "prompt" ? "Copied as prompt" : "Markdown copied",
        description:
          kind === "prompt"
            ? "Wrapped in a ```markdown fence for LLM chats."
            : `${words.toLocaleString()} words · ~${tokens.toLocaleString()} tokens`,
      });
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Couldn't copy",
        description: String(e?.message || e),
      });
    }
  };

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = markdownFilename(result.pageData.title || "");
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast({ title: `Saved ${a.download}` });
  };

  const toggle = (key: keyof FormatSettings) =>
    setFormat((f) => ({ ...f, [key]: !f[key] }));

  let hostname = result.pageData.url;
  try { hostname = new URL(result.pageData.url).hostname; } catch {}

  return (
    <div className="surface-raised overflow-hidden">
      {/* Header */}
      <div className="border-b px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="icon-tile h-10 w-10">
              <FileText className="h-[18px] w-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold text-foreground">
                  {result.pageData.title || "Untitled page"}
                </h2>
                <span className="badge-primary">Markdown</span>
              </div>
              <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                {hostname}
                {result.pageData.author && <span className="font-sans"> · by {result.pageData.author}</span>}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => copyText(markdown, "md")}>
              {copied === "md" ? <Check /> : <Copy />}
              Copy Markdown
            </Button>
            <Button size="sm" variant="outline" onClick={() => copyText(asPrompt(markdown), "prompt")}>
              {copied === "prompt" ? <Check /> : <Sparkles />}
              Copy as prompt
            </Button>
            <Button size="sm" variant="outline" onClick={handleDownload} aria-label="Download .md file">
              <Download />
              .md
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          {[
            { label: "Tokens (est.)", value: tokens },
            { label: "Words", value: words },
            { label: "Characters", value: markdown.length },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border bg-background px-3.5 py-3">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className="mt-1 block text-xl font-semibold tabular-nums text-foreground">{s.value.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b bg-muted/30 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">Include</span>
          {TOGGLES.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => toggle(key)}
              aria-pressed={!!format[key]}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                format[key]
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              {format[key] && <Check className="h-3 w-3" />}
              {label}
            </button>
          ))}
        </div>
        <div className="inline-flex w-fit rounded-lg border bg-background p-0.5" role="radiogroup" aria-label="View mode">
          {(
            [
              { id: "split", icon: Columns2, label: "Split" },
              { id: "markdown", icon: Code2, label: "Source" },
              { id: "preview", icon: Eye, label: "Preview" },
            ] as { id: View; icon: React.ElementType; label: string }[]
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              role="radio"
              aria-checked={view === id}
              onClick={() => setView(id)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                view === id ? "bg-muted text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className={cn("grid", view === "split" ? "md:grid-cols-2" : "grid-cols-1")}>
        {(view === "split" || view === "markdown") && (
          <div className={cn("min-w-0", view === "split" && "border-b md:border-b-0 md:border-r")}>
            <p className="border-b px-5 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
              Source
            </p>
            <textarea
              readOnly
              value={markdown}
              spellCheck={false}
              aria-label="Markdown source"
              className="h-[520px] w-full resize-none bg-muted/20 p-5 font-mono text-[12.5px] leading-relaxed text-foreground/90 outline-none"
            />
          </div>
        )}
        {(view === "split" || view === "preview") && (
          <div className="min-w-0">
            <p className="border-b px-5 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
              Preview
            </p>
            <div className="h-[520px] overflow-y-auto px-6 py-5">
              <article
                dangerouslySetInnerHTML={{ __html: previewHtml }}
                className={cn("prose prose-sm max-w-none", view === "preview" && "mx-auto max-w-3xl")}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
