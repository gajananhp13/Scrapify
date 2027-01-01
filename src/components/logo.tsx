import { cn } from "@/lib/utils";

/**
 * Scrapify brand mark: a spider built from eight bold, angular legs.
 * Violet legs reach out and crawl (top), teal legs hold the catch (bottom).
 * Tile-less, so it sits cleanly on light and dark backgrounds.
 * Standalone files live in public/ (logo-glyph.svg, logo-mark.svg, logo-full.svg).
 */
const UPPER_LEGS =
  "M325 78L338 97L300 182L358 285L350 300L232 188ZM36 379L212 207L322 312L310 328L210 277L50 381ZM425 78L412 97L450 182L392 285L400 300L518 188ZM714 379L538 207L428 312L440 328L540 277L700 381Z";
const LOWER_LEGS =
  "M302 339L312 356L214 398L196 420L203 610L145 380ZM375 354L510 418L504 444L401 666L444 458L375 390L306 458L349 666L246 444L240 418ZM448 339L438 356L536 398L554 420L547 610L605 380Z";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="25 20 700 700" className={cn("h-8 w-8 shrink-0", className)} aria-hidden="true" focusable="false">
      <g strokeLinejoin="miter" strokeMiterlimit="4" strokeWidth="3">
        <path d={UPPER_LEGS} className="fill-[#54078B] stroke-[#54078B] dark:fill-[#A855F7] dark:stroke-[#A855F7]" />
        <path d={LOWER_LEGS} className="fill-[#009B8A] stroke-[#009B8A] dark:fill-[#14B8A6] dark:stroke-[#14B8A6]" />
      </g>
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
