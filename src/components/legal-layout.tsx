import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function LegalLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const updated = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  return (
    <div className="relative">
      <div className="border-b bg-surface">
        <div className="content-container max-w-3xl py-14 md:py-20">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
          <p className="section-eyebrow mt-8">Legal</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-foreground md:text-4xl">{title}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">{description}</p>
          <p className="mt-6 text-xs text-muted-foreground">Last updated {updated}</p>
        </div>
      </div>
      <article className="content-container prose max-w-3xl py-14 md:py-16">{children}</article>
    </div>
  );
}
