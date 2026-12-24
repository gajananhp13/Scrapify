import type { ScrapedImage, ScrapedVideo } from "./types";

/* ─────────────────────────────────────────────────────────────
   X / Twitter post extraction.
   x.com is a JS app (the HTML holds no post), and X's own embed
   endpoints are locked down, so we read the post through the open-source
   FixTweet API (api.fxtwitter.com). Only the public post URL is sent.
───────────────────────────────────────────────────────────── */

export const X_POST_RE = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([^/?#]+)\/status\/(\d+)/i;

export interface XPost {
  url: string;
  text: string;
  createdAt?: string;
  lang?: string;
  author: { name: string; handle: string; avatar?: string; verified?: boolean };
  stats: { replies?: number; reposts?: number; likes?: number; views?: number; bookmarks?: number };
  images: ScrapedImage[];
  videos: ScrapedVideo[];
  quote?: { url: string; author: string; text: string; images: ScrapedImage[]; videos: ScrapedVideo[] };
  replyingTo?: string;
}

function mediaOf(m: any, byline: string): { images: ScrapedImage[]; videos: ScrapedVideo[] } {
  const images: ScrapedImage[] = [];
  const videos: ScrapedVideo[] = [];
  const all: any[] = m?.all ?? [...(m?.photos ?? []), ...(m?.videos ?? [])];
  let n = 0;
  for (const item of all) {
    if (item.type === "photo" && item.url) {
      n++;
      images.push({ src: item.url, alt: (item.altText || item.alt_text || `Image ${n} from ${byline}`).trim() });
    } else if ((item.type === "video" || item.type === "gif") && item.url) {
      // best progressive MP4 (highest bitrate) so it downloads directly, no yt-dlp needed
      const mp4s = (item.variants ?? item.formats ?? [])
        .filter((v: any) => /mp4/i.test(v.content_type ?? v.container ?? "") && v.url)
        .sort((a: any, b: any) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
      const src: string = mp4s[0]?.url ?? item.url;
      const res = item.width && item.height ? `${item.width}×${item.height}` : "";
      videos.push({
        src,
        kind: "file",
        provider: item.type === "gif" ? "X · GIF" : "X · MP4",
        poster: item.thumbnail_url,
        title: [item.type === "gif" ? "Animated GIF" : "Video", res, item.duration ? `${Math.round(item.duration)}s` : ""]
          .filter(Boolean)
          .join(" · "),
      });
      if (item.thumbnail_url) images.push({ src: item.thumbnail_url, alt: `Video thumbnail from ${byline}` });
    }
  }
  return { images, videos };
}

/** Shape an X post as a full scrape result (text, images, videos, stats, structured data). */
export function xPostToScrape(post: XPost) {
  const byline = `${post.author.name} (@${post.author.handle})`;
  const oneLine = post.text.replace(/\s+/g, " ");
  const title = `${byline} on X: “${oneLine.length > 90 ? oneLine.slice(0, 89) + "…" : oneLine}”`;

  const paragraphs = post.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (post.quote?.text) paragraphs.push(`Quoted post by ${post.quote.author}: ${post.quote.text}`);

  const links: { text?: string; href?: string }[] = [
    { text: byline, href: `https://x.com/${post.author.handle}` },
    { text: "Original post", href: post.url },
  ];
  const seen = new Set(links.map((l) => l.href));
  for (const u of post.text.match(/https?:\/\/[^\s)]+/g) ?? []) {
    if (!seen.has(u)) { seen.add(u); links.push({ text: u, href: u }); }
  }
  if (post.quote?.url && !seen.has(post.quote.url)) links.push({ text: `Quoted post by ${post.quote.author}`, href: post.quote.url });
  for (const m of post.text.matchAll(/(^|\s)@(\w{1,15})/g)) {
    const href = `https://x.com/${m[2]}`;
    if (!seen.has(href)) { seen.add(href); links.push({ text: `@${m[2]}`, href }); }
  }

  const stat = (label: string, v?: number) => (typeof v === "number" ? [[label, v.toLocaleString("en-US")]] : []);
  const rows = [
    ...stat("Replies", post.stats.replies), ...stat("Reposts", post.stats.reposts),
    ...stat("Likes", post.stats.likes), ...stat("Bookmarks", post.stats.bookmarks), ...stat("Views", post.stats.views),
  ];

  const images = [...post.images, ...(post.quote?.images ?? [])];
  const videos = [...post.videos, ...(post.quote?.videos ?? [])];

  return {
    url: post.url,
    title,
    meta: { description: oneLine.slice(0, 300), keywords: undefined as string | undefined },
    headings: { h1: [byline], h2: [] as string[], h3: [] as string[], h4: [] as string[], h5: [] as string[], h6: [] as string[] },
    paragraphs,
    links,
    images: Array.from(new Map(images.map((i) => [i.src, i])).values()),
    videos: Array.from(new Map(videos.map((v) => [v.src, v])).values()),
    tables: rows.length ? [{ id: "post-stats", caption: "Post engagement", headers: ["Metric", "Count"], rows }] : [],
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "SocialMediaPosting",
        url: post.url,
        headline: oneLine.slice(0, 110),
        articleBody: post.text,
        datePublished: post.createdAt ? new Date(post.createdAt).toISOString() : undefined,
        inLanguage: post.lang,
        author: { "@type": "Person", name: post.author.name, alternateName: `@${post.author.handle}`, url: `https://x.com/${post.author.handle}`, image: post.author.avatar },
        image: post.images.map((i) => i.src),
        video: post.videos.map((v) => ({ "@type": "VideoObject", contentUrl: v.src, thumbnailUrl: v.poster })),
        interactionStatistic: [
          ["LikeAction", post.stats.likes], ["ShareAction", post.stats.reposts],
          ["CommentAction", post.stats.replies], ["WatchAction", post.stats.views],
        ].filter(([, n]) => typeof n === "number").map(([t, n]) => ({ "@type": "InteractionCounter", interactionType: `https://schema.org/${t}`, userInteractionCount: n })),
      },
    ],
  };
}

export async function fetchXPost(pageUrl: string, timeoutMs = 15_000): Promise<XPost | null> {
  const m = pageUrl.match(X_POST_RE);
  if (!m) return null;
  const [, user, id] = m;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`https://api.fxtwitter.com/${encodeURIComponent(user)}/status/${id}`, {
      headers: { "User-Agent": "ScrapifyBot/1.0", Accept: "application/json" },
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const t = (await res.json())?.tweet;
    if (!t) return null;

    const handle: string = t.author?.screen_name ?? user;
    const byline = `@${handle}`;
    const media = mediaOf(t.media, byline);

    let quote: XPost["quote"];
    if (t.quote) {
      const qh = t.quote.author?.screen_name ?? "unknown";
      const qm = mediaOf(t.quote.media, `@${qh}`);
      quote = { url: t.quote.url, author: `@${qh}`, text: t.quote.text ?? "", images: qm.images, videos: qm.videos };
    }

    return {
      url: t.url ?? pageUrl,
      text: (t.text ?? "").trim(),
      createdAt: t.created_at,
      lang: t.lang,
      author: { name: t.author?.name ?? handle, handle, avatar: t.author?.avatar_url, verified: t.author?.verified },
      stats: { replies: t.replies, reposts: t.retweets, likes: t.likes, views: t.views, bookmarks: t.bookmarks },
      images: media.images,
      videos: media.videos,
      quote,
      replyingTo: t.replying_to ? `@${t.replying_to}` : undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
