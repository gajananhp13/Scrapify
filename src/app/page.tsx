"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight, Sparkles, Globe, FileText, Route, FileJson, FileSpreadsheet,
  Archive, Brain, Tags, ShieldCheck, Zap, History, Code2, Check, ChevronDown, ChevronRight, CornerDownLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeroVisual } from "@/components/hero-visual";
import { cn } from "@/lib/utils";

/* ── motion helper ─────────────────────────── */
const reveal = (delay = 0) => ({
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] as const },
});

/* ── Hero URL form (command-line style) ────── */
const EXAMPLES = ["example.com", "news.ycombinator.com", "en.wikipedia.org"];

function HeroUrlForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const go = (mode: "scrape" | "markdown") => {
    let value = url.trim();
    if (!value) {
      router.push("/chat");
      return;
    }
    if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
    try {
      new URL(value);
    } catch {
      setError("That doesn't look like a valid URL.");
      return;
    }
    router.push(`/chat?url=${encodeURIComponent(value)}&mode=${mode}`);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        go("scrape");
      }}
      className="w-full max-w-xl"
    >
      <div
        className={cn(
          "group flex items-center gap-2 rounded-xl border bg-card p-1.5 pl-4 shadow-[0_8px_30px_-12px_hsl(var(--shadow-color)/0.25)] transition-shadow focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10",
          error && "border-destructive/60"
        )}
      >
        <span className="shrink-0 select-none font-mono text-sm font-medium text-primary">scan</span>
        <ChevronRight className="-ml-1 h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError(null);
          }}
          placeholder="paste any url…"
          aria-label="Website URL"
          spellCheck={false}
          className="h-10 min-w-0 flex-1 bg-transparent font-mono text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
        />
        <Button type="submit" className="h-10 px-4">
          X-ray it
          <CornerDownLeft className="h-4 w-4" />
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 text-xs text-muted-foreground">
        {error ? (
          <span className="text-destructive">{error}</span>
        ) : (
          <>
            <span className="font-mono uppercase tracking-wider">try</span>
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setUrl(ex)}
                className="rounded-md border border-dashed bg-card/60 px-2 py-1 font-mono text-[11px] text-foreground/80 transition-colors hover:border-primary/50 hover:text-primary"
              >
                {ex}
              </button>
            ))}
            <button
              type="button"
              onClick={() => go("markdown")}
              className="inline-flex items-center gap-1 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
            >
              <FileText className="h-3.5 w-3.5" />
              to Markdown
            </button>
          </>
        )}
      </div>
    </form>
  );
}

/* ── Headline with a DOM-inspector highlight that cycles targets ── */
const TARGETS = [
  { word: "website.", selector: "html" },
  { word: "storefront.", selector: "product" },
  { word: "docs page.", selector: "article" },
  { word: "API.", selector: "openapi.json" },
];

