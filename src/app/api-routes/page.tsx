"use client";

import { useState } from "react";
import { UrlInputForm } from "@/components/url-input-form";
import { ApiInterfaceDisplay, type ApiRoutesResult } from "@/components/api-interface-display";
import type { ApiRoutesHistoryItem } from "@/lib/api-endpoints";
import { useToast } from "@/hooks/use-toast";
import useLocalStorage from "@/hooks/use-local-storage";
import { generateUniqueId } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { Route, FileCode2, Server, Layers, BookOpen } from "lucide-react";
import { ToolPage, ToolHeader, EmptyState, ErrorState, LoadingState } from "@/components/tool-layout";

const HISTORY_STORAGE_KEY = "apiRoutesHistory";

const OUTPUTS = [
  { icon: BookOpen, title: "Docs or spec in", desc: "API reference pages, Swagger UI, or raw OpenAPI JSON/YAML." },
  { icon: Layers, title: "Endpoints mapped", desc: "Methods, paths, parameters and bodies, grouped by collection." },
  { icon: FileCode2, title: "Typed client out", desc: "A ready-to-use TypeScript client plus an OpenAPI 3.0 spec." },
];

export default function ApiRoutesPage() {
  const [result, setResult] = useState<ApiRoutesResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const [, setHistory] = useLocalStorage<ApiRoutesHistoryItem[]>(HISTORY_STORAGE_KEY, []);

  const handleSubmit = async (url: string) => {
    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch(`/api/api-routes?url=${encodeURIComponent(url)}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `HTTP error! status: ${response.status}`);
      }

      const apiResult = data as ApiRoutesResult;
      setResult(apiResult);

      toast({
        title: "API detected",
        description: `${apiResult.stats.total} endpoint${apiResult.stats.total === 1 ? "" : "s"} across ${apiResult.stats.collections} collection${apiResult.stats.collections === 1 ? "" : "s"}`,
      });

      const historyItem: ApiRoutesHistoryItem = {
        ...apiResult.api,
        id: generateUniqueId(),
      };
      setHistory((prev) => [historyItem, ...prev.slice(0, 49)]);
    } catch (err: any) {
      const msg = err.message || "An unknown error occurred.";
      setError(msg);
      toast({ variant: "destructive", title: "Detection failed", description: msg });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ToolPage>
      <ToolHeader
        icon={Route}
        eyebrow="Workspace"
        title="API Routes"
        description="Point at an API reference page or an OpenAPI/Swagger document. Scrapify maps every endpoint and generates a typed TypeScript client and an OpenAPI 3.0 spec."
      />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="surface-raised mb-8 p-4 sm:p-5"
      >
        <UrlInputForm
          onSubmit={handleSubmit}
          isLoading={isLoading}
          submitLabel="Detect API"
          placeholder="https://petstore3.swagger.io/api/v3/openapi.json"
          examples={["https://petstore3.swagger.io/api/v3/openapi.json", "https://docs.github.com/en/rest"]}
        />
      </motion.div>

      <AnimatePresence mode="wait">
        {error && <ErrorState key="error" title="Detection failed" message={error} onDismiss={() => setError(null)} />}
        {isLoading && (
          <LoadingState
            key="loading"
            title="Analyzing API surface…"
            description="This can take up to a minute for large documentation sites."
            steps={["Parsing specs", "Scraping docs", "Inferring endpoints", "Generating client"]}
          />
        )}
        {result && !isLoading && (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <ApiInterfaceDisplay result={result} />
          </motion.div>
        )}
        {!isLoading && !result && !error && (
          <EmptyState
            key="empty"
            icon={Server}
            title="Map an API in one step"
            description="Paste a documentation URL above. Results include every endpoint plus downloadable client code."
          >
            <div className="mx-auto grid max-w-3xl gap-3 text-left sm:grid-cols-3">
              {OUTPUTS.map(({ icon: Icon, title, desc }, i) => (
                <div key={title} className="rounded-lg border bg-background p-4">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground">
                      {i + 1}
                    </span>
                    <Icon className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{desc}</p>
                </div>
              ))}
            </div>
          </EmptyState>
        )}
      </AnimatePresence>
    </ToolPage>
  );
}
