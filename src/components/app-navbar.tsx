"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, ScanSearch, Route, History, Home, ShieldCheck } from "lucide-react";
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "./ui/sheet";
import { cn } from "@/lib/utils";
import React, { useState, useEffect } from "react";
import { Logo } from "./logo";
import { ThemeToggleButton } from "./theme-toggle-button";
import { HomeStats } from "./home-stats";

export const navItems = [
  { href: "/chat", label: "Scraper", desc: "Extract content, links, images & tables", icon: ScanSearch },
  { href: "/audit", label: "Audit", desc: "Score how scrapable a site is", icon: ShieldCheck },
  { href: "/api-routes", label: "API Routes", desc: "Map API docs into typed clients", icon: Route },
  { href: "/history", label: "History", desc: "Your past scrapes, stored locally", icon: History },
];

export function AppNavbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname?.startsWith(`${href}/`);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b transition-[background-color,border-color] duration-200",
        scrolled
          ? "border-border bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70"
          : "border-transparent bg-background/0"
      )}
    >
      <div className="content-container relative flex h-14 items-center gap-4">
        <Link href="/" className="shrink-0 rounded-md" aria-label="Scrapify home">
          <Logo />
        </Link>

        <HomeStats className="absolute left-1/2 hidden -translate-x-1/2 md:inline-flex" />

        <div className="ml-auto flex items-center gap-1">
          <ThemeToggleButton />

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-9 gap-2 px-2.5 text-muted-foreground hover:text-foreground"
                aria-label="Open tools menu"
              >
                <LayoutGrid className="h-4 w-4" />
                <span className="hidden text-sm sm:inline">Tools</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[320px] p-0">
              <SheetTitle className="sr-only">Tools</SheetTitle>
              <div className="flex h-14 items-center border-b px-5">
                <Logo />
              </div>
              <p className="px-5 pb-1 pt-5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Tools</p>
              <nav className="flex flex-col gap-0.5 p-3 pt-1" aria-label="Tools">
                {[{ href: "/", label: "Home", desc: "Scrape or audit any URL", icon: Home }, ...navItems].map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors",
                        active ? "bg-muted" : "hover:bg-muted/60"
                      )}
                    >
                      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
                      <span>
                        <span className="block text-sm font-medium text-foreground">{item.label}</span>
                        <span className="block text-xs text-muted-foreground">{item.desc}</span>
                      </span>
                    </Link>
                  );
                })}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
