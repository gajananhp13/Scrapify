export interface ScrapedLink {
  text?: string;
  href?: string;
}

export interface ScrapedImage {
  src?: string;
  alt?: string;
}

export interface ScrapedVideo {
  src: string;
  /** "file" = direct video file, "stream" = HLS/DASH manifest, "embed" = third-party player */
  kind: 'file' | 'stream' | 'embed';
  /** e.g. YouTube, Vimeo, or the file format (MP4) */
  provider?: string;
  poster?: string;
  title?: string;
}

export interface ScrapedModel {
  src: string;
  /** "file" = direct 3D model file, "embed" = third-party viewer (Sketchfab, Matterport, ...) */
  kind: 'file' | 'embed';
  /** File format (GLB, OBJ, ...) or the embed provider (Sketchfab) */
  format?: string;
  /** iOS Quick Look file (usdz) offered alongside a glTF/GLB, when the page declares one */
  iosSrc?: string;
  poster?: string;
  title?: string;
  /** Details looked up from the host's public API (currently Sketchfab) */
  info?: {
    author?: string;
    license?: string;
    faces?: number;
    vertices?: number;
    /** false = the author has disabled downloads; there is no file to fetch */
    downloadable?: boolean;
    pageUrl?: string;
  };
}

export interface ScrapedDataTable {
  id: string; // Unique ID for the table, e.g., "table-1"
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface ScrapedData {
  url: string;
  scrapedAt: string; // ISO string
  title?: string;
  meta: {
    description?: string;
    keywords?: string; // Comma-separated string or array of strings
  };
  headings: {
    h1: string[];
    h2: string[];
    h3: string[];
    h4: string[];
    h5: string[];
    h6: string[];
  };
  paragraphs: string[];
  links: ScrapedLink[];
  images: ScrapedImage[];
  videos?: ScrapedVideo[]; // optional: older history items predate video scraping
  models?: ScrapedModel[]; // optional: older history items predate 3D model scraping
  tables: ScrapedDataTable[];
  jsonLd: any[]; // Array of parsed JSON-LD objects
  aiSummary?: string;
  aiContentType?: string;
}

export interface ScrapeHistoryItem extends ScrapedData {
  id: string; // Unique ID for the history item, typically timestamp based
}
