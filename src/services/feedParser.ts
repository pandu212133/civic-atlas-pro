import type { FeedFormat, SourceRecord } from '../types/domain';

export interface ParsedFeedItem {
  title: string;
  link: string;
  canonicalUrl: string;
  publishedAt: string;
  author?: string;
  summarySnippet: string;
  categories: string[];
  language?: 'en' | 'te' | 'hi';
  guid?: string;
}

export interface ParsedFeedResult {
  format: FeedFormat;
  feedTitle: string;
  items: ParsedFeedItem[];
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'ocid',
  'ved',
  'usg',
]);

export function canonicalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = '';
    let result = parsed.toString();
    if (result.endsWith('/') && parsed.pathname !== '/') {
      result = result.slice(0, -1);
    }
    return result;
  } catch {
    return '';
  }
}

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/['"`’‘“”]/g, '')
    .replace(/[^a-z0-9\u0C00-\u0C7F\u0900-\u097F\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizePublishedDate(rawDate: string | null | undefined, fallbackIso?: string): string {
  const now = Date.now();
  const fallback = fallbackIso ?? new Date(now).toISOString();
  if (!rawDate) return fallback;
  const parsed = Date.parse(rawDate.trim());
  if (Number.isNaN(parsed)) return fallback;
  // Reject wildly invalid future dates (> 48h ahead) or pre-1990 epoch errors
  if (parsed > now + 48 * 3600 * 1000 || parsed < Date.UTC(1995, 0, 1)) {
    return fallback;
  }
  return new Date(parsed).toISOString();
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getFirstElementText(parent: Element, selectors: string[]): string {
  for (const selector of selectors) {
    const nodes = parent.getElementsByTagName(selector);
    if (nodes.length > 0 && nodes[0].textContent) {
      return nodes[0].textContent.trim();
    }
    // Try without namespace prefix
    const localName = selector.includes(':') ? selector.split(':')[1] : selector;
    const byLocal = parent.getElementsByTagNameNS('*', localName);
    if (byLocal.length > 0 && byLocal[0].textContent) {
      return byLocal[0].textContent.trim();
    }
  }
  return '';
}

function getAtomLink(entry: Element): string {
  const links = Array.from(entry.getElementsByTagName('link'));
  const alternate = links.find((l) => (l.getAttribute('rel') ?? 'alternate') === 'alternate');
  const target = alternate ?? links[0];
  return target?.getAttribute('href')?.trim() ?? target?.textContent?.trim() ?? '';
}

export function parseFeedDocument(rawText: string, sourceUrl = ''): ParsedFeedResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Empty feed response.');
  }

  // Try JSON Feed 1.0/1.1
  if (trimmed.startsWith('{')) {
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      throw new Error('Invalid JSON feed payload.');
    }
    if (Array.isArray(json.items)) {
      const items: ParsedFeedItem[] = [];
      for (const rawItem of json.items) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const item = rawItem as Record<string, unknown>;
        const title = String(item.title ?? '').trim();
        const url = String(item.url ?? item.external_url ?? '').trim();
        const canonical = canonicalizeUrl(url);
        if (!title || !canonical) continue;
        const summary = stripHtmlTags(
          String(item.summary ?? item.content_text ?? item.content_html ?? '')
        ).slice(0, 600);
        items.push({
          title,
          link: url,
          canonicalUrl: canonical,
          publishedAt: sanitizePublishedDate(String(item.date_published ?? item.date_modified ?? '')),
          author:
            item.author && typeof item.author === 'object'
              ? String((item.author as Record<string, unknown>).name ?? '')
              : undefined,
          summarySnippet: summary,
          categories: Array.isArray(item.tags) ? item.tags.map(String) : [],
          guid: String(item.id ?? canonical),
        });
      }
      return {
        format: 'jsonfeed',
        feedTitle: String(json.title ?? 'JSON Feed'),
        items,
      };
    }
    throw new Error('JSON object is not a recognized JSON Feed.');
  }

  // XML parsing (RSS 2.0, RSS 1.0 RDF, Atom 1.0)
  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error('Malformed XML/RSS feed document.');
  }

  const rootTag = doc.documentElement.tagName.toLowerCase();
  const isAtom = rootTag.endsWith('feed');
  const isRdf = rootTag.endsWith('rdf');

  if (isAtom) {
    const feedTitle = getFirstElementText(doc.documentElement, ['title']) || 'Atom Feed';
    const entries = Array.from(doc.getElementsByTagName('entry'));
    const items: ParsedFeedItem[] = [];
    for (const entry of entries) {
      const title = stripHtmlTags(getFirstElementText(entry, ['title']));
      const link = getAtomLink(entry);
      const canonical = canonicalizeUrl(link);
      if (!title || !canonical) continue;
      const summary = stripHtmlTags(
        getFirstElementText(entry, ['summary', 'content'])
      ).slice(0, 600);
      const publishedAt = sanitizePublishedDate(
        getFirstElementText(entry, ['published', 'updated'])
      );
      const author = getFirstElementText(entry, ['name', 'author']);
      const categories = Array.from(entry.getElementsByTagName('category'))
        .map((c) => c.getAttribute('term') ?? c.textContent ?? '')
        .map((s) => s.trim())
        .filter(Boolean);
      items.push({
        title,
        link,
        canonicalUrl: canonical,
        publishedAt,
        author: author || undefined,
        summarySnippet: summary,
        categories,
        guid: getFirstElementText(entry, ['id']) || canonical,
      });
    }
    return { format: 'atom', feedTitle, items };
  }

  // RSS 2.0 or RSS 1.0 (RDF)
  const channel = doc.getElementsByTagName('channel')[0];
  const feedTitle = channel
    ? getFirstElementText(channel, ['title'])
    : getFirstElementText(doc.documentElement, ['title']) || 'RSS Feed';

  const rawItems = Array.from(doc.getElementsByTagName('item'));
  if (!channel && rawItems.length === 0) {
    throw new Error('Document is neither RSS nor Atom.');
  }

  const isGoogleNews = sourceUrl.includes('news.google.com/rss');
  const format: FeedFormat = isGoogleNews ? 'googlenews' : isRdf ? 'rss1' : 'rss2';
  const items: ParsedFeedItem[] = [];

  for (const item of rawItems) {
    const title = stripHtmlTags(getFirstElementText(item, ['title']));
    const link = getFirstElementText(item, ['link']);
    const canonical = canonicalizeUrl(link);
    if (!title || !canonical) continue;

    const rawDesc = getFirstElementText(item, ['content:encoded', 'description']);
    const summarySnippet = stripHtmlTags(rawDesc).slice(0, 600);
    const pubDate = getFirstElementText(item, ['pubDate', 'dc:date', 'published', 'updated']);
    const author = getFirstElementText(item, ['dc:creator', 'author']);
    const categories = Array.from(item.getElementsByTagName('category'))
      .map((c) => c.textContent?.trim() ?? '')
      .filter(Boolean);

    items.push({
      title,
      link,
      canonicalUrl: canonical,
      publishedAt: sanitizePublishedDate(pubDate),
      author: author || undefined,
      summarySnippet,
      categories,
      guid: getFirstElementText(item, ['guid']) || canonical,
    });
  }

  return { format, feedTitle, items };
}

