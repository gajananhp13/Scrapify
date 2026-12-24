import { cn } from "@/lib/utils";

/**
 * Scrapify brand mark: eight legs spiralling into a single core.
 * A spider crawling the web, pulling everything it finds to one point.
 * Tile-less, so it follows the text colour in light and dark mode.
 * Standalone files live in public/ (logo-mark.svg, logo-glyph.svg, logo-full.svg).
 */
const LEGS =
  "M32 20.5L32 12.5L42.3 6.5M40.13 23.87L45.79 18.21L57.31 21.25M43.5 32L51.5 32L57.5 42.3M40.13 40.13L45.79 45.79L42.75 57.31M32 43.5L32 51.5L21.7 57.5M23.87 40.13L18.21 45.79L6.69 42.75M20.5 32L12.5 32L6.5 21.7M23.87 23.87L18.21 18.21L21.25 6.69";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-7 w-7 shrink-0 text-foreground", className)} aria-hidden="true" focusable="false">
      <path d={LEGS} fill="none" stroke="currentColor" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="7" fill="hsl(var(--primary))" />
    </svg>
  );
}

export function Logo({ className, showWordmark = true }: { className?: string; showWordmark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {showWordmark && (
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-foreground">Scrapify</span>
      )}
    </span>
  );
}
