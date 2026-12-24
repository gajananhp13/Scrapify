"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Loader2, X, ArrowRight, Globe, FileText } from "lucide-react";
import { cn } from "@/lib/utils";

const formSchema = z.object({
  url: z.string().url({ message: "Enter a valid URL, e.g. https://example.com" }),
});

interface UrlInputFormProps {
  onSubmit: (url: string) => Promise<void>;
  onMarkdownSubmit?: (url: string) => Promise<void>;
  isLoading: boolean;
  isMarkdownLoading?: boolean;
  initialUrl?: string;
  submitLabel?: string;
  placeholder?: string;
  examples?: string[];
}

const DEFAULT_EXAMPLES = [
  "https://news.ycombinator.com",
  "https://github.com/trending",
  "https://vercel.com",
];

/** Adds a protocol if the user typed a bare domain. */
function normalize(url: string) {
  const v = url.trim();
  if (v && !/^https?:\/\//i.test(v) && /^[\w-]+(\.[\w-]+)+/.test(v)) return `https://${v}`;
  return v;
}

export function UrlInputForm({
  onSubmit,
  onMarkdownSubmit,
  isLoading,
  isMarkdownLoading,
  initialUrl,
  submitLabel = "Scrape",
  placeholder = "https://example.com",
  examples = DEFAULT_EXAMPLES,
}: UrlInputFormProps) {
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { url: initialUrl ?? "" },
  });

  useEffect(() => {
    if (initialUrl) form.setValue("url", initialUrl);
  }, [initialUrl, form]);

  const urlValue = form.watch("url");
  const busy = isLoading || isMarkdownLoading;

  async function handleSubmit(values: z.infer<typeof formSchema>) {
    await onSubmit(values.url);
  }

  async function handleMarkdown() {
    const url = normalize(form.getValues("url"));
    form.setValue("url", url);
    const parsed = formSchema.safeParse({ url });
    if (!parsed.success) {
      form.setError("url", { message: parsed.error.issues[0]?.message || "Invalid URL" });
      return;
    }
    if (onMarkdownSubmit) await onMarkdownSubmit(url);
  }

  return (
    <div className="w-full">
      <Form {...form}>
        <form
          onSubmit={(e) => {
            form.setValue("url", normalize(form.getValues("url")));
            return form.handleSubmit(handleSubmit)(e);
          }}
        >
          <FormField
            control={form.control}
            name="url"
            render={({ field }) => (
              <FormItem className="space-y-2">
                <div
                  className={cn(
                    "flex items-center gap-1 rounded-lg border bg-background p-1.5 pl-3.5 transition-[border-color,box-shadow] duration-150",
                    form.formState.errors.url
                      ? "border-destructive/60 ring-4 ring-destructive/10"
                      : "focus-within:border-primary/60 focus-within:ring-4 focus-within:ring-primary/10"
                  )}
                >
                  <Globe
                    className={cn("h-4 w-4 shrink-0 transition-colors", urlValue ? "text-foreground" : "text-muted-foreground")}
                  />
                  <FormControl>
                    <input
                      {...field}
                      type="text"
                      inputMode="url"
                      autoComplete="url"
                      spellCheck={false}
                      placeholder={placeholder}
                      disabled={busy}
                      aria-label="URL"
                      className="h-10 min-w-0 flex-1 bg-transparent px-2 font-mono text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </FormControl>

                  {urlValue && !busy && (
                    <button
                      type="button"
                      onClick={() => form.setValue("url", "")}
                      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      aria-label="Clear URL"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}

                  {onMarkdownSubmit && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={handleMarkdown}
                      className="h-10 px-3 shadow-none"
                      title="Convert the page to clean, LLM-ready Markdown"
                    >
                      {isMarkdownLoading ? <Loader2 className="animate-spin" /> : <FileText />}
                      <span className="hidden sm:inline">Markdown</span>
                    </Button>
                  )}
                  <Button type="submit" disabled={busy} className="h-10 px-4">
                    {isLoading ? <Loader2 className="animate-spin" /> : null}
                    <span className="hidden sm:inline">{isLoading ? "Working…" : submitLabel}</span>
                    {!isLoading && <ArrowRight />}
                  </Button>
                </div>
                <FormMessage className="px-1 text-xs" />
              </FormItem>
            )}
          />
        </form>
      </Form>

      {examples.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">Try</span>
          {examples.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => form.setValue("url", example, { shouldValidate: false })}
              disabled={busy}
              className="rounded-md border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {example.replace(/^https?:\/\//, "")}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
