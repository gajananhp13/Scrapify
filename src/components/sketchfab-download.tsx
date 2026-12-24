"use client";

import { useEffect, useState } from "react";
import { Download, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ScrapedModel } from "@/lib/types";

const TOKEN_KEY = "scrapify.sketchfab-token";
const UID_RE = /sketchfab\.com\/models\/([0-9a-f]{32})\/embed/i;

const FORMATS = [
  { id: "gltf", label: "glTF (.zip)" },
  { id: "usdz", label: "USDZ" },
  { id: "source", label: "Original source (.zip)" },
] as const;

/**
 * Download button for a Sketchfab model. Uses Sketchfab's official Download API with the
 * user's own API token, so it only works for models whose authors allow downloads.
 */
export function SketchfabDownload({ model, fallbackName }: { model: ScrapedModel; fallbackName: string }) {
  const uid = model.src.match(UID_RE)?.[1];
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [format, setFormat] = useState<(typeof FORMATS)[number]["id"]>("gltf");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const [serverToken, setServerToken] = useState(false);

  useEffect(() => {
    try {
      setToken(sessionStorage.getItem(TOKEN_KEY) ?? "");
    } catch {}
    // Does the server already have a token in its environment? Then no form is needed.
    fetch("/api/download-sketchfab?status=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setServerToken(!!s?.serverToken))
      .catch(() => {});
  }, []);

  if (!uid) return null;

  if (model.info?.downloadable === false) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled
        title="The author has disabled downloads for this model"
      >
        <Download />
        Downloads disabled
      </Button>
    );
  }

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const t = token.trim();
    if (!t && !serverToken) { setError("Paste your Sketchfab API token first."); return; }
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      const res = await fetch(
        `/api/download-sketchfab?${new URLSearchParams({ uid, format, name: model.title || fallbackName }).toString()}`,
        { headers: t ? { "x-sketchfab-token": t } : {}, cache: "no-store" }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || `Download failed (${res.status}).`);
      }
      if (t) { try { sessionStorage.setItem(TOKEN_KEY, t); } catch {} }
      const blob = await res.blob();
      const disp = res.headers.get("content-disposition") ?? "";
      const name = decodeURIComponent(disp.match(/filename\*=UTF-8''([^;]+)/i)?.[1] ?? "") || `${fallbackName}.zip`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setBusy(false);
    }
  };

  if (serverToken) {
    // Token comes from the server environment: one click, plus an optional format picker
    return (
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={format}
          onChange={(e) => setFormat(e.target.value as typeof format)}
          aria-label="Download format"
          className="h-8 rounded-md border bg-background px-2 text-xs"
        >
          {FORMATS.map((f) => (
            <option key={f.id} value={f.id}>{f.label}</option>
          ))}
        </select>
        <Button size="sm" onClick={() => run()} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Download />}
          {busy ? "Preparing…" : "Download"}
        </Button>
        {error && <p role="alert" className="basis-full text-xs text-destructive">{error}</p>}
        {done && <p className="basis-full text-xs text-muted-foreground">Download started. Respect the model's license when you use it.</p>}
      </div>
    );
  }

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        <Download />
        Download
      </Button>
    );
  }

  return (
    <form onSubmit={run} className="basis-full space-y-2 rounded-md border bg-background p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs leading-relaxed text-muted-foreground">
          Sketchfab only serves downloads to signed-in users. Paste your own API token (
          <a
            href="https://sketchfab.com/settings/password#api-token"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline-offset-4 hover:underline"
          >
            find it in your Sketchfab settings
          </a>
          ). It is sent only to this Scrapify server, which forwards it to Sketchfab, and is kept in this browser tab only.
        </p>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="shrink-0 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
      <input
        type="password"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder="Sketchfab API token"
        autoComplete="off"
        spellCheck={false}
        className="h-9 w-full rounded-md border bg-background px-3 font-mono text-xs focus:border-primary/50 focus:outline-none focus:ring-4 focus:ring-primary/10"
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={format}
          onChange={(e) => setFormat(e.target.value as typeof format)}
          aria-label="Download format"
          className="h-9 rounded-md border bg-background px-2 text-xs"
        >
          {FORMATS.map((f) => (
            <option key={f.id} value={f.id}>{f.label}</option>
          ))}
        </select>
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Download />}
          {busy ? "Preparing…" : "Download"}
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {done && <p className="text-xs text-muted-foreground">Download started. Respect the model's license when you use it.</p>}
    </form>
  );
}
