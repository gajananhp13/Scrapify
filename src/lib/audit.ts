import * as cheerio from "cheerio";
import { safeGet, type SafeResponse } from "./safe-fetch";
import type { AuditCategory, AuditCheck, AuditReport, AuditStatus, ScraperHaul } from "./audit-types";

/* ─────────────────────────────────────────────────────────────
   PASSIVE SCRAPE-RESISTANCE AUDIT
   Reads only what any visitor's browser would download:
   the page, robots.txt, the sitemap and a few same-origin JS bundles.
   It never calls discovered APIs, bursts requests, or ignores robots.
───────────────────────────────────────────────────────────── */

const MAX_BUNDLES = 6;

const AI_BOTS = [
  "GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "anthropic-ai", "CCBot",
  "Google-Extended", "PerplexityBot", "Bytespider", "Amazonbot", "Applebot-Extended", "meta-externalagent",
];

const SECRET_PATTERNS: { name: string; re: RegExp; severity: "fail" | "warn" }[] = [
  { name: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/g, severity: "fail" },
  { name: "Stripe secret key", re: /\bsk_live_[0-9a-zA-Z]{20,}\b/g, severity: "fail" },
  { name: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g, severity: "fail" },
  { name: "Slack token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, severity: "fail" },
  { name: "Private key", re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g, severity: "fail" },
  { name: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g, severity: "warn" },
];

const HYDRATION_MARKERS = [
  { name: "__NEXT_DATA__", re: /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i },
  { name: "window.__INITIAL_STATE__", re: /__INITIAL_STATE__\s*=\s*([\s\S]{0,4000000}?)<\/script>/i },
  { name: "window.__PRELOADED_STATE__", re: /__PRELOADED_STATE__\s*=\s*([\s\S]{0,4000000}?)<\/script>/i },
  { name: "window.__NUXT__", re: /__NUXT__\s*=\s*([\s\S]{0,4000000}?)<\/script>/i },
  { name: "__APOLLO_STATE__", re: /__APOLLO_STATE__\s*=\s*([\s\S]{0,4000000}?)<\/script>/i },
];

/* ── helpers ─────────────────────────────────────────────── */

const uniq = <T,>(xs: T[]) => Array.from(new Set(xs));
const kb = (s: string) => Math.round(Buffer.byteLength(s, "utf8") / 1024);

function maskEmail(e: string) {
  const [user, domain] = e.split("@");
  return `${user.slice(0, 1)}${"*".repeat(Math.max(2, Math.min(5, user.length - 1)))}@${domain}`;
}
function maskSecret(s: string) {
  return `${s.slice(0, 6)}…${"*".repeat(6)}`;
}

function sameOrigin(a: string, b: string) {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}

interface RobotsGroup { agents: string[]; disallow: string[]; allow: string[] }

function parseRobots(txt: string): { groups: RobotsGroup[]; sitemaps: string[] } {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let cur: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const rawLine of txt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], disallow: [], allow: [] };
        groups.push(cur);
      }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") sitemaps.push(val);
    else if (cur && key === "disallow" && val) cur.disallow.push(val);
    else if (cur && key === "allow" && val) cur.allow.push(val);
  }
  return { groups, sitemaps };
}

/** Is `/` fully disallowed for this bot (own group first, then `*`)? */
function botBlocked(groups: RobotsGroup[], bot: string) {
  const own = groups.find((g) => g.agents.includes(bot.toLowerCase()));
  const g = own ?? groups.find((x) => x.agents.includes("*"));
  return !!g && g.disallow.includes("/") && !g.allow.includes("/");
}

/* ── main ────────────────────────────────────────────────── */

