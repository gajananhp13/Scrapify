import { NextRequest, NextResponse } from "next/server";
import { safeOpen, UnsafeUrlError } from "@/lib/safe-fetch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Downloads a Sketchfab model through Sketchfab's official Download API, using the caller's own
 * API token (sent in the x-sketchfab-token header, never in the URL). Only models whose authors
 * have enabled downloads can be fetched; Sketchfab itself enforces that and the license terms.
 */

const MAX_BYTES = 500 * 1024 * 1024;
const UID_RE = /^[0-9a-f]{32}$/i;
const TOKEN_RE = /^[\w-]{16,128}$/;
const FORMATS = ["gltf", "usdz", "source"] as const;
type Format = (typeof FORMATS)[number];

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/** Token configured on the server (SKETCHFAB_API_TOKEN). Never sent to the browser. */
const serverToken = () => (process.env.SKETCHFAB_API_TOKEN ?? "").trim();

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  // Lets the UI know whether it can skip the token form. Reveals only a yes/no.
  if (params.get("status")) {
    return NextResponse.json({ serverToken: TOKEN_RE.test(serverToken()) }, { headers: { "Cache-Control": "no-store" } });
  }

  const uid = params.get("uid") ?? "";
  const format = (params.get("format") ?? "gltf") as Format;
  // A token pasted in the UI wins; otherwise fall back to the one in the environment
  const token = (request.headers.get("x-sketchfab-token") ?? "").trim() || serverToken();

  if (!UID_RE.test(uid)) return fail("That isn't a valid Sketchfab model id.", 400);
  if (!FORMATS.includes(format)) return fail("Unknown format. Use gltf, usdz or source.", 400);
  if (!token) return fail("A Sketchfab API token is required to download models.", 401);
  if (!TOKEN_RE.test(token)) return fail("That doesn't look like a Sketchfab API token.", 400);

  // 1. Ask Sketchfab for short-lived signed download links (fixed host, id validated above)
  let links: Record<string, { url?: string; size?: number } | undefined>;
  try {
    const res = await fetch(`https://api.sketchfab.com/v3/models/${uid}/download`, {
      headers: { Authorization: `Token ${token}`, Accept: "application/json", "User-Agent": "ScrapifyBot/1.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 401) return fail("Sketchfab rejected that API token. Check it and try again.", 401);
    if (res.status === 403) {
      return fail("Sketchfab won't let this account download that model. The author may have disabled downloads.", 403);
    }
    if (res.status === 404) return fail("Sketchfab couldn't find that model, or it isn't downloadable.", 404);
    if (res.status === 429) return fail("Sketchfab is rate limiting downloads. Wait a bit and try again.", 429);
    if (!res.ok) return fail(`Sketchfab responded with ${res.status}.`, 502);
    links = await res.json();
  } catch {
    return fail("Couldn't reach Sketchfab.", 502);
  }

  const chosen = links[format];
  if (!chosen?.url) {
    const available = FORMATS.filter((f) => links[f]?.url);
    return fail(
      available.length
        ? `This model isn't offered as ${format}. Available: ${available.join(", ")}.`
        : "Sketchfab returned no download links for this model.",
      404
    );
  }
  if (!/^https:\/\//i.test(chosen.url)) return fail("Sketchfab returned an unexpected download link.", 502);

  // 2. Stream the signed file to the browser (the token is not sent to the file host)
  try {
    const { res } = await safeOpen(chosen.url, { headers: { "User-Agent": "ScrapifyBot/1.0" }, timeoutMs: 30_000 });
    if (!res.ok || !res.body) {
      await res.body?.cancel().catch(() => {});
      return fail(`The file host responded with ${res.status}.`, 502);
    }
    const length = Number(res.headers.get("content-length") ?? chosen.size ?? 0);
    if (length > MAX_BYTES) {
      await res.body.cancel().catch(() => {});
      return fail(`Model is ${(length / 1048576).toFixed(0)} MB; the limit is ${MAX_BYTES / 1048576} MB.`, 413);
    }

    let sent = 0;
    const capped = res.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          sent += chunk.byteLength;
          if (sent > MAX_BYTES) {
            controller.error(new Error("Download exceeded the size limit."));
            return;
          }
          controller.enqueue(chunk);
        },
      })
    );

    const base = (params.get("name") ?? "sketchfab-model").replace(/[^\w.\- ]+/g, "_").replace(/\.[a-z0-9]{2,5}$/i, "").trim().slice(0, 100) || "sketchfab-model";
    const isUsdz = format === "usdz";
    const name = `${base}${isUsdz ? ".usdz" : ".zip"}`;
    const out: Record<string, string> = {
      "Content-Type": isUsdz ? "model/vnd.usdz+zip" : "application/zip",
      "Content-Disposition": `attachment; filename="${name.replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    };
    // fetch() decompresses; only forward the length when it still matches the body we send
    const encoded = (res.headers.get("content-encoding") ?? "").toLowerCase();
    if (length > 0 && (!encoded || encoded === "identity")) out["Content-Length"] = String(length);
    return new NextResponse(capped, { status: 200, headers: out });
  } catch (error) {
    if (error instanceof UnsafeUrlError) return fail(error.message, 400);
    return fail(error instanceof Error ? error.message : "Unknown error.", 502);
  }
}
