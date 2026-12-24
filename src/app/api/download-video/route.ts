import { NextRequest, NextResponse } from "next/server";
import { createReadStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { assertPublicUrl, safeOpen, UnsafeUrlError } from "@/lib/safe-fetch";
import { downloadWithYtDlp, getCapabilities, normalizeVideoUrl, ToolMissingError } from "@/lib/ytdlp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 500 * 1024 * 1024; // 500 MB per download
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const EXT_BY_TYPE: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/ogg": "ogv",
  "video/quicktime": "mov",
  "video/x-m4v": "m4v",
  "video/x-matroska": "mkv",
  "video/x-msvideo": "avi",
};

const EXT_TYPE: Record<string, string> = {
  mp4: "video/mp4", webm: "video/webm", mkv: "video/x-matroska", mov: "video/quicktime", m4a: "audio/mp4", ts: "video/mp2t",
};

function fileName(url: string, contentType: string, requested: string | null): string {
  const clean = (s: string) => s.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, " ").trim().slice(0, 120);
  let base = requested ? clean(requested) : "";
  let urlExt = "";
  try {
    const last = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() ?? "");
    const m = last.match(/\.([a-z0-9]{2,4})$/i);
    if (m) urlExt = m[1].toLowerCase();
    if (!base) base = clean(last.replace(/\.[a-z0-9]{2,4}$/i, ""));
  } catch {}
  const ext = EXT_BY_TYPE[contentType] ?? (urlExt || "mp4");
  base = (base || "video").replace(/\.[a-z0-9]{2,4}$/i, "");
  return `${base}.${ext}`;
}

/** Embeds, streams and anything else a plain GET can't fetch: let yt-dlp do it. */
async function downloadViaYtDlp(target: string, page: string | null, requestedName: string | null) {
  try {
    const url = (await assertPublicUrl(normalizeVideoUrl(target))).href;
    const referer = page && /^https?:\/\//i.test(page) ? page : undefined;
    const dl = await downloadWithYtDlp(url, { referer, maxBytes: MAX_BYTES });

    const stream = createReadStream(dl.filePath);
    stream.on("close", () => void dl.cleanup());
    const ext = path.extname(dl.fileName).slice(1) || "mp4";
    const base = requestedName ? requestedName.replace(/[^\w.\- ]+/g, "_").trim().slice(0, 120) : dl.fileName.replace(/\.[^.]+$/, "");
    const name = `${base || "video"}.${ext}`;
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      status: 200,
      headers: {
        "Content-Type": EXT_TYPE[ext] ?? "application/octet-stream",
        "Content-Length": String(dl.size),
        "Content-Disposition": `attachment; filename="${name.replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof UnsafeUrlError) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error instanceof ToolMissingError) return NextResponse.json({ error: error.message, code: "tool_missing" }, { status: 501 });
    const message = error instanceof Error ? error.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  if (params.get("capabilities")) {
    const caps = await getCapabilities();
    return NextResponse.json({ ytdlp: caps.ytdlp, ffmpeg: caps.ffmpeg }, { headers: { "Cache-Control": "no-store" } });
  }

  const target = params.get("url");
  if (!target) return NextResponse.json({ error: "The url parameter is required." }, { status: 400 });

  if (params.get("mode") === "ytdlp") return downloadViaYtDlp(target, params.get("page"), params.get("name"));

  const headers: Record<string, string> = { "User-Agent": UA, Accept: "video/*,*/*;q=0.8" };
  // Many hosts block hotlinking without the originating page as Referer.
  const page = params.get("page");
  if (page && /^https?:\/\//i.test(page)) headers.Referer = page;

  try {
    const { url, res } = await safeOpen(target, { headers });
    if (!res.ok || !res.body) {
      await res.body?.cancel().catch(() => {});
      return NextResponse.json({ error: `The video host responded with ${res.status}.` }, { status: 502 });
    }

    const contentType = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const isVideo = contentType.startsWith("video/") || contentType === "application/octet-stream" || contentType === "binary/octet-stream";
    if (!isVideo) {
      await res.body.cancel().catch(() => {});
      return NextResponse.json(
        { error: `That URL isn't a downloadable video file (it returned ${contentType || "an unknown type"}).` },
        { status: 415 }
      );
    }

    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > MAX_BYTES) {
      await res.body.cancel().catch(() => {});
      return NextResponse.json(
        { error: `Video is ${(length / 1048576).toFixed(0)} MB; the limit is ${MAX_BYTES / 1048576} MB.` },
        { status: 413 }
      );
    }

    // Enforce the cap on the stream itself, in case Content-Length was missing or wrong.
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

    const name = fileName(url, contentType, params.get("name"));
    const out: Record<string, string> = {
      "Content-Type": contentType && contentType !== "application/octet-stream" ? contentType : "video/mp4",
      "Content-Disposition": `attachment; filename="${name.replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    };
    if (length > 0) out["Content-Length"] = String(length);
    return new NextResponse(capped, { status: 200, headers: out });
  } catch (error) {
    if (error instanceof UnsafeUrlError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