function InspectedWord() {
  const rm = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (rm) return;
    const id = setInterval(() => setI((n) => (n + 1) % TARGETS.length), 2600);
    return () => clearInterval(id);
  }, [rm]);
  const t = TARGETS[i];

  return (
    <span className="relative mt-4 inline-block whitespace-nowrap px-2">
      {/* inspector box */}
      <motion.span
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.5, duration: 0.4 }}
        className="absolute inset-0 -z-0 rounded-[4px] border-2 border-dashed border-primary/70 bg-primary/[0.07]"
        aria-hidden="true"
      >
        {["-left-[5px] -top-[5px]", "-right-[5px] -top-[5px]", "-left-[5px] -bottom-[5px]", "-right-[5px] -bottom-[5px]"].map((p) => (
          <span key={p} className={cn("absolute h-2 w-2 border-2 border-primary bg-background", p)} />
        ))}
        <span className="absolute -top-7 left-[-2px] whitespace-nowrap rounded-[3px] bg-primary px-1.5 py-1 font-mono text-[11px] font-medium leading-none tracking-normal text-primary-foreground">
          &lt;{t.selector}&gt;
        </span>
      </motion.span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={t.word}
          initial={{ opacity: 0, y: "40%", filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: "-40%", filter: "blur(6px)" }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="relative inline-block text-primary"
        >
          {t.word}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ── Section header ────────────────────────── */
function SectionHeader({
  eyebrow, title, description, align = "center",
}: {
  eyebrow: string; title: React.ReactNode; description?: string; align?: "center" | "left";
}) {
  return (
    <motion.div
      {...reveal()}
      className={cn("max-w-2xl", align === "center" ? "mx-auto text-center" : "")}
    >
      <p className="section-eyebrow">{eyebrow}</p>
      <h2 className="heading-lg mt-3 text-foreground">{title}</h2>
      {description && <p className="body-lg mt-4">{description}</p>}
    </motion.div>
  );
}

/* ── Tool cards ────────────────────────────── */
const TOOLS = [
  {
    icon: Globe,
    title: "Web Scraper",
    href: "/chat",
    cta: "Open scraper",
    description:
      "Extract metadata, headings, paragraphs, links, images, tables and JSON-LD from any public page — with an AI summary and content classification.",
    bullets: ["7 data types per page", "AI summary & category", "JSON, CSV, Excel, image ZIP"],
  },
  {
    icon: FileText,
    title: "Markdown Export",
    href: "/chat",
    cta: "Convert a page",
    description:
      "Strip navigation, ads and clutter. Get clean, LLM-ready Markdown with live token counts, a rendered preview and one-click “copy as prompt”.",
    bullets: ["Readability-grade cleanup", "Token & word counts", "Toggle images, links, metadata"],
  },
  {
    icon: Route,
    title: "API Routes",
    href: "/api-routes",
    cta: "Map an API",
    description:
      "Point at API docs or an OpenAPI/Swagger file. Scrapify maps every endpoint and generates a typed TypeScript client and an OpenAPI 3.0 spec.",
    bullets: ["Spec + heuristic + AI pipeline", "Grouped by collection", "TypeScript & OpenAPI output"],
  },
];

/* ── Feature grid ──────────────────────────── */
const FEATURES = [
  { icon: Zap, title: "Fast server-side fetch", desc: "Pages are fetched and parsed with Cheerio on the server — no browser extension required." },
  { icon: Brain, title: "AI summaries", desc: "Every scrape gets a concise, human-readable summary generated automatically." },
  { icon: Tags, title: "Content classification", desc: "Pages are labelled as News, Blog, E-commerce, Documentation and more." },
  { icon: FileSpreadsheet, title: "Tables to Excel", desc: "Detected HTML tables export straight to .xlsx, ready for analysis." },
  { icon: Archive, title: "Bulk image download", desc: "Grab every image on a page as a single ZIP archive in one click." },
  { icon: ShieldCheck, title: "Private by default", desc: "Scrape history lives in your browser's local storage — never on our servers." },
];

const STEPS = [
  { title: "Paste a URL", desc: "Any public page — articles, product pages, docs or API references." },
  { title: "We extract & analyze", desc: "Content is parsed into structured fields, then summarized and classified by AI." },
  { title: "Export anywhere", desc: "Download JSON, CSV, Excel, Markdown or a typed API client in one click." },
];

const FAQ = [
  {
    q: "Do I need an account or API key?",
    a: "No. Paste a URL and go. Scrapify runs entirely without sign-up, and your history is stored locally in your browser.",
  },
  {
    q: "What data can Scrapify extract?",
    a: "Page metadata, headings (H1–H6), paragraphs, links, images, HTML tables and JSON-LD structured data — plus an AI summary and content type.",
  },
  {
    q: "How is the Markdown mode different from scraping?",
    a: "Markdown mode focuses on the main readable content of a page and returns clean Markdown sized for LLM prompts, with token counts and a live preview.",
  },
  {
    q: "Can it scrape pages behind a login or heavy JavaScript?",
    a: "Scrapify fetches public HTML server-side. Pages that require authentication, or that render all of their content client-side, may return limited data.",
  },
  {
    q: "Where is my data stored?",
    a: "Results are kept in your browser's local storage so you can revisit them in History. You can delete individual entries or clear everything at any time.",
  },
];

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-6 py-5 text-left"
      >
        <span className="text-[15px] font-medium text-foreground">{q}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-180")} />
      </button>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="overflow-hidden">
          <p className="pb-5 pr-10 text-sm leading-relaxed text-muted-foreground">{a}</p>
        </div>
      </div>
    </div>
  );
}

