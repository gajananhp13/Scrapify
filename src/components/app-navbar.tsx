"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ArrowRight, ScanSearch, Route, History, Home, ShieldCheck } from "lucide-react";
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "./ui/sheet";
import { cn } from "@/lib/utils";
import React, { useState, useEffect } from "react";
import { Logo } from "./logo";
import { ThemeToggleButton } from "./theme-toggle-button";

const navItems = [
  { href: "/chat", label: "Scraper", icon: ScanSearch },
  { href: "/api-routes", label: "API Routes", icon: Route },
  { href: "/audit", label: "Audit", icon: ShieldCheck },
  { href: "/history", label: "History", icon: History },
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

  const isActive = (href: string) => pathname === href || pathname?.startsWith(`${href}/`);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b transition-[background-color,border-color,box-shadow] duration-200",
        scrolled
          ? "border-border bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70"
          : "border-transparent bg-background"
      )}
    >
      <div className="content-container flex h-16 items-center gap-6">
        <Link href="/" className="shrink-0 rounded-md" aria-label="Scrapify home">
          <Logo />
        </Link>

        <nav className="hidden md:flex items-center gap-1" aria-label="Main">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={cn(
                "relative rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive(item.href)
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
              {isActive(item.href) && (
                <span className="absolute inset-x-3 -bottom-[13px] h-px bg-foreground" aria-hidden="true" />
              )}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggleButton />
          <Button asChild size="sm" className="hidden sm:inline-flex h-9 px-4">
            <Link href="/chat">
              Start scraping
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden h-9 w-9" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="flex h-16 items-center border-b px-5">
                <Logo />
              </div>
              <nav className="flex flex-col gap-1 p-3" aria-label="Mobile">
                {[{ href: "/", label: "Home", icon: Home }, ...navItems].map((item) => {
                  const Icon = item.icon;
                  const active = item.href === "/" ? pathname === "/" : isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                        active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
              <div className="border-t p-4">
                <Button asChild className="w-full">
                  <Link href="/chat" onClick={() => setOpen(false)}>
                    Start scraping
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
