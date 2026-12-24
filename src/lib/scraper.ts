import * as cheerio from 'cheerio';
import type { ScrapedData, ScrapedDataTable, ScrapedLink, ScrapedImage, ScrapedVideo, ScrapedModel } from './types';
import { getVideoInfo } from './ytdlp';
import { X_POST_RE, fetchXPost, xPostToScrape } from './x-post';

// ── 3D models ──
const MODEL_EXTS = 'glb|gltf|usdz|usdc|obj|fbx|stl|ply|dae|3ds|3mf|splat|ksplat|vrm|blend|step|stp';
const MODEL_FILE_RE = new RegExp(`\\.(${MODEL_EXTS})(?:[?#]|$)`, 'i');
const MODEL_EMBED_PROVIDERS: { name: string; pattern: RegExp }[] = [
  // Only the real embed endpoint. Plain /3d-models/ pages are normal links, not viewers.
  { name: 'Sketchfab', pattern: /sketchfab\.com\/models\/[0-9a-f]{32}\/embed/i },
  { name: 'Matterport', pattern: /my\.matterport\.com\/show/i },
  { name: 'Thingiverse', pattern: /thingiverse\.com\/(?:embed|thing:)/i },
  { name: 'Vectary', pattern: /vectary\.com\/viewer/i },
  { name: 'Spline', pattern: /(?:my\.spline\.design|prod\.spline\.design)\//i },
];

function classifyModelUrl(url: string): { kind: ScrapedModel['kind']; format: string } | null {
  const file = url.match(MODEL_FILE_RE);
  if (file) return { kind: 'file', format: file[1].toUpperCase() };
  const embed = MODEL_EMBED_PROVIDERS.find((p) => p.pattern.test(url));
  if (embed) return { kind: 'embed', format: embed.name };
  return null;
}

const SKETCHFAB_UID_RE = /sketchfab\.com\/models\/([0-9a-f]{32})\/embed/i;

/** Sketchfab embeds appear with many tracking/UI query strings; collapse them to one canonical URL. */
function canonicalModelSrc(url: string): string {
  const uid = url.match(SKETCHFAB_UID_RE)?.[1];
  return uid ? `https://sketchfab.com/models/${uid}/embed` : url;
}

/**
 * Looks up public details (author, license, polygon counts, whether downloads are allowed) for a
 * Sketchfab model. Sends only the public model id. Best effort: failures just mean no extra info.
 */
async function fetchSketchfabApi(uid: string): Promise<any | undefined> {
  try {
    const res = await fetch(`https://api.sketchfab.com/v3/models/${uid}`, {
      headers: { 'User-Agent': 'ScrapifyBot/1.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    return res.ok ? await res.json() : undefined;
  } catch {
    return undefined;
  }
}

function sketchfabInfo(d: any): NonNullable<ScrapedModel['info']> {
  return {
    author: d?.user?.displayName,
    license: d?.license?.label,
    faces: typeof d?.faceCount === 'number' ? d.faceCount : undefined,
    vertices: typeof d?.vertexCount === 'number' ? d.vertexCount : undefined,
    downloadable: typeof d?.isDownloadable === 'boolean' ? d.isDownloadable : undefined,
    pageUrl: typeof d?.viewerUrl === 'string' ? d.viewerUrl : undefined,
  };
}

async function lookupSketchfab(src: string): Promise<ScrapedModel['info'] | undefined> {
  const uid = src.match(SKETCHFAB_UID_RE)?.[1];
  const d = uid ? await fetchSketchfabApi(uid) : undefined;
  return d ? sketchfabInfo(d) : undefined;
}

/**
 * Sketchfab sits behind bot protection and sometimes answers page requests with an empty
 * response. For a model page URL we can still build a result from the public API instead.
 */
async function scrapeSketchfabViaApi(pageUrl: string): Promise<Omit<ScrapedData, 'aiSummary' | 'aiContentType' | 'scrapedAt'> | undefined> {
  const uid = pageUrl.match(/sketchfab\.com\/(?:[a-z]{2}\/)?(?:3d-models\/[^?#]*-|models\/)([0-9a-f]{32})/i)?.[1];
  if (!uid) return undefined;
  const d = await fetchSketchfabApi(uid);
  if (!d) return undefined;

  const images: ScrapedImage[] = (d.thumbnails?.images ?? [])
    .slice()
    .sort((a: any, b: any) => (b.width ?? 0) - (a.width ?? 0))
    .slice(0, 3)
    .map((i: any) => ({ src: i.url, alt: d.name }));
  const poster = images[0]?.src;
  const tags: string[] = (d.tags ?? []).map((t: any) => t?.name).filter(Boolean);
  const description: string = typeof d.description === 'string' ? d.description.trim() : '';
  const links: ScrapedLink[] = [];
  if (d.viewerUrl) links.push({ text: d.name, href: d.viewerUrl });
  if (d.user?.profileUrl) links.push({ text: d.user.displayName, href: d.user.profileUrl });

  return {
    url: pageUrl,
    title: `${d.name} - 3D model by ${d.user?.displayName ?? 'unknown'} - Sketchfab`,
    meta: { description: description.slice(0, 300) || undefined, keywords: tags.join(', ') || undefined },
    headings: { h1: [d.name], h2: [], h3: [], h4: [], h5: [], h6: [] },
    paragraphs: description ? [description] : [],
    links,
    images,
    videos: [],
    models: [{
      src: `https://sketchfab.com/models/${uid}/embed`,
      kind: 'embed',
      format: 'Sketchfab',
      title: d.name,
      poster,
      info: sketchfabInfo(d),
    }],
    tables: [],
    jsonLd: [],
  };
}

const EMBED_PROVIDERS: { name: string; pattern: RegExp }[] = [
  { name: 'YouTube', pattern: /(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\//i },
  { name: 'Vimeo', pattern: /vimeo\.com\//i },
  { name: 'Dailymotion', pattern: /dailymotion\.com\//i },
  { name: 'Wistia', pattern: /wistia\.(?:com|net)\//i },
  { name: 'Loom', pattern: /loom\.com\//i },
  { name: 'Twitch', pattern: /twitch\.tv\//i },
  { name: 'Facebook', pattern: /facebook\.com\/plugins\/video/i },
  { name: 'X', pattern: /(?:^|\/\/)(?:www\.|mobile\.)?(?:x|twitter)\.com\/[^/?#]+\/status\/\d+/i },
];


const VIDEO_FILE_RE = /\.(mp4|webm|ogv|ogg|mov|m4v|mkv|avi)(?:[?#]|$)/i;
const STREAM_RE = /\.(m3u8|mpd)(?:[?#]|$)/i;

function classifyVideoUrl(url: string): { kind: ScrapedVideo['kind']; provider?: string } | null {
  const stream = url.match(STREAM_RE);
  if (stream) return { kind: 'stream', provider: stream[1].toLowerCase() === 'mpd' ? 'DASH' : 'HLS' };
  const file = url.match(VIDEO_FILE_RE);
  if (file) return { kind: 'file', provider: file[1].toUpperCase() };
  const embed = EMBED_PROVIDERS.find((p) => p.pattern.test(url));
  if (embed) return { kind: 'embed', provider: embed.name };
  return null;
}

// Helper to fetch HTML content
async function fetchHtml(url: string): Promise<string> {
  try {
    const response = await fetch(url, { headers: { 'User-Agent': 'ScrapifyBot/1.0' } });
    if (!response.ok) {
      // Name the cause when a bot-protection service is what refused us
      const preview = (await response.text().catch(() => '')).slice(0, 5000);
      if (
        [403, 429, 503].includes(response.status) &&
        /just a moment|cf-challenge|challenge-platform|cf-browser-verification|captcha-delivery|px-captcha|_Incapsula_Resource|attention required/i.test(preview + (response.headers.get('server') ?? '') + (response.headers.get('cf-mitigated') ?? ''))
      ) {
        throw new Error(
          `This site is protected by a bot check (HTTP ${response.status}) and refuses automated requests, so Scrapify can't read it. Open it in your own browser, or look for an official API or download option.`
        );
      }
      throw new Error(`HTTP error! status: ${response.status} for URL: ${url}`);
    }
    const body = await response.text();
    // Bot protection often answers with 200/202 and nothing in the body
    if (!body.trim()) {
      throw new Error(`The site returned an empty response (HTTP ${response.status}); it is probably blocking automated requests.`);
    }
    return body;
  } catch (error) {
    console.error(`Error fetching URL ${url}:`, error);
    throw new Error(`Failed to fetch HTML from ${url}. Error: ${(error as Error).message}`);
  }
}

// Helper to make URLs absolute
function makeAbsoluteUrl(base: string, relative?: string): string | undefined {
  if (!relative) return undefined;
  try {
    return new URL(relative, base).href;
  } catch (e) {
    // Invalid URL, maybe a mailto: or tel: link, or just malformed
    return relative; // Return as is
  }
}

export async function scrapeWebPage(pageUrl: string): Promise<Omit<ScrapedData, 'aiSummary' | 'aiContentType' | 'scrapedAt'>> {
  // X / Twitter posts are JS-rendered (the HTML holds nothing), so read the post itself:
  // full text, every image, videos (direct MP4), stats and the quoted post.
  const isXPost = X_POST_RE.test(pageUrl);
  if (isXPost) {
    const post = await fetchXPost(pageUrl);
    if (post) return xPostToScrape(post);
    // …if that's unavailable, fall back to yt-dlp for at least the video (below).
  }
  const xInfoPromise = isXPost ? getVideoInfo(pageUrl) : Promise.resolve(null);

  let html: string;
  try {
    html = await fetchHtml(pageUrl);
  } catch (error) {
    const viaApi = await scrapeSketchfabViaApi(pageUrl);
    if (viaApi) return viaApi;
    if (!isXPost) throw error;
    html = ''; // for X, yt-dlp's answer is enough
  }
  const xInfo = await xInfoPromise;
  const $ = cheerio.load(html);

  const title =
    (xInfo?.title?.trim() || undefined) || // X's own <title> is just "X"
    $('title').first().text().trim() ||
    $('meta[property="og:title"]').attr('content')?.trim() ||
    $('h1').first().text().trim() ||
    xInfo?.title?.trim();

  const metaDescription =
    $('meta[name="description"]').attr('content')?.trim() ||
    $('meta[property="og:description"]').attr('content')?.trim() ||
    xInfo?.description?.trim();
  const metaKeywords = $('meta[name="keywords"]').attr('content')?.trim();

  const headings = { h1: [] as string[], h2: [] as string[], h3: [] as string[], h4: [] as string[], h5: [] as string[], h6: [] as string[] };
  $('h1').each((_, el) => headings.h1.push($(el).text().trim()));
  $('h2').each((_, el) => headings.h2.push($(el).text().trim()));
  $('h3').each((_, el) => headings.h3.push($(el).text().trim()));
  $('h4').each((_, el) => headings.h4.push($(el).text().trim()));
  $('h5').each((_, el) => headings.h5.push($(el).text().trim()));
  $('h6').each((_, el) => headings.h6.push($(el).text().trim()));

  const paragraphs: string[] = [];
  $('p').each((_, el) => {
    const paragraphText = $(el).text().trim();
    if (paragraphText) paragraphs.push(paragraphText);
  });

  const links: ScrapedLink[] = [];
  $('a').each((_, el) => {
    const href = $(el).attr('href');
    const text = $(el).text().trim();
    if (href) {
      links.push({ text, href: makeAbsoluteUrl(pageUrl, href) });
    }
  });

  const images: ScrapedImage[] = [];
  $('img').each((_, el) => {
    const src = $(el).attr('src') || $(el).attr('data-src');
    const alt = $(el).attr('alt');
    if (src) {
      images.push({ src: makeAbsoluteUrl(pageUrl, src), alt: alt?.trim() });
    }
  });
  
  // Add images from <picture><source srcset/></picture>
  $('picture source').each((_, el) => {
    const srcset = $(el).attr('srcset');
    // Basic srcset parsing: take the first URL
    const firstSrc = srcset?.split(',')[0].trim().split(' ')[0];
    if (firstSrc) {
        const imgElement = $(el).siblings('img').first();
        const alt = imgElement.attr('alt');
        images.push({ src: makeAbsoluteUrl(pageUrl, firstSrc), alt: alt?.trim() });
    }
  });
  // Deduplicate images based on src
  const uniqueImages = Array.from(new Map(images.map(img => [img.src, img])).values());


  // ── Videos ──
  const videos: ScrapedVideo[] = [];
  const addVideo = (rawSrc: string | undefined, extra: Partial<ScrapedVideo> = {}, forceKind?: ScrapedVideo['kind']) => {
    const src = makeAbsoluteUrl(pageUrl, rawSrc?.trim());
    if (!src || !/^https?:/i.test(src)) return;
    // 3D viewers (e.g. Sketchfab) advertise themselves through og:video; they belong in the 3D tab
    if (classifyModelUrl(src)) return;
    const info = classifyVideoUrl(src) ?? (forceKind ? { kind: forceKind, provider: undefined } : null);
    if (!info) return;
    videos.push({ src, kind: info.kind, provider: info.provider, ...extra });
  };

  // <video src> and <video><source src></video>
  $('video').each((_, el) => {
    const $v = $(el);
    const poster = makeAbsoluteUrl(pageUrl, $v.attr('poster'));
    const title = ($v.attr('title') || $v.attr('aria-label'))?.trim();
    addVideo($v.attr('src') || $v.attr('data-src'), { poster, title }, 'file');
    $v.find('source').each((_, s) => {
      addVideo($(s).attr('src') || $(s).attr('data-src'), { poster, title }, 'file');
    });
  });

  // <iframe>/<embed> players (YouTube, Vimeo, ...)
  $('iframe, embed').each((_, el) => {
    const src = $(el).attr('src') || $(el).attr('data-src');
    const title = $(el).attr('title')?.trim();
    const abs = makeAbsoluteUrl(pageUrl, src);
    if (abs && EMBED_PROVIDERS.some((p) => p.pattern.test(abs))) addVideo(abs, { title });
  });

  // Open Graph / Twitter player metadata
  const ogPoster = makeAbsoluteUrl(pageUrl, $('meta[property="og:image"]').attr('content'));
  $('meta[property="og:video"], meta[property="og:video:url"], meta[property="og:video:secure_url"], meta[name="twitter:player:stream"]').each((_, el) => {
    addVideo($(el).attr('content'), { poster: ogPoster }, 'file');
  });
  addVideo($('meta[name="twitter:player"]').attr('content'), { poster: ogPoster }, 'embed');

  // Video objects in JSON-LD
  const collectLdVideos = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(collectLdVideos); return; }
    const type = node['@type'];
    const isVideo = type === 'VideoObject' || (Array.isArray(type) && type.includes('VideoObject'));
    if (isVideo) {
      const thumb = Array.isArray(node.thumbnailUrl) ? node.thumbnailUrl[0] : node.thumbnailUrl;
      const extra = { title: typeof node.name === 'string' ? node.name : undefined, poster: makeAbsoluteUrl(pageUrl, typeof thumb === 'string' ? thumb : undefined) };
      if (typeof node.contentUrl === 'string') addVideo(node.contentUrl, extra, 'file');
      if (typeof node.embedUrl === 'string') addVideo(node.embedUrl, extra, 'embed');
    }
    Object.values(node).forEach((v) => { if (v && typeof v === 'object') collectLdVideos(v); });
  };

  // The post's own video (X / Twitter), as reported by yt-dlp. Downloadable via the yt-dlp route.
  if (xInfo) {
    videos.push({
      src: pageUrl,
      kind: 'embed',
      provider: 'X',
      poster: xInfo.thumbnail,
      title: (xInfo.description || xInfo.title)?.trim().slice(0, 140),
    });
    if (paragraphs.length === 0 && xInfo.description) paragraphs.push(xInfo.description.trim());
  }

  // Plain links pointing at video files or video hosts
  $('a[href]').each((_, el) => {
    const abs = makeAbsoluteUrl(pageUrl, $(el).attr('href'));
    if (!abs) return;
    const info = classifyVideoUrl(abs);
    if (info && (info.kind !== 'embed' || /watch\?v=|youtu\.be\/|vimeo\.com\/\d/i.test(abs))) {
      addVideo(abs, { title: $(el).text().trim() || undefined });
    }
  });

  const tables: ScrapedDataTable[] = [];
  $('table').each((tableIndex, tableEl) => {
    const $table = $(tableEl);
    const tableId = $table.attr('id') || `table-${tableIndex + 1}`;
    const caption = $table.find('caption').first().text().trim() || undefined;
    const headers: string[] = [];
    const rows: string[][] = [];

    $table.find('thead tr th, thead tr td').each((_, th) => { // Also check for td in thead
      headers.push($(th).text().trim());
    });
    
    // If no headers in thead, try to get from first tr in tbody
    if (headers.length === 0) {
        $table.find('tbody tr:first-child th, tbody tr:first-child td').each((_, thTd) => {
            headers.push($(thTd).text().trim());
        });
    }


    $table.find('tbody tr').each((_, rowEl) => {
      const rowCells: string[] = [];
      $(rowEl).find('td').each((_, cellEl) => {
        rowCells.push($(cellEl).text().trim());
      });
      if (rowCells.length > 0) { // Only add rows with content
        rows.push(rowCells);
      }
    });
    
    // Only add table if it has some content (headers or rows)
    if (headers.length > 0 || rows.some(row => row.length > 0)) {
        tables.push({ id: tableId, caption, headers, rows });
    }
  });

  const jsonLd: any[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const scriptContent = $(el).html();
      if (scriptContent) {
        jsonLd.push(JSON.parse(scriptContent));
      }
    } catch (e) {
      console.warn('Failed to parse JSON-LD:', e);
    }
  });

  collectLdVideos(jsonLd);

  // Deduplicate videos by src, keeping the first (and merging any poster/title found later)
  const videoMap = new Map<string, ScrapedVideo>();
  for (const v of videos) {
    const prev = videoMap.get(v.src);
    if (!prev) videoMap.set(v.src, v);
    else videoMap.set(v.src, { ...prev, poster: prev.poster ?? v.poster, title: prev.title ?? v.title });
  }
  const uniqueVideos = Array.from(videoMap.values());

  // ── 3D models ──
  const models: ScrapedModel[] = [];
  const addModel = (rawSrc: string | undefined, extra: Partial<ScrapedModel> = {}) => {
    const src = makeAbsoluteUrl(pageUrl, rawSrc?.trim());
    if (!src || !/^https?:/i.test(src)) return;
    const info = classifyModelUrl(src);
    if (!info) return;
    models.push({ src: canonicalModelSrc(src), kind: info.kind, format: info.format, ...extra });
  };

  // <model-viewer src ios-src poster> (Google's web component, also used for AR buttons)
  $('model-viewer').each((_, el) => {
    const $m = $(el);
    const poster = makeAbsoluteUrl(pageUrl, $m.attr('poster'));
    const title = ($m.attr('alt') || $m.attr('title') || $m.attr('aria-label'))?.trim();
    const iosSrc = makeAbsoluteUrl(pageUrl, $m.attr('ios-src')?.trim());
    addModel($m.attr('src') || $m.attr('data-src'), { poster, title, iosSrc });
    // A model-viewer with only an ios-src still exposes a usable file
    if (!($m.attr('src') || $m.attr('data-src'))) addModel($m.attr('ios-src'), { poster, title });
  });

  // A-Frame assets: <a-asset-item src>, <a-entity gltf-model="url(...)|#id|url">
  $('a-asset-item').each((_, el) => addModel($(el).attr('src'), { title: $(el).attr('id')?.trim() }));
  $('[gltf-model], [obj-model], [collada-model]').each((_, el) => {
    for (const attr of ['gltf-model', 'obj-model', 'collada-model']) {
      const val = $(el).attr(attr);
      if (!val) continue;
      for (const m of val.matchAll(/(?:url\(\s*)?([^\s()#;,][^\s();,]*)\)?/g)) addModel(m[1]);
    }
  });

  // <object data>, <embed src>, <iframe src> pointing at a model or a 3D viewer
  $('object[data], embed[src], iframe[src], iframe[data-src]').each((_, el) => {
    const $e = $(el);
    addModel($e.attr('data') || $e.attr('src') || $e.attr('data-src'), { title: $e.attr('title')?.trim() });
  });

  // Links to model files (download buttons, "View in 3D" links, AR links)
  $('a[href]').each((_, el) => {
    const $a = $(el);
    const abs = makeAbsoluteUrl(pageUrl, $a.attr('href'));
    if (!abs) return;
    const info = classifyModelUrl(abs);
    // Plain links to embed providers are just normal links; only keep real model files here
    if (info && info.kind === 'file') addModel(abs, { title: $a.text().trim() || $a.attr('download')?.trim() || undefined });
  });

  // Open Graph / Twitter tags that hold a URL to a player or model. Other og: tags (title,
  // description, type...) are free text and must not be read as URLs.
  $('meta[property="og:video"], meta[property="og:video:url"], meta[property="og:video:secure_url"], meta[property="og:3d"], meta[property="og:model"], meta[name="twitter:player"]').each((_, el) => {
    addModel($(el).attr('content'), { poster: ogPoster });
  });

  // schema.org 3DModel in JSON-LD
  const collectLdModels = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(collectLdModels); return; }
    const type = node['@type'];
    const is3d = type === '3DModel' || (Array.isArray(type) && type.includes('3DModel'));
    if (is3d) {
      const urls = [node.contentUrl, node.url, node.embedUrl].filter((u): u is string => typeof u === 'string');
      const img = Array.isArray(node.image) ? node.image[0] : node.image;
      const extra = {
        title: typeof node.name === 'string' ? node.name : undefined,
        poster: makeAbsoluteUrl(pageUrl, typeof img === 'string' ? img : img?.url),
      };
      urls.forEach((u) => addModel(u, extra));
    }
    Object.values(node).forEach((v) => { if (v && typeof v === 'object') collectLdModels(v); });
  };
  collectLdModels(jsonLd);

  // Deduplicate by src, merging any extra info found later
  const modelMap = new Map<string, ScrapedModel>();
  for (const m of models) {
    const prev = modelMap.get(m.src);
    if (!prev) modelMap.set(m.src, m);
    else modelMap.set(m.src, {
      ...prev,
      poster: prev.poster ?? m.poster,
      title: prev.title ?? m.title,
      iosSrc: prev.iosSrc ?? m.iosSrc,
    });
  }
  const uniqueModels = Array.from(modelMap.values());

  // Enrich Sketchfab embeds with public details (author, license, whether downloads are allowed)
  await Promise.all(
    uniqueModels.map(async (m) => {
      if (m.kind !== 'embed' || m.format !== 'Sketchfab') return;
      const info = await lookupSketchfab(m.src);
      if (info) m.info = info;
    })
  );

  return {
    url: pageUrl,
    title,
    meta: {
      description: metaDescription,
      keywords: metaKeywords,
    },
    headings,
    paragraphs,
    links,
    images: uniqueImages,
    videos: uniqueVideos,
    models: uniqueModels,
    tables,
    jsonLd,
  };
}
