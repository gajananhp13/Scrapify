"use client";

import { useMemo, useState } from "react";
import type { ScrapedData, ScrapedLink, ScrapedImage, ScrapedVideo, ScrapedModel, ScrapedDataTable } from "@/lib/types";
import { ModelPreview, canPreviewModel } from "./model-preview";
import { SketchfabDownload } from "./sketchfab-download";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { JsonViewer } from "./json-viewer";
import { downloadJson, downloadCsv, downloadImagesAsZip, downloadTableAsXlsx, cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import {
  Download, ExternalLink, FileJson, FileText, Loader2, FileSpreadsheet,
  Heading, Type, LinkIcon, ImageIcon, TableIcon, Sparkles, Calendar, Globe,
  ChevronDown, Archive, Braces, LayoutGrid, Search, Inbox, Video, Copy, Box,
} from "lucide-react";

const sanitize = (name: string) => name.replace(/[^a-z0-9_\-]/gi, "_").toLowerCase();

/* ── Small building blocks ────────────────────── */
function PanelEmpty({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-14 text-center">
      <Inbox className="h-5 w-5 text-muted-foreground" />
      <p className="mt-3 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 border-b px-5 py-3.5 last:border-0 sm:grid-cols-[140px_1fr] sm:gap-4">
      <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">{label}</dt>
      <dd className="min-w-0 break-words text-sm leading-relaxed text-foreground">{value}</dd>
    </div>
  );
}

function FilterInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-md border bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground/70 focus:border-primary/50 focus:outline-none focus:ring-4 focus:ring-primary/10"
      />
    </div>
  );
}

