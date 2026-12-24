import { lookup } from "node:dns/promises";
import net from "node:net";

/* ─────────────────────────────────────────────────────────────
   SSRF-guarded fetch.
   Every hop (including redirects) must be http(s) on a normal port
   and resolve only to public IP addresses. Bodies are size-capped
   and every request has a timeout.
───────────────────────────────────────────────────────────── */

export const AUDIT_USER_AGENT = "ScrapifyAudit/1.0 (+passive scrape-resistance audit)";

const ALLOWED_PORTS = new Set(["", "80", "443", "8080", "8443"]);
const BLOCKED_HOST_SUFFIXES = [".local", ".internal", ".localhost", ".lan", ".home.arpa"];

export class UnsafeUrlError extends Error {}

function ipv4ToInt(ip: string) {
  return ip.split(".").reduce((acc, oct) => (acc << 8) + Number(oct), 0) >>> 0;
}

function inV4Range(ip: string, cidr: string) {
  const [base, bits] = cidr.split("/");
  const mask = Number(bits) === 0 ? 0 : (~0 << (32 - Number(bits))) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const PRIVATE_V4 = [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16",
  "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.168.0.0/16", "198.18.0.0/15",
  "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4",
];

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) return PRIVATE_V4.some((c) => inV4Range(ip, c));
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v) || v.startsWith("64:ff9b:") || v.startsWith("2001:db8");
  }
  return true;
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError("That isn't a valid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new UnsafeUrlError("Only http and https URLs can be audited.");
  if (url.username || url.password) throw new UnsafeUrlError("URLs with credentials can't be audited.");
  if (!ALLOWED_PORTS.has(url.port)) throw new UnsafeUrlError("Only standard web ports can be audited.");

  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new UnsafeUrlError("Private or local hosts can't be audited.");
  }

  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addrs.length === 0) throw new UnsafeUrlError(`Couldn't resolve ${host}.`);
  if (addrs.some((a) => isPrivateIp(a.address))) throw new UnsafeUrlError("That host resolves to a private network address.");
  return url;
}

export interface SafeResponse {
  url: string;
  status: number;
  headers: Headers;
  body: string;
  truncated: boolean;
}

async function readCapped(res: Response, maxBytes: number): Promise<{ body: string; truncated: boolean }> {
  if (!res.body) return { body: "", truncated: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      chunks.push(value.slice(0, value.byteLength - (size - maxBytes)));
      truncated = true;
      await reader.cancel().catch(() => {});
      break;
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let o = 0;
  for (const c of chunks) {
    buf.set(c, o);
    o += c.byteLength;
  }
  return { body: new TextDecoder("utf-8", { fatal: false }).decode(buf), truncated };
}

/**
 * GET that returns the live, un-read Response (for streaming large bodies) after
 * following manual, re-validated redirects. The timeout covers only the headers;
 * the caller owns the body and must cap/cancel it.
 */
export async function safeOpen(
  raw: string,
  { timeoutMs = 15_000, maxRedirects = 5, headers = {} }: { timeoutMs?: number; maxRedirects?: number; headers?: Record<string, string> } = {}
): Promise<{ url: string; res: Response }> {
  let current = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = await assertPublicUrl(current);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { redirect: "manual", signal: ctrl.signal, cache: "no-store", headers });
      clearTimeout(timer);
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        current = new URL(res.headers.get("location")!, url).href;
        await res.body?.cancel().catch(() => {});
        continue;
      }
      return { url: url.href, res };
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof UnsafeUrlError) throw e;
      if ((e as Error).name === "AbortError") throw new Error(`Timed out fetching ${url.href}`);
      throw new Error(`Couldn't fetch ${url.href}: ${(e as Error).message}`);
    }
  }
  throw new Error("Too many redirects.");
}

/** GET with manual, re-validated redirects, a timeout and a body cap. */
export async function safeGet(
  raw: string,
  { maxBytes = 3_000_000, timeoutMs = 10_000, maxRedirects = 5 }: { maxBytes?: number; timeoutMs?: number; maxRedirects?: number } = {}
): Promise<SafeResponse> {
  let current = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = await assertPublicUrl(current);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        redirect: "manual",
        signal: ctrl.signal,
        cache: "no-store",
        headers: {
          "User-Agent": AUDIT_USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        current = new URL(res.headers.get("location")!, url).href;
        await res.body?.cancel().catch(() => {});
        continue;
      }
      const { body, truncated } = await readCapped(res, maxBytes);
      return { url: url.href, status: res.status, headers: res.headers, body, truncated };
    } catch (e) {
      if (e instanceof UnsafeUrlError) throw e;
      if ((e as Error).name === "AbortError") throw new Error(`Timed out fetching ${url.href}`);
      throw new Error(`Couldn't fetch ${url.href}: ${(e as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Too many redirects.");
}
