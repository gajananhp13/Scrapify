"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Lock, ShieldCheck, Sparkles, Braces, ScanLine } from "lucide-react";
import { cn } from "@/lib/utils";

/* ─────────────────────────────────────────────────────────────
   X-RAY SCANNER
   Two copies of the same fake web page are stacked: the rendered
   page underneath, and an "x-ray" copy (the data Scrapify extracts)
   on top. A scan beam sweeps across and reveals the x-ray layer
   through a clip-path, so you literally watch a page turn into data.
───────────────────────────────────────────────────────────── */

const CYAN = "hsl(var(--cyan))";
const SWEEP = { duration: 3.4, ease: [0.65, 0, 0.35, 1] as const, repeat: Infinity, repeatType: "mirror" as const, repeatDelay: 0.5 };

type BlockProps = {
  xray?: boolean;
  tag: string;
  info?: string;
  className?: string;
  children?: React.ReactNode;
};

/** One region of the fake page. Same box in both layers so they line up exactly. */
function Block({ xray, tag, info, className, children }: BlockProps) {
  if (!xray) return <div className={cn("relative overflow-hidden", className)}>{children}</div>;
  return (
    <div
      className={cn("relative overflow-hidden rounded-md border border-dashed", className)}
      style={{ borderColor: "hsl(var(--cyan) / 0.55)", background: "hsl(var(--cyan) / 0.06)" }}
    >
      <div className="absolute inset-0 flex items-start justify-between gap-2 p-1.5 font-mono text-[10px] leading-none">
        <span style={{ color: CYAN }}>&lt;{tag}&gt;</span>
        {info && <span className="truncate text-white/55">{info}</span>}
      </div>
    </div>
  );
}

function FakeSite({ xray = false }: { xray?: boolean }) {
  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <Block xray={xray} tag="nav" info="4 links" className="h-7 shrink-0">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded-full bg-gradient-to-br from-amber-500 to-rose-500" />
            <span className="text-[11px] font-semibold text-foreground">Ember Roasters</span>
          </div>
          <div className="flex gap-2">
            {[10, 12, 9].map((w, i) => (
              <span key={i} className="h-1.5 rounded-full bg-muted-foreground/25" style={{ width: w * 3 }} />
            ))}
          </div>
        </div>
      </Block>

      <Block xray={xray} tag="img" info="1600×900 · hero.webp" className="h-28 shrink-0 rounded-md">
        <div className="h-full w-full rounded-md bg-[radial-gradient(circle_at_30%_40%,#f59e0b_0%,#b45309_35%,#451a03_80%)]">
          <div className="absolute bottom-3 left-3 h-10 w-10 rounded-full bg-amber-200/30 blur-sm" />
          <div className="absolute right-6 top-4 h-16 w-16 rounded-full bg-orange-300/20 blur-md" />
        </div>
      </Block>

      <Block xray={xray} tag="h1" info={'"Small-batch, roasted Tuesdays"'} className="h-7 shrink-0">
        <p className="truncate text-[15px] font-semibold tracking-tight text-foreground">
          Small-batch, roasted Tuesdays
        </p>
      </Block>

      <Block xray={xray} tag="p" info="×3 · 212 words" className="h-11 shrink-0">
        <div className="space-y-1.5 pt-0.5">
          {["100%", "94%", "62%"].map((w) => (
            <span key={w} className="block h-1.5 rounded-full bg-muted-foreground/20" style={{ width: w }} />
          ))}
        </div>
      </Block>

      <div className="grid min-h-0 flex-1 grid-cols-5 gap-3">
        <Block xray={xray} tag="table" info="4×3" className="col-span-3">
          <div className="grid h-full grid-cols-3 grid-rows-4 overflow-hidden rounded-md border">
            {Array.from({ length: 12 }).map((_, i) => (
              <span
                key={i}
                className={cn(
                  "border-b border-r last:border-r-0 [&:nth-child(3n)]:border-r-0",
                  i < 3 ? "bg-muted" : "bg-card"
                )}
              />
            ))}
          </div>
        </Block>
        <Block xray={xray} tag="a" info="×83" className="col-span-2">
          <div className="flex h-full flex-col justify-center gap-2">
            {["Shop beans", "Subscriptions", "Brew guides"].map((t) => (
              <span key={t} className="truncate text-[11px] font-medium text-primary underline decoration-primary/30 underline-offset-2">
                {t}
              </span>
            ))}
          </div>
        </Block>
      </div>
    </div>
  );
}

