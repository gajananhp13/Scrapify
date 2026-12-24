import { NextRequest, NextResponse } from "next/server";
import { safeOpen, UnsafeUrlError } from "@/lib/safe-fetch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 200 * 1024 * 1024; // 200 MB per model
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const MODEL_EXTS = ["glb", "gltf", "usdz", "usdc", "obj", "fbx", "stl", "ply", "dae", "3ds", "3mf", "splat", "ksplat", "vrm", "blend", "step", "stp"];

const TYPE_BY_EXT: Record<string, string> = {
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
  usdz: "model/vnd.usdz+zip",
  obj: "model/obj",
  stl: "model/stl",
  "3mf": "model/3mf",
  ply: "application/octet-stream",
};

/** Content types a 3D file may legitimately come back as; HTML/JSON pages are rejected. */
function looksLikeModel(contentType: string, ext: string): boolean {
  if (contentType.startsWith("model/")) return true;
  if (contentType === "application/octet-stream" || contentType === "binary/octet-stream") return true;
  if (contentType === "application/zip" || contentType === "application/x-zip-compressed") return ext === "usdz";
  if (contentType === "application/json") return ext === "gltf";
  if (contentType === "text/plain") return ["obj", "stl", "ply", "dae", "gltf"].includes(ext);
  if (contentType === "application/xml" || contentType === "text/xml") return ext === "dae";
  // Some CDNs mislabel model files; accept when the URL clearly says it's one and it isn't a web page.
  return MODEL_EXTS.includes(ext) && !/^(text\/html|application\/xhtml)/.test(contentType) && !contentType.startsWith("image/");
}

function extOf(url: string): string {
  try {
    const last = new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
    return (last.match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? "").toLowerCase();
  } catch {
    return "";
  }
}

function fileName(url: string, ext: string, requested: string | null): string {
  const clean = (s: string) => s.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, " ").trim().slice(0, 120);
  let base = requested ? clean(requested) : "";
  if (!base) {
    try {
      const last = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() ?? "");
      base = clean(last.replace(/\.[a-z0-9]{2,5}$/i, ""));
    } catch {}
  }
  base = (base || "model").replace(/\.[a-z0-9]{2,5}$/i, "");
  return `${base}.${ext || "glb"}`;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const target = params.get("url");
  if (!target) return NextResponse.json({ error: "The url parameter is required." }, { status: 400 });

  // inline=1 serves the bytes for the in-page 3D preview (same-origin, so no CORS trouble)
  const inline = params.get("inline") === "1";

  const headers: Record<string, string> = { "User-Agent": UA, Accept: "model/*,application/octet-stream,*/*;q=0.8" };
  const page = params.get("page");
  if (page && /^https?:\/\//i.test(page)) headers.Referer = page;

  try {
    const { url, res } = await safeOpen(target, { headers });
    if (!res.ok || !res.body) {
      await res.body?.cancel().catch(() => {});
      return NextResponse.json({ error: `The host responded with ${res.status}.` }, { status: 502 });
    }

    const ext = extOf(url);
    if (!MODEL_EXTS.includes(ext)) {
      await res.body.cancel().catch(() => {});
      return NextResponse.json({ error: "That URL doesn't point at a recognised 3D model file." }, { status: 415 });
    }

    const contentType = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!looksLikeModel(contentType, ext)) {
      await res.body.cancel().catch(() => {});
      return NextResponse.json(
        { error: `That URL isn't a downloadable 3D model (it returned ${contentType || "an unknown type"}).` },
        { status: 415 }
      );
    }

    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > MAX_BYTES) {
      await res.body.cancel().catch(() => {});
      return NextResponse.json(
        { error: `Model is ${(length / 1048576).toFixed(0)} MB; the limit is ${MAX_BYTES / 1048576} MB.` },
        { status: 413 }
      );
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

    const name = fileName(url, ext, params.get("name"));
    const out: Record<string, string> = {
      "Content-Type": TYPE_BY_EXT[ext] ?? "application/octet-stream",
      "Cache-Control": inline ? "private, max-age=300" : "no-store",
      "X-Content-Type-Options": "nosniff",
    };
    if (!inline) {
      out["Content-Disposition"] = `attachment; filename="${name.replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`;
    }
    // If the host compressed the response, fetch() already decompressed it, so the upstream
    // Content-Length (the compressed size) would truncate the body. Only forward it when unencoded.
    const encoded = (res.headers.get("content-encoding") ?? "").toLowerCase();
    if (length > 0 && (!encoded || encoded === "identity")) out["Content-Length"] = String(length);
    return new NextResponse(capped, { status: 200, headers: out });
  } catch (error) {
    if (error instanceof UnsafeUrlError) return NextResponse.json({ error: error.message }, { status: 400 });
    const message = error instanceof Error ? error.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
