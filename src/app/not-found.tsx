import Link from "next/link";
import { ArrowLeft, ScanSearch } from "lucide-react";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default function NotFound() {
  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-24">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-grid mask-fade-b opacity-40" aria-hidden="true" />
      <div className="w-full max-w-md text-center">
        <p className="font-mono text-sm font-medium text-primary">404</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-foreground md:text-4xl">Page not found</h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild>
            <Link href="/">
              <ArrowLeft />
              Back to home
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/chat">
              <ScanSearch />
              Open the scraper
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