export function discoverFeedsFromHtml(html: string, baseUrl: string): Array<{ title: string; url: string; type: string }> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const links = Array.from(doc.querySelectorAll('link[rel~="alternate"]'));
  const discovered: Array<{ title: string; url: string; type: string }> = [];

  for (const link of links) {
    const type = (link.getAttribute('type') ?? '').toLowerCase();
    if (
      type.includes('rss') ||
      type.includes('atom') ||
      type.includes('feed+json') ||
      type.includes('xml')
    ) {
      const href = link.getAttribute('href');
      if (!href) continue;
      try {
        const resolved = canonicalizeUrl(new URL(href, baseUrl).toString());
        if (resolved) {
          discovered.push({
            title: link.getAttribute('title') ?? 'Discovered Feed',
            url: resolved,
            type,
          });
        }
      } catch {
        // Ignore malformed relative href
      }
    }
  }
  return discovered;
}

export function parseOpml(opmlXml: string): Array<{ title: string; feedUrl: string; htmlUrl?: string; category?: string }> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(opmlXml, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Invalid OPML XML file.');
  }
  const outlines = Array.from(doc.querySelectorAll('outline[xmlUrl]'));
  const results: Array<{ title: string; feedUrl: string; htmlUrl?: string; category?: string }> = [];

  for (const el of outlines) {
    const feedUrl = canonicalizeUrl(el.getAttribute('xmlUrl') ?? '');
    if (!feedUrl) continue;
    const htmlUrl = canonicalizeUrl(el.getAttribute('htmlUrl') ?? '') || undefined;
    const parentTitle = el.parentElement?.getAttribute('title') ?? el.parentElement?.getAttribute('text') ?? undefined;
    results.push({
      title: el.getAttribute('title') ?? el.getAttribute('text') ?? feedUrl,
      feedUrl,
      htmlUrl,
      category: parentTitle,
    });
  }
  return results;
}

export function generateOpml(sources: SourceRecord[]): string {
  const escapeXml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head>',
    '    <title>Civic Atlas Pro Source Registry</title>',
    `    <dateCreated>${new Date().toUTCString()}</dateCreated>`,
    '  </head>',
    '  <body>',
  ];

  for (const src of sources) {
    lines.push(
      `    <outline type="rss" text="${escapeXml(src.publisherName)}" title="${escapeXml(
        src.publisherName
      )}" xmlUrl="${escapeXml(src.feedUrl)}" htmlUrl="${escapeXml(src.homepage)}" />`
    );
  }
  lines.push('  </body>', '</opml>');
  return lines.join('\n');
}
