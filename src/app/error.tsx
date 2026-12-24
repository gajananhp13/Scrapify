"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Home, RotateCcw } from "lucide-react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-24">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-grid mask-fade-b opacity-40" aria-hidden="true" />
      <div className="w-full max-w-md text-center">
        <p className="font-mono text-sm font-medium text-destructive">Error</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-foreground md:text-4xl">Something went wrong</h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          {error.message || "An unexpected error occurred. Please try again."}
        </p>
        {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground/70">Ref: {error.digest}</p>}
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button onClick={reset}>
            <RotateCcw />
            Try again
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">
              <Home />
              Go home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