/* ── Page ──────────────────────────────────── */
export default function HomePage() {
  return (
    <div className="relative overflow-x-clip">
      {/* ───────── HERO ───────── */}
      <section className="relative">
        <div
          className="pointer-events-none absolute inset-0 -z-10 opacity-70 [mask-image:radial-gradient(ellipse_80%_70%_at_70%_30%,#000_30%,transparent_80%)]"
          style={{ backgroundImage: "radial-gradient(hsl(var(--muted-foreground) / 0.28) 1px, transparent 1px)", backgroundSize: "22px 22px" }}
          aria-hidden="true"
        />

        <div className="content-container grid items-center gap-16 pb-20 pt-14 sm:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:pb-28 lg:pt-24 [&>*]:min-w-0">
          <div>
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <Link
                href="/api-routes"
                className="group inline-flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-xs font-medium text-muted-foreground shadow-sm transition-colors hover:text-foreground"
              >
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">New</span>
                API Routes<span className="-ml-1 hidden sm:inline">— turn docs into a typed client</span>
                <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="mt-10 text-[2.9rem] font-semibold leading-[1.02] tracking-[-0.045em] text-foreground sm:text-6xl lg:text-[4.6rem]"
            >
              X-ray any
              <br />
              <InspectedWord />
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12 }}
              className="body-lg mt-7 max-w-lg"
            >
              Scrapify looks past layout, ads and scripts to the data underneath — content, links, images, tables
              and JSON-LD — summarizes it with AI, and hands it back as JSON, CSV, Excel or LLM-ready Markdown.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.18 }}
              className="mt-9"
            >
              <HeroUrlForm />
            </motion.div>

            <motion.ul
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground"
            >
              {["No sign-up", "Free to use", "History stays on your device"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-success" />
                  {t}
                </li>
              ))}
            </motion.ul>
          </div>

          <div className="lg:pl-6">
            <HeroVisual />
          </div>
        </div>
      </section>

      {/* ───────── NUMBERS STRIP ───────── */}
      <section className="border-y bg-surface">
        <div className="content-container grid grid-cols-2 md:grid-cols-4">
          {[
            { value: "7", label: "Data types per page" },
            { value: "7", label: "Export formats" },
            { value: "3", label: "Tools in one workspace" },
            { value: "0", label: "Accounts required" },
          ].map((s, i) => (
            <div
              key={s.label}
              className={cn(
                "px-6 py-8 text-center md:py-10",
                i % 2 === 1 && "border-l",
                i >= 2 && "border-t md:border-t-0",
                i === 2 && "md:border-l"
              )}
            >
              <div className="text-3xl font-semibold tracking-tight text-foreground tabular-nums md:text-4xl">{s.value}</div>
              <div className="mt-1 text-sm text-muted-foreground">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ───────── TOOLS ───────── */}
      <section className="py-24 md:py-32">
        <div className="content-container">
          <SectionHeader
            eyebrow="One workspace, three tools"
            title="Everything you need to work with web data"
            description="Scrape a page into structured fields, reduce it to clean Markdown, or reverse-engineer an API — without switching tools."
          />

          <div className="mt-16 grid gap-6 lg:grid-cols-3">
            {TOOLS.map((tool, i) => {
              const Icon = tool.icon;
              return (
                <motion.div key={tool.title} {...reveal(i * 0.08)}>
                  <Link
                    href={tool.href}
                    className="group flex h-full flex-col rounded-xl border bg-card p-7 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-md"
                  >
                    <div className="icon-tile h-10 w-10">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-6 text-lg font-semibold text-foreground">{tool.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{tool.description}</p>
                    <ul className="mt-6 space-y-2.5 border-t pt-6">
                      {tool.bullets.map((b) => (
                        <li key={b} className="flex items-center gap-2.5 text-sm text-foreground/90">
                          <Check className="h-4 w-4 shrink-0 text-primary" />
                          {b}
                        </li>
                      ))}
                    </ul>
                    <span className="mt-auto inline-flex items-center gap-1.5 pt-8 text-sm font-medium text-foreground">
                      {tool.cta}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ───────── FEATURES ───────── */}
      <section className="border-t bg-surface py-24 md:py-32">
        <div className="content-container">
          <SectionHeader
            eyebrow="Features"
            title="Built for analysts, developers and AI workflows"
            description="Sensible defaults, precise output and exports that drop straight into the tools you already use."
          />

          <motion.div
            {...reveal(0.05)}
            className="mt-16 grid overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-3"
            style={{ gap: 1 }}
          >
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="bg-card p-7 md:p-8">
                <Icon className="h-5 w-5 text-primary" />
                <h3 className="mt-5 text-[15px] font-semibold text-foreground">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{desc}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ───────── HOW IT WORKS + CODE ───────── */}
      <section className="py-24 md:py-32">
        <div className="content-container grid items-center gap-16 lg:grid-cols-2 [&>*]:min-w-0">
          <div>
            <SectionHeader
              align="left"
              eyebrow="How it works"
              title="From URL to dataset in three steps"
              description="No configuration and no selectors to maintain. Scrapify understands the page structure for you."
            />
            <ol className="mt-10 space-y-0">
              {STEPS.map((s, i) => (
                <motion.li key={s.title} {...reveal(0.05 + i * 0.08)} className="relative flex gap-5 pb-8 last:pb-0">
                  {i < STEPS.length - 1 && (
                    <span className="absolute left-[15px] top-9 h-[calc(100%-2.25rem)] w-px bg-border" aria-hidden="true" />
                  )}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-card text-sm font-semibold text-foreground shadow-sm">
                    {i + 1}
                  </span>
                  <div className="pt-1">
                    <h3 className="text-[15px] font-semibold text-foreground">{s.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
                  </div>
                </motion.li>
              ))}
            </ol>
          </div>

          <motion.div {...reveal(0.1)}>
            <div className="overflow-hidden rounded-xl border border-[hsl(var(--code-border))] bg-[hsl(var(--code-bg))] shadow-2xl shadow-black/10">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <div className="flex items-center gap-2 text-xs text-white/60">
                  <Code2 className="h-3.5 w-3.5" />
                  GET /api/scrape?url=https://example.com
                </div>
                <span className="rounded bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  200 OK
                </span>
              </div>
              <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-6 text-white/80">
{`{
  `}<span className="text-sky-300">&quot;url&quot;</span>{`: `}<span className="text-emerald-300">&quot;https://example.com&quot;</span>{`,
  `}<span className="text-sky-300">&quot;title&quot;</span>{`: `}<span className="text-emerald-300">&quot;Example Domain&quot;</span>{`,
  `}<span className="text-sky-300">&quot;aiSummary&quot;</span>{`: `}<span className="text-emerald-300">&quot;A placeholder page reserved for…&quot;</span>{`,
  `}<span className="text-sky-300">&quot;aiContentType&quot;</span>{`: `}<span className="text-emerald-300">&quot;Informational&quot;</span>{`,
  `}<span className="text-sky-300">&quot;headings&quot;</span>{`: { `}<span className="text-sky-300">&quot;h1&quot;</span>{`: [`}<span className="text-emerald-300">&quot;Example Domain&quot;</span>{`] },
  `}<span className="text-sky-300">&quot;links&quot;</span>{`: [ `}<span className="text-white/40">{`{ "text": "More information…", … }`}</span>{` ],
  `}<span className="text-sky-300">&quot;images&quot;</span>{`: [],
  `}<span className="text-sky-300">&quot;tables&quot;</span>{`: [],
  `}<span className="text-sky-300">&quot;jsonLd&quot;</span>{`: [],
  `}<span className="text-sky-300">&quot;scrapedAt&quot;</span>{`: `}<span className="text-emerald-300">&quot;2026-12-13T09:41:00.000Z&quot;</span>{`
}`}
              </pre>
              <div className="flex flex-wrap gap-2 border-t border-white/10 px-4 py-3">
                {[
                  { icon: FileJson, label: "JSON" },
                  { icon: FileText, label: "CSV" },
                  { icon: FileSpreadsheet, label: "XLSX" },
                  { icon: Archive, label: "ZIP" },
                ].map(({ icon: Icon, label }) => (
                  <span key={label} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-white/70">
                    <Icon className="h-3 w-3" />
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ───────── FAQ ───────── */}
      <section className="border-t bg-surface py-24 md:py-32">
        <div className="content-container grid gap-12 lg:grid-cols-12 [&>*]:min-w-0">
          <div className="lg:col-span-4">
            <SectionHeader align="left" eyebrow="FAQ" title="Questions, answered" />
            <p className="mt-4 text-sm text-muted-foreground">
              Still curious? Read our{" "}
              <Link href="/privacy-policy" className="font-medium text-foreground underline underline-offset-4">
                privacy policy
              </Link>
              .
            </p>
          </div>
          <motion.div {...reveal(0.05)} className="border-t lg:col-span-8">
            {FAQ.map((f) => (
              <FaqItem key={f.q} {...f} />
            ))}
          </motion.div>
        </div>
      </section>

      {/* ───────── CTA ───────── */}
      <section className="py-24 md:py-28">
        <div className="content-container">
          <motion.div
            {...reveal()}
            className="relative overflow-hidden rounded-2xl bg-foreground px-8 py-16 text-center text-background md:px-16 md:py-20"
          >
            <div className="pointer-events-none absolute inset-0 opacity-[0.15] bg-grid [mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_70%)]" aria-hidden="true" />
            <div className="relative">
              <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                Start extracting web data in seconds
              </h2>
              <p className="mx-auto mt-4 max-w-lg text-base text-background/70">
                No account, no setup. Paste a URL and get structured, exportable data.
              </p>
              <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button asChild size="lg" className="bg-background text-foreground shadow-none hover:bg-background/90">
                  <Link href="/chat">
                    <Sparkles className="h-4 w-4" />
                    Open the scraper
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="ghost"
                  className="text-background hover:bg-background/10 hover:text-background"
                >
                  <Link href="/history">
                    <History className="h-4 w-4" />
                    View history
                  </Link>
                </Button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
