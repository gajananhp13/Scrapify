import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

/* ─────────────────────────────────────────────────────────────
   yt-dlp wrapper for sites a plain GET can't download from
   (YouTube, Vimeo, HLS/DASH streams, ...). Needs the `yt-dlp`
   binary on the server; `ffmpeg` is optional but enables
   best-quality merging and HLS/DASH muxing.
   Override locations with YTDLP_PATH / FFMPEG_PATH.
───────────────────────────────────────────────────────────── */

const YTDLP = process.env.YTDLP_PATH || "yt-dlp";
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";

export class ToolMissingError extends Error {}
export class DownloadError extends Error {}

function probe(cmd: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const p = spawn(cmd, args, { stdio: "ignore", windowsHide: true });
      p.on("error", () => resolve(false));
      p.on("close", (code) => resolve(code === 0));
    } catch {
      resolve(false);
    }
  });
}

let cache: { at: number; ytdlp: boolean; ffmpeg: boolean } | null = null;

export async function getCapabilities() {
  if (cache && Date.now() - cache.at < 60_000) return cache;
  const [ytdlp, ffmpeg] = await Promise.all([probe(YTDLP, ["--version"]), probe(FFMPEG, ["-version"])]);
  cache = { at: Date.now(), ytdlp, ffmpeg };
  return cache;
}

/** Turn embed URLs into the watch URL yt-dlp handles best. */
export function normalizeVideoUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./, "");
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
      const m = u.pathname.match(/^\/(?:embed|v|shorts|live)\/([\w-]{6,})/);
      if (m) return `https://www.youtube.com/watch?v=${m[1]}`;
    }
  } catch {}
  return raw;
}

export interface VideoInfo {
  id?: string;
  title?: string;
  description?: string;
  uploader?: string;
  thumbnail?: string;
  duration?: number;
}

/** Ask yt-dlp what video a page (e.g. an X/Twitter post) holds, without downloading it. */
export async function getVideoInfo(url: string, timeoutMs = 45_000): Promise<VideoInfo | null> {
  const caps = await getCapabilities();
  if (!caps.ytdlp) return null;
  const args = [
    "--ignore-config", "--no-playlist", "--no-warnings", "--skip-download", "-J",
    "--socket-timeout", "15",
    ...(process.env.DENO_PATH ? ["--js-runtimes", `deno:${process.env.DENO_PATH}`] : []),
    "--", url,
  ];
  return new Promise((resolve) => {
    let out = "";
    let settled = false;
    const done = (v: VideoInfo | null) => { if (!settled) { settled = true; clearTimeout(timer); resolve(v); } };
    const p = spawn(YTDLP, args, { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    const timer = setTimeout(() => { p.kill("SIGKILL"); done(null); }, timeoutMs);
    p.stdout.on("data", (d) => { if (out.length < 5_000_000) out += d.toString(); });
    p.on("error", () => done(null));
    p.on("close", (code) => {
      if (code !== 0) return done(null);
      try {
        const j = JSON.parse(out);
        // a post with several videos comes back as a playlist; take the first entry
        const e = Array.isArray(j.entries) && j.entries.length ? j.entries[0] : j;
        done({
          id: e.id, title: e.title, description: e.description ?? j.description,
          uploader: e.uploader ?? j.uploader, thumbnail: e.thumbnail, duration: e.duration,
        });
      } catch { done(null); }
    });
  });
}

export interface Downloaded {
  filePath: string;
  fileName: string;
  size: number;
  cleanup: () => Promise<void>;
}

export async function downloadWithYtDlp(
  url: string,
  { referer, maxBytes, timeoutMs = 10 * 60_000 }: { referer?: string; maxBytes: number; timeoutMs?: number }
): Promise<Downloaded> {
  const caps = await getCapabilities();
  if (!caps.ytdlp) {
    throw new ToolMissingError(
      "yt-dlp isn't installed on the server, so this video type can't be downloaded. Install yt-dlp (and ideally ffmpeg), or set YTDLP_PATH."
    );
  }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "scrapify-vid-"));
  const cleanup = () => fs.rm(dir, { recursive: true, force: true }).catch(() => {});

  // Pick the best quality that fits under the size cap (`<?` keeps formats whose size is unknown).
  const vMax = Math.floor(maxBytes * 0.85 / 1048576);
  const aMax = Math.floor(maxBytes * 0.1 / 1048576);
  const format = caps.ffmpeg
    ? `bv*[filesize<?${vMax}M][filesize_approx<?${vMax}M]+ba[filesize<?${aMax}M]/b[filesize<?${vMax}M]/bv*+ba/b`
    : "b[ext=mp4]/b"; // no ffmpeg: single pre-muxed file
  const args = [
    // YouTube needs a JS runtime to unlock stream URLs (without it some formats 403)
    ...(process.env.DENO_PATH ? ["--js-runtimes", `deno:${process.env.DENO_PATH}`] : []),
    // up to 1080p, preferring H.264/AAC so the .mp4 plays everywhere (not AV1/VP9/Opus)
    ...(caps.ffmpeg ? ["-S", "res:1080,vcodec:h264,acodec:m4a"] : []),
    "--ignore-config",
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "--newline",
    "--socket-timeout", "20",
    "--max-filesize", String(maxBytes),
    "--restrict-filenames",
    "-f", format,
    "-P", dir,
    "-o", "%(title).80B [%(id)s].%(ext)s",
  ];
  if (caps.ffmpeg) {
    args.push("--merge-output-format", "mp4");
    if (process.env.FFMPEG_PATH) args.push("--ffmpeg-location", process.env.FFMPEG_PATH);
  }
  if (referer) args.push("--referer", referer);
  args.push("--", url);
  const finalArgs = args;

  try {
    await new Promise<void>((resolve, reject) => {
      const p = spawn(YTDLP, finalArgs, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
      let stderr = "";
      p.stderr.on("data", (d) => { stderr = (stderr + d.toString()).slice(-4000); });
      const timer = setTimeout(() => { p.kill("SIGKILL"); reject(new DownloadError("Download timed out.")); }, timeoutMs);
      p.on("error", (e) => { clearTimeout(timer); reject(e); });
      p.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0) return resolve();
        const line = stderr.split("\n").map((l) => l.trim()).filter((l) => /ERROR/.test(l)).pop() ?? stderr.trim().split("\n").pop() ?? "";
        const msg = line.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?/, "") || `yt-dlp exited with code ${code}.`;
        reject(new DownloadError(/max-filesize|larger than/i.test(stderr) ? `Video is larger than the ${Math.round(maxBytes / 1048576)} MB limit.` : msg));
      });
    });

    // Ignore partial files and un-merged intermediates like "name.f137.mp4" / "name.f140.m4a"
    const files = (await fs.readdir(dir)).filter((f) => !/\.(part|ytdl|temp)$/i.test(f) && !/\.f[\w-]+\.\w+$/i.test(f));
    if (files.length === 0) throw new DownloadError(`Couldn't produce a download within the ${Math.round(maxBytes / 1048576)} MB limit.`);
    // largest file wins (guards against leftover thumbnails/subtitles)
    const stats = await Promise.all(files.map(async (f) => ({ f, s: (await fs.stat(path.join(dir, f))).size })));
    const best = stats.sort((a, b) => b.s - a.s)[0];
    return { filePath: path.join(dir, best.f), fileName: best.f, size: best.s, cleanup };
  } catch (e) {
    await cleanup();
    if ((e as NodeJS.ErrnoException).code === "ENOENT") {
      cache = null;
      throw new ToolMissingError("yt-dlp isn't installed on the server.");
    }
    throw e;
  }
}