function Callout({
  className, delay, icon: Icon, label, value, tone = "primary",
}: {
  className: string; delay: number; icon: React.ElementType; label: string; value: string; tone?: "primary" | "emerald" | "violet";
}) {
  const rm = useReducedMotion();
  return (
    <motion.div
      initial={rm ? false : { opacity: 0, scale: 0.9 }}
      animate={rm ? { opacity: 1 } : { opacity: 1, scale: 1, y: [0, -6, 0] }}
      transition={{
        opacity: { delay, duration: 0.4 },
        scale: { delay, duration: 0.4 },
        y: { delay: delay + 0.4, duration: 5 + delay, repeat: Infinity, ease: "easeInOut" },
      }}
      className={cn(
        "absolute z-20 hidden items-center gap-2.5 rounded-lg border bg-card/95 px-3 py-2 shadow-[0_12px_30px_-12px_hsl(var(--shadow-color)/0.35)] backdrop-blur lg:flex",
        className
      )}
    >
      <span
        className="flex h-7 w-7 items-center justify-center rounded-md"
        style={{ background: `hsl(var(--${tone}) / 0.12)`, color: `hsl(var(--${tone}))` }}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="leading-tight">
        <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="text-xs font-semibold text-foreground">{value}</div>
      </div>
    </motion.div>
  );
}

export function HeroVisual() {
  const rm = useReducedMotion();

  return (
    <motion.div
      initial={rm ? false : { opacity: 0, y: 24, rotate: 1.5 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ duration: 0.8, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto w-full max-w-[520px] select-none text-left"
      aria-hidden="true"
    >
      {/* glow */}
      <div
        className="pointer-events-none absolute -inset-10 -z-10 rounded-[3rem] opacity-70 blur-3xl"
        style={{ background: "radial-gradient(closest-side, hsl(var(--cyan) / 0.25), hsl(var(--primary) / 0.12), transparent)" }}
      />

      <Callout className="-top-7 left-6" delay={0.9} icon={Sparkles} label="aiContentType" value="E-commerce · Coffee" />
      <Callout className="-right-4 top-[44%]" delay={1.1} icon={Braces} label="JSON-LD" value="Organization, Product" tone="violet" />
      <Callout className="-left-12 top-[40%]" delay={1.3} icon={ShieldCheck} label="Security scan" value="0 risky scripts · clean" tone="emerald" />

      <div className="overflow-hidden rounded-2xl border bg-card shadow-[0_40px_100px_-30px_hsl(var(--shadow-color)/0.35)] dark:shadow-[0_40px_100px_-30px_hsl(0_0%_0%/0.8)]">
        {/* chrome */}
        <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-2.5">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
            <Lock className="h-3 w-3 shrink-0" />
            <span className="truncate">ember-roasters.example/shop</span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: CYAN, background: "hsl(var(--cyan) / 0.1)" }}>
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: CYAN }} />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: CYAN }} />
            </span>
            x-ray
          </span>
        </div>

        {/* stage */}
        <div className="relative h-[360px]">
          {/* rendered page */}
          <div className="absolute inset-0 bg-card">
            <FakeSite />
          </div>

          {/* extracted-data layer, revealed by the beam */}
          <motion.div
            className="absolute inset-0 bg-[hsl(var(--code-bg))]"
            initial={{ clipPath: rm ? "inset(0 48% 0 0)" : "inset(0 100% 0 0)" }}
            animate={rm ? undefined : { clipPath: ["inset(0 100% 0 0)", "inset(0 0% 0 0)"] }}
            transition={SWEEP}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-40"
              style={{
                backgroundImage: "linear-gradient(hsl(var(--cyan) / 0.08) 1px, transparent 1px)",
                backgroundSize: "100% 4px",
              }}
            />
            <FakeSite xray />
          </motion.div>

          {/* beam */}
          <motion.div
            className="pointer-events-none absolute inset-y-0 z-10 w-0"
            initial={{ left: rm ? "52%" : "0%" }}
            animate={rm ? undefined : { left: ["0%", "100%"] }}
            transition={SWEEP}
          >
            <div className="absolute inset-y-0 -left-20 w-20" style={{ background: "linear-gradient(to right, transparent, hsl(var(--cyan) / 0.22))" }} />
            <div className="absolute inset-y-0 -left-px w-[2px]" style={{ background: CYAN, boxShadow: `0 0 18px 2px hsl(var(--cyan) / 0.8)` }} />
            <div className="absolute left-0 top-3 -translate-x-1/2 rounded-sm px-1 py-0.5" style={{ background: CYAN }}>
              <ScanLine className="h-3 w-3 text-black/80" />
            </div>
          </motion.div>
        </div>

        {/* status bar */}
        <div className="flex items-center justify-between gap-3 border-t bg-[hsl(var(--code-bg))] px-4 py-2 font-mono text-[10.5px] text-white/50">
          <span><span className="text-emerald-400">200</span> · 147 ms · 7 data types</span>
          <span className="hidden sm:inline">→ json · csv · xlsx · md</span>
        </div>
      </div>
    </motion.div>
  );
}