export async function runAudit(inputUrl: string): Promise<AuditReport> {
  const started = Date.now();
  let requests = 0;
  const get = async (u: string, opts?: Parameters<typeof safeGet>[1]) => {
    requests++;
    return safeGet(u, opts);
  };
  const tryGet = async (u: string, opts?: Parameters<typeof safeGet>[1]): Promise<SafeResponse | null> => {
    try {
      return await get(u, opts);
    } catch {
      return null;
    }
  };

  const page = await get(inputUrl);
  const finalUrl = page.url;
  const origin = new URL(finalUrl).origin;
  const html = page.body;
  const h = page.headers;
  const $ = cheerio.load(html);
  const checks: AuditCheck[] = [];
  const add = (c: AuditCheck) => checks.push(c);

  const blockedStatus = [401, 403, 429, 503].includes(page.status);
  const challengeMarkup = /cf-challenge|challenge-platform|captcha-delivery|px-captcha|_Incapsula_Resource|Just a moment\.\.\./i.test(html);
  const botBlockedUs = blockedStatus || challengeMarkup;

  // robots, sitemap and bundles in parallel
  const robotsP = tryGet(`${origin}/robots.txt`, { maxBytes: 500_000 });

  const scriptSrcs = uniq(
    $("script[src]")
      .map((_, el) => $(el).attr("src"))
      .get()
      .map((s) => {
        try {
          return new URL(s, finalUrl).href;
        } catch {
          return "";
        }
      })
      .filter((s) => s && sameOrigin(s, finalUrl))
  ).slice(0, MAX_BUNDLES);
  const bundlesP = Promise.all(scriptSrcs.map((s) => tryGet(s, { maxBytes: 1_500_000 })));

  const robots = await robotsP;
  const robotsOk = !!robots && robots.status === 200 && !/<html/i.test(robots.body.slice(0, 500));
  const parsed = robotsOk ? parseRobots(robots!.body) : { groups: [], sitemaps: [] };

  const sitemapUrl = parsed.sitemaps.find((s) => sameOrigin(s, finalUrl)) ?? `${origin}/sitemap.xml`;
  const [sitemap, bundles] = await Promise.all([tryGet(sitemapUrl, { maxBytes: 2_000_000 }), bundlesP]);
  const bundleBodies = bundles.filter((b): b is SafeResponse => !!b && b.status === 200);
  const allJs = bundleBodies.map((b) => b.body).join("\n");

  /* ── DATA EXPOSURE ─────────────────────────────────────── */

  // Visible text only: inline scripts/styles would produce false positives ("$" in JS, etc.)
  const $text = cheerio.load(html);
  $text("script, style, noscript, template, svg").remove();
  const text = $text("body").text().replace(/\s+/g, " ");
  const mailtos = $("a[href^='mailto:']").map((_, el) => ($(el).attr("href") || "").replace(/^mailto:/i, "").split("?")[0]).get();
  const emailRe = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const emails = uniq(
    [...(text.match(emailRe) ?? []), ...mailtos]
      .map((e) => e.toLowerCase().trim())
      .filter((e) => !/\.(png|jpe?g|gif|svg|webp|avif)$/i.test(e) && !/@(sentry|example)\./.test(e))
  );
  add({
    id: "emails",
    category: "exposure",
    title: "Email addresses in plain HTML",
    status: emails.length === 0 ? "pass" : emails.length < 4 ? "warn" : "fail",
    detail:
      emails.length === 0
        ? "No email addresses were readable in the page source."
        : `${emails.length} email address${emails.length === 1 ? " is" : "es are"} readable by any script, the main target of spam harvesters.`,
    evidence: emails.slice(0, 8).map(maskEmail),
    fix: "Replace published addresses with a contact form, or obfuscate them (render via JS, or encode as HTML entities).",
    weight: 2,
  });

  const tels = uniq($("a[href^='tel:']").map((_, el) => ($(el).attr("href") || "").replace(/^tel:/i, "")).get());
  const intlPhones = uniq(text.match(/\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g) ?? []);
  const phones = uniq([...tels, ...intlPhones]);
  add({
    id: "phones",
    category: "exposure",
    title: "Phone numbers in plain HTML",
    status: phones.length === 0 ? "pass" : "warn",
    detail: phones.length === 0 ? "No phone numbers were found in the page source." : `${phones.length} phone number${phones.length === 1 ? "" : "s"} can be harvested automatically.`,
    evidence: phones.slice(0, 6).map((p) => p.replace(/\d(?=\d{2})/g, "•")),
    fix: "If these numbers are personal, put them behind a click-to-reveal or a contact form.",
    weight: 1,
  });

  const priceRe = /(?:[$€£₹¥]\s?\d[\d,]*(?:\.\d{2})?|\d[\d,]*(?:\.\d{2})?\s?(?:USD|EUR|GBP|INR))/g;
  const prices = (text.match(priceRe) ?? []).length;
  add({
    id: "prices",
    category: "exposure",
    title: "Prices readable without JavaScript",
    status: prices < 5 ? "info" : "warn",
    detail:
      prices === 0
        ? "No prices found in the HTML."
        : `${prices} price value${prices === 1 ? "" : "s"} in plain HTML. Competitor price-monitoring bots can collect these in one request.`,
    fix: "This is normal for shops. Protect it with bot management and rate limits rather than hiding prices from customers.",
    weight: 1,
  });

  let hydrationKb = 0;
  const hydrationHits: string[] = [];
  for (const m of HYDRATION_MARKERS) {
    const hit = html.match(m.re);
    if (hit) {
      const size = kb(hit[1] ?? "");
      hydrationKb += size;
      hydrationHits.push(`${m.name} · ${size} KB`);
    }
  }
  const rscChunks = html.match(/self\.__next_f\.push\(/g)?.length ?? 0;
  if (rscChunks) {
    const size = kb((html.match(/self\.__next_f\.push\([\s\S]*?\)<\/script>/g) ?? []).join(""));
    hydrationKb += size;
    hydrationHits.push(`Next.js RSC payload · ${rscChunks} chunks · ${size} KB`);
  }
  add({
    id: "hydration",
    category: "exposure",
    title: "Embedded state / hydration data",
    status: hydrationKb > 100 ? "fail" : hydrationKb > 25 ? "warn" : "pass",
    detail:
      hydrationHits.length === 0
        ? "No large serialized app state was found in the page."
        : `${hydrationKb} KB of serialized app state ships inside the HTML. A scraper can parse this JSON directly, often getting more fields than the page shows.`,
    evidence: hydrationHits,
    fix: "Send only the fields the page renders. Strip internal IDs, emails and unused fields from server props before serializing.",
    weight: 3,
  });

  const jsonLd = $("script[type='application/ld+json']");
  const ldTypes: string[] = [];
  jsonLd.each((_, el) => {
    try {
      const data = JSON.parse($(el).contents().text());
      const items = Array.isArray(data) ? data : data["@graph"] ?? [data];
      for (const it of items) if (it?.["@type"]) ldTypes.push(String(it["@type"]));
    } catch {
      /* ignore invalid blocks */
    }
  });
  add({
    id: "jsonld",
    category: "exposure",
    title: "Structured data (JSON-LD)",
    status: "info",
    detail:
      jsonLd.length === 0
        ? "No JSON-LD blocks found."
        : `${jsonLd.length} JSON-LD block${jsonLd.length === 1 ? "" : "s"} found. Good for SEO, but it also hands scrapers clean, typed data.`,
    evidence: uniq(ldTypes).slice(0, 10),
    fix: "Keep it for search engines, but don't include fields (stock counts, internal SKUs, cost prices) that you wouldn't want copied.",
    weight: 0,
  });

  const secretHits: { name: string; value: string; severity: "fail" | "warn"; where: string }[] = [];
  for (const p of SECRET_PATTERNS) {
    for (const [src, body] of [["HTML", html], ["JS bundles", allJs]] as const) {
      for (const m of body.match(p.re) ?? []) secretHits.push({ name: p.name, value: m, severity: p.severity, where: src });
    }
  }
  const uniqueSecrets = uniq(secretHits.map((s) => `${s.name}|${s.value}|${s.where}`)).map((k) => secretHits.find((s) => `${s.name}|${s.value}|${s.where}` === k)!);
  const secretStatus: AuditStatus = uniqueSecrets.some((s) => s.severity === "fail") ? "fail" : uniqueSecrets.length ? "warn" : "pass";
  add({
    id: "secrets",
    category: "exposure",
    title: "Leaked keys and secrets",
    status: secretStatus,
    detail:
      uniqueSecrets.length === 0
        ? `No known secret-key patterns found in the HTML or ${bundleBodies.length} JS bundle${bundleBodies.length === 1 ? "" : "s"}.`
        : secretStatus === "fail"
          ? "Server-side secrets are visible to anyone who views source. Treat them as compromised."
          : "Public-style API keys were found. These are often fine if restricted by domain, but check they are.",
    evidence: uniqueSecrets.slice(0, 8).map((s) => `${s.name} in ${s.where}: ${maskSecret(s.value)}`),
    fix: "Rotate any exposed secret now, move it to server-side environment variables, and restrict browser keys by HTTP referrer.",
    weight: 4,
  });

  const comments: string[] = [];
  $("*")
    .contents()
    .each((_, node) => {
      if (node.type === "comment") comments.push((node as unknown as { data: string }).data.trim());
    });
  const sensitiveComments = comments.filter((c) => /password|passwd|secret|api[_-]?key|token|todo|fixme|staging|internal|admin/i.test(c));
  add({
    id: "comments",
    category: "exposure",
    title: "Sensitive HTML comments",
    status: sensitiveComments.length ? "warn" : "pass",
    detail: sensitiveComments.length ? `${sensitiveComments.length} HTML comment${sensitiveComments.length === 1 ? "" : "s"} mention internal terms.` : "No revealing HTML comments found.",
    evidence: sensitiveComments.slice(0, 4).map((c) => (c.length > 90 ? `${c.slice(0, 90)}…` : c)),
    fix: "Strip comments in your production build.",
    weight: 1,
  });

  /* ── BOT DEFENSE (passive signals only) ─────────────────── */

  const cookies = h.get("set-cookie") ?? "";
  const server = (h.get("server") ?? "").toLowerCase();
  const vendors: { name: string; kind: "bot" | "cdn" }[] = [];
  if (h.has("x-datadome") || /datadome=/i.test(cookies)) vendors.push({ name: "DataDome", kind: "bot" });
  if (/_px\w*=/i.test(cookies) || h.has("x-px")) vendors.push({ name: "HUMAN (PerimeterX)", kind: "bot" });
  if (/incap_ses|visid_incap/i.test(cookies) || h.has("x-iinfo")) vendors.push({ name: "Imperva", kind: "bot" });
  if (/_abck=|bm_sz=/i.test(cookies) || h.has("akamai-grn") || server.includes("akamai")) vendors.push({ name: "Akamai", kind: "bot" });
  if (h.has("x-sucuri-id")) vendors.push({ name: "Sucuri", kind: "bot" });
  if (/__cf_bm=/i.test(cookies)) vendors.push({ name: "Cloudflare Bot Management", kind: "bot" });
  if (h.has("cf-ray") || server.includes("cloudflare")) vendors.push({ name: "Cloudflare", kind: "cdn" });
  if (h.has("x-amz-cf-id")) vendors.push({ name: "Amazon CloudFront", kind: "cdn" });
  if (h.has("x-vercel-id")) vendors.push({ name: "Vercel", kind: "cdn" });
  if (h.has("x-fastly-request-id") || /fastly/i.test(h.get("x-served-by") ?? "")) vendors.push({ name: "Fastly", kind: "cdn" });
  const hasBotVendor = vendors.some((v) => v.kind === "bot");
  const hasCdn = vendors.some((v) => v.kind === "cdn");
  add({
    id: "bot-vendor",
    category: "bot-defense",
    title: "Bot-protection layer",
    status: hasBotVendor || botBlockedUs ? "pass" : hasCdn ? "warn" : "fail",
    detail: hasBotVendor
      ? "A dedicated bot-management service is in front of this site."
      : hasCdn
        ? "A CDN is in front of the site, but no bot-management signals were seen."
        : "No CDN or bot-protection service was detected. Requests reach your origin unfiltered.",
    evidence: vendors.map((v) => `${v.name} (${v.kind === "bot" ? "bot management" : "CDN"})`),
    fix: hasCdn
      ? "Turn on your CDN's bot features (e.g. Cloudflare Bot Fight Mode / Super Bot Fight Mode, AWS WAF Bot Control)."
      : "Put the site behind a CDN with bot management, or add a bot-detection layer in middleware.",
    weight: 4,
  });

  add({
    id: "self-identified-bot",
    category: "bot-defense",
    title: "Self-identified bots get full content",
    status: botBlockedUs ? "pass" : "warn",
    detail: botBlockedUs
      ? `Our audit bot, which clearly identifies itself, was challenged or blocked (HTTP ${page.status}).`
      : `Our audit bot announced itself as a bot and still got the full page (HTTP ${page.status}, ${kb(html)} KB).`,
    fix: "Not every bot should be blocked (search engines), but unknown self-declared crawlers can be challenged or rate-limited by user agent.",
    weight: 2,
  });

  const rateHeaders = ["x-ratelimit-limit", "ratelimit-limit", "ratelimit-policy", "x-rate-limit-limit", "retry-after"].filter((k) => h.has(k));
  add({
    id: "rate-limit-headers",
    category: "bot-defense",
    title: "Rate-limit signals",
    status: rateHeaders.length ? "pass" : "info",
    detail: rateHeaders.length
      ? "Rate-limit headers are present, so limits are being enforced somewhere."
      : "No rate-limit headers seen. Limits may still exist. We don't burst-test without proof you own the site.",
    evidence: rateHeaders.map((k) => `${k}: ${h.get(k)}`),
    fix: "Rate-limit per IP and per session at the edge, and return 429 with Retry-After.",
    weight: 1,
  });

  /* ── CRAWLER RULES ─────────────────────────────────────── */

  add({
    id: "robots-present",
    category: "crawler-rules",
    title: "robots.txt present",
    status: robotsOk ? "pass" : "warn",
    detail: robotsOk ? `robots.txt found with ${parsed.groups.length} user-agent group${parsed.groups.length === 1 ? "" : "s"}.` : "No robots.txt. Every crawler will assume it may fetch everything.",
    fix: "Publish a robots.txt that states your crawling policy, even if it allows everything.",
    weight: 1,
  });

  const aiStatus = AI_BOTS.map((b) => ({ bot: b, blocked: robotsOk && botBlocked(parsed.groups, b) }));
  const aiBlocked = aiStatus.filter((a) => a.blocked).length;
  add({
    id: "ai-crawlers",
    category: "crawler-rules",
    title: "AI crawler policy",
    status: aiBlocked === AI_BOTS.length ? "pass" : aiBlocked > 0 ? "info" : "warn",
    detail:
      aiBlocked === 0
        ? "No AI training or answer-engine crawlers are disallowed. Your content is open for AI use."
        : `${aiBlocked} of ${AI_BOTS.length} known AI crawlers are disallowed.`,
    evidence: aiStatus.map((a) => `${a.blocked ? "blocked" : "allowed"} · ${a.bot}`),
    fix: "If you don't want content used for AI, add `User-agent: GPTBot` / `Disallow: /` groups (and the others listed). Note that robots.txt is a request, not enforcement.",
    weight: 1,
  });

  const sensitivePaths = uniq(parsed.groups.flatMap((g) => g.disallow)).filter((p) =>
    /admin|private|internal|backup|staging|secret|\.git|\.env|config|dashboard|wp-admin|phpmyadmin|debug/i.test(p)
  );
  add({
    id: "robots-reveals",
    category: "crawler-rules",
    title: "robots.txt reveals hidden paths",
    status: sensitivePaths.length ? "warn" : "pass",
    detail: sensitivePaths.length
      ? "These Disallow lines advertise exactly where the sensitive areas are. Scrapers and attackers read robots.txt first."
      : "robots.txt doesn't list sensitive-looking paths.",
    evidence: sensitivePaths.slice(0, 10),
    fix: "Protect these paths with authentication and remove them from robots.txt. Use `noindex` headers instead of advertising them.",
    weight: 2,
  });

  let sitemapUrls: number | null = null;
  let sitemapIndex = false;
  if (sitemap && sitemap.status === 200 && /<(urlset|sitemapindex)/i.test(sitemap.body)) {
    sitemapIndex = /<sitemapindex/i.test(sitemap.body);
    sitemapUrls = (sitemap.body.match(/<loc>/gi) ?? []).length;
  }
  add({
    id: "sitemap",
    category: "crawler-rules",
    title: "Sitemap as a crawl list",
    status: sitemapUrls === null ? "info" : sitemapIndex || sitemapUrls > 1000 ? "warn" : "info",
    detail:
      sitemapUrls === null
        ? "No sitemap found at the usual location."
        : sitemapIndex
          ? `A sitemap index lists ${sitemapUrls} child sitemaps, a ready-made list of every page to copy.`
          : `The sitemap lists ${sitemapUrls} URL${sitemapUrls === 1 ? "" : "s"}${sitemapUrls > 1000 ? ", a complete crawl list for scrapers" : ""}.`,
    evidence: [new URL(sitemapUrl).pathname],
    fix: "Sitemaps help SEO, so keep them, but make sure bot management covers the URLs they list, and consider leaving out low-value bulk pages.",
    weight: 1,
  });

  const robotsMeta = ($("meta[name='robots']").attr("content") ?? "") + " " + (h.get("x-robots-tag") ?? "");
  const hasNoAi = /noai|noimageai/i.test(robotsMeta);
  add({
    id: "noai",
    category: "crawler-rules",
    title: "noai / noimageai directives",
    status: hasNoAi ? "pass" : "info",
    detail: hasNoAi ? "The page opts out of AI use via robots directives." : "No `noai` / `noimageai` directive in meta robots or X-Robots-Tag.",
    evidence: robotsMeta.trim() ? [robotsMeta.trim()] : [],
    fix: "Add `X-Robots-Tag: noai, noimageai` if you want to signal an AI opt-out.",
    weight: 0,
  });

  /* ── API SURFACE ───────────────────────────────────────── */

  const endpointRe = /["'`]((?:https?:\/\/[a-z0-9.-]+)?\/(?:api|graphql|v[1-9]|rest|wp-json)(?:\/[A-Za-z0-9_\-.${}:]*)*)["'`]/g;
  const endpoints = uniq(
    [...(html + "\n" + allJs).matchAll(endpointRe)]
      .map((m) => m[1])
      .filter((e) => e.length > 4 && e.length < 140 && !/\.(js|css|png|svg|jpg|woff2?)$/i.test(e))
  );
  const templated = endpoints.filter((e) => /\$\{|:\w+|\{\w+\}/.test(e));
  add({
    id: "endpoints",
    category: "api-surface",
    title: "API endpoints visible in client code",
    status: endpoints.length === 0 ? "pass" : "warn",
    detail:
      endpoints.length === 0
        ? `No API endpoints found in the HTML or ${bundleBodies.length} JS bundle${bundleBodies.length === 1 ? "" : "s"}.`
        : `${endpoints.length} endpoint${endpoints.length === 1 ? "" : "s"} are visible${templated.length ? `, ${templated.length} with ID parameters that may be enumerable` : ""}. Serious scrapers skip the HTML and call these directly.`,
    evidence: endpoints.slice(0, 12),
    fix: "Make sure each endpoint requires auth or a signed token, is rate-limited, and uses non-sequential IDs (UUIDs). We did not call any of them.",
    weight: 3,
  });

  const gql = endpoints.some((e) => /graphql/i.test(e));
  if (gql) {
    add({
      id: "graphql",
      category: "api-surface",
      title: "GraphQL endpoint exposed",
      status: "warn",
      detail: "A GraphQL endpoint is referenced. If introspection is enabled, a scraper can map your whole schema in one query.",
      fix: "Disable introspection in production and add query depth/cost limits.",
      weight: 2,
    });
  }

  const sourceMaps = bundleBodies.filter((b) => /\/\/# sourceMappingURL=(?!data:)/.test(b.body.slice(-500)) || b.headers.has("sourcemap") || b.headers.has("x-sourcemap"));
  add({
    id: "sourcemaps",
    category: "api-surface",
    title: "Public source maps",
    status: sourceMaps.length ? "warn" : "pass",
    detail: sourceMaps.length
      ? `${sourceMaps.length} bundle${sourceMaps.length === 1 ? "" : "s"} point to source maps, which can expose your original source code and internal API logic.`
      : "No bundles reference public source maps.",
    evidence: sourceMaps.map((b) => new URL(b.url).pathname).slice(0, 5),
    fix: "Disable production source maps, or upload them privately to your error tracker instead of serving them.",
    weight: 1,
  });

  const acao = h.get("access-control-allow-origin");
  add({
    id: "cors",
    category: "api-surface",
    title: "Cross-origin access",
    status: acao === "*" ? "warn" : "pass",
    detail: acao === "*" ? "The page allows any website to read it cross-origin (`Access-Control-Allow-Origin: *`)." : "The page doesn't allow arbitrary cross-origin reads.",
    evidence: acao ? [`access-control-allow-origin: ${acao}`] : [],
    fix: "Only send `Access-Control-Allow-Origin` for origins that need it, especially on API routes.",
    weight: 1,
  });

  /* ── SECURITY HEADERS ──────────────────────────────────── */

  const isHttps = finalUrl.startsWith("https://");
  add({
    id: "https",
    category: "headers",
    title: "Served over HTTPS",
    status: isHttps ? "pass" : "fail",
    detail: isHttps ? "The final page is served over HTTPS." : "The page is served over plain HTTP. Anything on it can be read or altered in transit.",
    fix: "Redirect all HTTP traffic to HTTPS and enable HSTS.",
    weight: 2,
  });

  const csp = h.get("content-security-policy") ?? "";
  const headerSet = [
    { name: "Content-Security-Policy", ok: !!csp },
    { name: "Strict-Transport-Security", ok: h.has("strict-transport-security") },
    { name: "X-Frame-Options / frame-ancestors", ok: h.has("x-frame-options") || /frame-ancestors/i.test(csp) },
    { name: "X-Content-Type-Options", ok: (h.get("x-content-type-options") ?? "").toLowerCase() === "nosniff" },
    { name: "Referrer-Policy", ok: h.has("referrer-policy") },
    { name: "Permissions-Policy", ok: h.has("permissions-policy") },
  ];
  const present = headerSet.filter((x) => x.ok).length;
  add({
    id: "security-headers",
    category: "headers",
    title: "Security headers",
    status: present >= 5 ? "pass" : present >= 3 ? "warn" : "fail",
    detail: `${present} of ${headerSet.length} recommended security headers are set.`,
    evidence: headerSet.map((x) => `${x.ok ? "present" : "missing"} · ${x.name}`),
    fix: "Add the missing headers at your CDN or framework config (in Next.js: `headers()` in next.config).",
    weight: 2,
  });

  const powered = h.get("x-powered-by");
  add({
    id: "fingerprint",
    category: "headers",
    title: "Technology fingerprinting",
    status: powered ? "warn" : "pass",
    detail: powered ? `\`X-Powered-By: ${powered}\` tells every bot exactly what stack you run.` : "No X-Powered-By header leaks your stack.",
    fix: "Remove X-Powered-By (Next.js: `poweredByHeader: false`).",
    weight: 1,
  });

  /* ── SCORE ─────────────────────────────────────────────── */

  const pts = (s: AuditStatus) => (s === "pass" ? 1 : s === "warn" ? 0.5 : 0);
  const scored = checks.filter((c) => c.status !== "info" && c.weight > 0);
  const totalW = scored.reduce((n, c) => n + c.weight, 0);
  const score = totalW ? Math.round((scored.reduce((n, c) => n + pts(c.status) * c.weight, 0) / totalW) * 100) : 0;
  const grade: AuditReport["grade"] = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "F";

  const cats: AuditCategory[] = ["exposure", "bot-defense", "crawler-rules", "api-surface", "headers"];
  const categoryScores = cats.map((category) => {
    const cs = scored.filter((c) => c.category === category);
    const w = cs.reduce((n, c) => n + c.weight, 0);
    return {
      category,
      score: w ? Math.round((cs.reduce((n, c) => n + pts(c.status) * c.weight, 0) / w) * 100) : null,
      checks: checks.filter((c) => c.category === category).length,
    };
  });

  const counts = { pass: 0, warn: 0, fail: 0, info: 0 } as Record<AuditStatus, number>;
  for (const c of checks) counts[c.status]++;

  const haul: ScraperHaul = {
    links: $("a[href]").length,
    images: $("img").length,
    emails: emails.length,
    phones: phones.length,
    prices,
    jsonLdBlocks: jsonLd.length,
    hydrationKb,
    endpoints: endpoints.length,
    sitemapUrls: sitemapIndex ? null : sitemapUrls,
  };

  let copyEstimate: string | null = null;
  if (!sitemapIndex && sitemapUrls && sitemapUrls > 20 && !hasBotVendor && !botBlockedUs) {
    const mins = sitemapUrls / 10 / 60; // a naive script at 10 requests/second
    copyEstimate = mins < 1 ? "under a minute" : mins < 90 ? `about ${Math.round(mins)} minute${Math.round(mins) === 1 ? "" : "s"}` : `about ${Math.round(mins / 60)} hours`;
  }

  const order: Record<AuditStatus, number> = { fail: 0, warn: 1, pass: 2, info: 3 };
  checks.sort((a, b) => order[a.status] - order[b.status] || b.weight - a.weight);

  return {
    url: inputUrl,
    finalUrl,
    host: new URL(finalUrl).host,
    httpStatus: page.status,
    fetchedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    requestsMade: requests,
    score,
    grade,
    counts,
    categoryScores,
    haul,
    copyEstimate,
    checks,
  };
}