function HeadingGroup({ level, texts }: { level: string; texts: string[] }) {
  const [open, setOpen] = useState(level === "h1" || level === "h2");
  if (!texts.length) return null;

  return (
    <div className="overflow-hidden rounded-lg border">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-muted/50"
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex h-6 w-8 items-center justify-center rounded bg-muted font-mono text-[11px] font-semibold text-foreground">
            {level.toUpperCase()}
          </span>
          <span className="text-sm text-muted-foreground">
            {texts.length} heading{texts.length === 1 ? "" : "s"}
          </span>
        </div>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform duration-200", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <ul className="divide-y border-t">
              {texts.map((t, i) => (
                <li key={i} className="px-4 py-2.5 text-sm leading-relaxed text-foreground">
                  {t}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Tab panels ───────────────────────────────── */
function OverviewPanel({ data }: { data: ScrapedData }) {
  const totalHeadings = Object.values(data.headings).flat().length;
  return (
    <div className="space-y-6">
      {data.aiSummary && (
        <section className="rounded-lg border border-primary/20 bg-primary/[0.04] p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">AI summary</h3>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-foreground/80">{data.aiSummary}</p>
        </section>
      )}

      <section>
        <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">Page metadata</h3>
        <dl className="overflow-hidden rounded-lg border">
          <InfoRow
            label="URL"
            value={
              <a
                href={data.url}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all font-mono text-xs text-primary underline-offset-4 hover:underline"
              >
                {data.url}
              </a>
            }
          />
          {data.meta.description && <InfoRow label="Description" value={data.meta.description} />}
          {data.meta.keywords && (
            <InfoRow
              label="Keywords"
              value={
                <div className="flex flex-wrap gap-1.5">
                  {data.meta.keywords.split(",").slice(0, 12).map((kw, i) => (
                    <span key={i} className="rounded-md border bg-muted/50 px-2 py-0.5 text-xs text-foreground/80">
                      {kw.trim()}
                    </span>
                  ))}
                </div>
              }
            />
          )}
          {data.aiContentType && <InfoRow label="Content type" value={data.aiContentType} />}
          <InfoRow label="Scraped at" value={new Date(data.scrapedAt).toLocaleString()} />
        </dl>
      </section>

      <section>
        <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">
          Heading outline <span className="ml-1 text-muted-foreground/70">({totalHeadings})</span>
        </h3>
        {totalHeadings === 0 ? (
          <PanelEmpty label="No headings found on this page." />
        ) : (
          <div className="space-y-2">
            {(["h1", "h2", "h3", "h4", "h5", "h6"] as const).map((level) =>
              data.headings[level]?.length > 0 ? (
                <HeadingGroup key={level} level={level} texts={data.headings[level]} />
              ) : null
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function ParagraphsPanel({ data }: { data: ScrapedData }) {
  const [q, setQ] = useState("");
  const items = useMemo(
    () => (q ? data.paragraphs.filter((p) => p.toLowerCase().includes(q.toLowerCase())) : data.paragraphs),
    [q, data.paragraphs]
  );
  if (data.paragraphs.length === 0) return <PanelEmpty label="No paragraphs found." />;
  return (
    <div className="space-y-4">
      <FilterInput value={q} onChange={setQ} placeholder={`Search ${data.paragraphs.length} paragraphs…`} />
      <ScrollArea className="h-[480px] pr-3">
        <ol className="space-y-3">
          {items.map((p, i) => (
            <li key={i} className="flex gap-4 rounded-lg border bg-background px-4 py-3">
              <span className="w-6 shrink-0 pt-0.5 text-right font-mono text-[11px] text-muted-foreground">{i + 1}</span>
              <p className="text-sm leading-relaxed text-foreground/85">{p}</p>
            </li>
          ))}
          {items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No matches.</p>}
        </ol>
      </ScrollArea>
    </div>
  );
}

function LinksPanel({ data }: { data: ScrapedData }) {
  const [q, setQ] = useState("");
  const items = useMemo(() => {
    if (!q) return data.links;
    const s = q.toLowerCase();
    return data.links.filter((l) => l.text?.toLowerCase().includes(s) || l.href?.toLowerCase().includes(s));
  }, [q, data.links]);

  if (data.links.length === 0) return <PanelEmpty label="No links found." />;
  return (
    <div className="space-y-4">
      <FilterInput value={q} onChange={setQ} placeholder={`Filter ${data.links.length} links by text or URL…`} />
      <ScrollArea className="h-[480px] pr-3">
        <div className="divide-y overflow-hidden rounded-lg border">
          {items.map((link: ScrapedLink, i: number) => (
            <a
              key={i}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
            >
              <Globe className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{link.text || "Untitled link"}</p>
                <p className="truncate font-mono text-xs text-muted-foreground">{link.href}</p>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            </a>
          ))}
          {items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No matches.</p>}
        </div>
      </ScrollArea>
    </div>
  );
}

function ImagesPanel({ data, onDownloadImages, isDownloadingImages }: {
  data: ScrapedData; onDownloadImages: () => void; isDownloadingImages: boolean;
}) {
  if (data.images.length === 0) return <PanelEmpty label="No images found." />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {data.images.length} image{data.images.length === 1 ? "" : "s"}
        </p>
        <Button variant="outline" size="sm" onClick={onDownloadImages} disabled={isDownloadingImages}>
          {isDownloadingImages ? <Loader2 className="animate-spin" /> : <Archive />}
          Download ZIP
        </Button>
      </div>
      <ScrollArea className="h-[480px] pr-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {data.images.map((img: ScrapedImage, i: number) => (
            <a
              key={i}
              href={img.src}
              target="_blank"
              rel="noopener noreferrer"
              className="group overflow-hidden rounded-lg border bg-muted/30 transition-colors hover:border-foreground/20"
            >
              <div className="aspect-video overflow-hidden bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.src || "https://placehold.co/320x180.png"}
                  alt={img.alt || "Scraped image"}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = "https://placehold.co/320x180.png";
                  }}
                />
              </div>
              <p className="truncate border-t px-3 py-2 text-xs text-muted-foreground">{img.alt || "No alt text"}</p>
            </a>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

function VideosPanel({ data }: { data: ScrapedData }) {
  const videos = data.videos ?? [];
  const [copied, setCopied] = useState<string | null>(null);
  if (videos.length === 0) return <PanelEmpty label="No videos found." />;

  const copy = async (src: string) => {
    try {
      await navigator.clipboard.writeText(src);
      setCopied(src);
      setTimeout(() => setCopied((c) => (c === src ? null : c)), 1500);
    } catch {}
  };
  const kindLabel = { file: "Video file", stream: "Stream", embed: "Embed" } as const;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {videos.length} video{videos.length === 1 ? "" : "s"}
      </p>
      <ScrollArea className="h-[480px] pr-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {videos.map((v: ScrapedVideo, i: number) => (
            <div key={`${v.src}-${i}`} className="overflow-hidden rounded-lg border bg-muted/30">
              <div className="aspect-video overflow-hidden bg-muted">
                {v.kind === "file" ? (
                  <video
                    src={v.src}
                    poster={v.poster}
                    controls
                    preload="none"
                    className="h-full w-full bg-black object-contain"
                  />
                ) : v.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.poster} alt={v.title || "Video thumbnail"} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">
                    <Video className="h-6 w-6" />
                  </div>
                )}
              </div>
              <div className="space-y-2 border-t p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge-primary">{kindLabel[v.kind]}</span>
                  {v.provider && <span className="text-xs text-muted-foreground">{v.provider}</span>}
                </div>
                {v.title && <p className="line-clamp-2 text-sm font-medium text-foreground">{v.title}</p>}
                <p className="truncate font-mono text-xs text-muted-foreground" title={v.src}>{v.src}</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => copy(v.src)}>
                    <Copy />
                    {copied === v.src ? "Copied" : "Copy URL"}
                  </Button>
                  <Button size="sm" asChild>
                    <a
                      href={`/api/download-video?${new URLSearchParams({
                        url: v.src,
                        page: data.url,
                        name: v.title || data.title || "video",
                        ...(v.kind === "file" ? {} : { mode: "ytdlp" }),
                      }).toString()}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={v.kind === "file" ? undefined : "Prepared on the server first, so it can take a minute before the download starts"}
                    >
                      <Download />
                      Download
                    </a>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <a href={v.src} target="_blank" rel="noopener noreferrer">
                      <ExternalLink />
                      Open
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

function ModelsPanel({ data }: { data: ScrapedData }) {
  const models = data.models ?? [];
  const [copied, setCopied] = useState<string | null>(null);
  if (models.length === 0) {
    return (
      <PanelEmpty label="No downloadable 3D models found. Models that a page builds or loads with JavaScript (WebGL canvases) can't be detected from its HTML." />
    );
  }

  const copy = async (src: string) => {
    try {
      await navigator.clipboard.writeText(src);
      setCopied(src);
      setTimeout(() => setCopied((c) => (c === src ? null : c)), 1500);
    } catch {}
  };
  const downloadHref = (m: ScrapedModel) =>
    `/api/download-model?${new URLSearchParams({ url: m.src, page: data.url, name: m.title || data.title || "model" }).toString()}`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {models.length} 3D model{models.length === 1 ? "" : "s"}. Only download models you have the right to use.
      </p>
      <ScrollArea className="h-[480px] pr-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {models.map((m: ScrapedModel, i: number) => (
            <div key={`${m.src}-${i}`} className="overflow-hidden rounded-lg border bg-muted/30">
              <div className="aspect-video overflow-hidden bg-muted">
                {canPreviewModel(m.format, m.kind) ? (
                  <ModelPreview src={m.src} format={m.format} kind={m.kind} poster={m.poster} pageUrl={data.url} alt={m.title} />
                ) : m.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.poster} alt={m.title || "3D model thumbnail"} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-1 text-muted-foreground">
                    <Box className="h-6 w-6" />
                    <span className="text-xs">{m.kind === "embed" ? "Embedded viewer" : "No in-page preview for this format"}</span>
                  </div>
                )}
              </div>
              <div className="space-y-2 border-t p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge-primary">{m.kind === "embed" ? "Embed" : "3D file"}</span>
                  {m.format && <span className="text-xs text-muted-foreground">{m.format}</span>}
                </div>
                {m.title && <p className="line-clamp-2 text-sm font-medium text-foreground">{m.title}</p>}
                {m.info && (
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p>
                      {[
                        m.info.author && `by ${m.info.author}`,
                        m.info.faces !== undefined && `${m.info.faces.toLocaleString()} faces`,
                        m.info.vertices !== undefined && `${m.info.vertices.toLocaleString()} vertices`,
                        m.info.license,
                      ].filter(Boolean).join(" · ")}
                    </p>
                    {m.info.downloadable === false && (
                      <p className="text-foreground/80">
                        The author has disabled downloads for this model, so there is no file to save. It can only be viewed.
                      </p>
                    )}
                    {m.info.downloadable === true && (
                      <p className="text-foreground/80">
                        The author allows downloads. Use Download with your own Sketchfab API token. Check the license before reuse.
                      </p>
                    )}
                  </div>
                )}
                <p className="truncate font-mono text-xs text-muted-foreground" title={m.src}>{m.src}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => copy(m.src)}>
                    <Copy />
                    {copied === m.src ? "Copied" : "Copy URL"}
                  </Button>
                  {m.kind === "file" && (
                    <Button size="sm" asChild>
                      <a href={downloadHref(m)} target="_blank" rel="noopener noreferrer">
                        <Download />
                        Download
                      </a>
                    </Button>
                  )}
                  {m.kind === "embed" && m.format === "Sketchfab" && (
                    <SketchfabDownload model={m} fallbackName={sanitize(data.title || "sketchfab-model")} />
                  )}
                  {m.iosSrc && (
                    <Button variant="outline" size="sm" asChild>
                      <a
                        href={`/api/download-model?${new URLSearchParams({ url: m.iosSrc, page: data.url, name: m.title || data.title || "model" }).toString()}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Download />
                        USDZ
                      </a>
                    </Button>
                  )}
                  <Button variant="outline" size="sm" asChild>
                    <a href={m.info?.pageUrl ?? m.src} target="_blank" rel="noopener noreferrer">
                      <ExternalLink />
                      {m.info?.pageUrl ? "Model page" : "Open"}
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

function TablesPanel({ data, filenameBase }: { data: ScrapedData; filenameBase: string }) {
  if (data.tables.length === 0) return <PanelEmpty label="No tables found." />;
  return (
    <ScrollArea className="h-[520px] pr-3">
      <div className="space-y-4">
        {data.tables.map((table: ScrapedDataTable, i: number) => (
          <div key={table.id || i} className="overflow-hidden rounded-lg border">
            <div className="flex items-center justify-between gap-3 border-b bg-muted/40 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{table.caption || `Table ${i + 1}`}</p>
                <p className="text-xs text-muted-foreground">
                  {table.rows.length} rows · {table.headers.length || table.rows[0]?.length || 0} columns
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadTableAsXlsx(table, `${filenameBase}_table_${i + 1}.xlsx`)}
                className="h-7 px-2.5 text-xs shadow-none"
              >
                <FileSpreadsheet className="!size-3.5" />
                Excel
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                {table.headers.length > 0 && (
                  <thead className="bg-muted/20">
                    <tr>
                      {table.headers.map((th, j) => (
                        <th key={j} className="whitespace-nowrap border-b px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">
                          {th}
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody className="divide-y">
                  {table.rows.map((row, k) => (
                    <tr key={k} className="transition-colors hover:bg-muted/30">
                      {row.map((td, l) => (
                        <td key={l} className="px-4 py-2.5 text-sm text-foreground/90">
                          {td}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}

function JsonLdPanel({ data }: { data: ScrapedData }) {
  if (data.jsonLd.length === 0) return <PanelEmpty label="No JSON-LD structured data found." />;
  return (
    <div className="space-y-3">
      {data.jsonLd.map((item, i) => (
        <JsonViewer key={i} data={item} title={`json-ld-${i + 1}.json`} initialExpanded={false} />
      ))}
    </div>
  );
}

/* ── Main component ───────────────────────────── */
type TabId = "overview" | "paragraphs" | "links" | "images" | "videos" | "models" | "tables" | "jsonld" | "raw";

export function ScrapeResultDisplay({ data }: { data: ScrapedData }) {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [isDownloadingImages, setIsDownloadingImages] = useState(false);

  if (!data) return null;

  let hostname = data.url;
  try { hostname = new URL(data.url).hostname; } catch {}
  const filenameBase = sanitize(data.title || hostname);
  const totalHeadings = Object.values(data.headings).flat().length;

  const handleDownloadImages = async () => {
    if (!data.images?.length) return;
    setIsDownloadingImages(true);
    try {
      await downloadImagesAsZip(data.images, `${filenameBase}_images.zip`);
    } catch (e) {
      console.error("Image download failed", e);
    } finally {
      setIsDownloadingImages(false);
    }
  };

  const stats: { id: TabId; label: string; value: number; icon: React.ElementType }[] = [
    { id: "overview", label: "Headings", value: totalHeadings, icon: Heading },
    { id: "paragraphs", label: "Paragraphs", value: data.paragraphs.length, icon: Type },
    { id: "links", label: "Links", value: data.links.length, icon: LinkIcon },
    { id: "images", label: "Images", value: data.images.length, icon: ImageIcon },
    { id: "videos", label: "Videos", value: data.videos?.length ?? 0, icon: Video },
    { id: "tables", label: "Tables", value: data.tables.length, icon: TableIcon },
  ];

  const tabs: { id: TabId; label: string; icon: React.ElementType; count?: number }[] = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    { id: "paragraphs", label: "Text", icon: Type, count: data.paragraphs.length },
    { id: "links", label: "Links", icon: LinkIcon, count: data.links.length },
    { id: "images", label: "Images", icon: ImageIcon, count: data.images.length },
    { id: "videos", label: "Videos", icon: Video, count: data.videos?.length ?? 0 },
    { id: "models", label: "3D Models", icon: Box, count: data.models?.length ?? 0 },
    { id: "tables", label: "Tables", icon: TableIcon, count: data.tables.length },
    { id: "jsonld", label: "JSON-LD", icon: Braces, count: data.jsonLd.length },
    { id: "raw", label: "Raw JSON", icon: FileJson },
  ];

  return (
    <div className="surface-raised overflow-hidden">
      {/* ── Header ── */}
      <div className="border-b px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="icon-tile h-10 w-10">
              <Globe className="h-[18px] w-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="line-clamp-2 text-lg font-semibold leading-snug text-foreground">
                  {data.title || "Untitled page"}
                </h2>
                {data.aiContentType && <span className="badge-primary">{data.aiContentType}</span>}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <a
                  href={data.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-[22rem] items-center gap-1 font-mono transition-colors hover:text-foreground"
                >
                  <span className="truncate">{hostname}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {new Date(data.scrapedAt).toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => downloadJson(data, `${filenameBase}.json`)}>
              <FileJson />
              JSON
            </Button>
            <Button variant="outline" size="sm" onClick={() => downloadCsv(data, `${filenameBase}.csv`)}>
              <FileText />
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadImages}
              disabled={!data.images?.length || isDownloadingImages}
            >
              {isDownloadingImages ? <Loader2 className="animate-spin" /> : <Download />}
              Images
            </Button>
          </div>
        </div>

        {/* Stat tiles */}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map(({ id, label, value, icon: Icon }) => (
            <button
              key={label}
              onClick={() => setActiveTab(id)}
              className={cn(
                "rounded-lg border bg-background px-3.5 py-3 text-left transition-colors hover:border-foreground/20",
                activeTab === id && id !== "overview" && "border-primary/40 bg-primary/[0.03]"
              )}
            >
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Icon className="h-3.5 w-3.5" />
                {label}
              </span>
              <span className="mt-1 block text-xl font-semibold tabular-nums text-foreground">{value.toLocaleString()}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="overflow-x-auto border-b px-3 sm:px-4" role="tablist" aria-label="Result sections">
        <div className="flex min-w-max gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex items-center gap-2 px-3 py-3 text-sm font-medium transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={cn(
                      "rounded px-1.5 py-px text-[11px] font-medium tabular-nums",
                      active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    )}
                  >
                    {tab.count}
                  </span>
                )}
                {active && (
                  <motion.span
                    layoutId="result-tab-underline"
                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Content ── */}
      <div className="p-5 sm:p-6" role="tabpanel">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === "overview" && <OverviewPanel data={data} />}
            {activeTab === "paragraphs" && <ParagraphsPanel data={data} />}
            {activeTab === "links" && <LinksPanel data={data} />}
            {activeTab === "images" && (
              <ImagesPanel data={data} onDownloadImages={handleDownloadImages} isDownloadingImages={isDownloadingImages} />
            )}
            {activeTab === "videos" && <VideosPanel data={data} />}
            {activeTab === "models" && <ModelsPanel data={data} />}
            {activeTab === "tables" && <TablesPanel data={data} filenameBase={filenameBase} />}
            {activeTab === "jsonld" && <JsonLdPanel data={data} />}
            {activeTab === "raw" && <JsonViewer data={data} title={`${filenameBase}.json`} initialExpanded={false} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
