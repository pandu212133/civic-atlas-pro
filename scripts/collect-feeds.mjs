#!/usr/bin/env node
/**
 * Civic Atlas Pro — 6-Hour Scheduled Public News Collector
 * Fetches verified public RSS/Atom/Google News feeds, deduplicates by canonical URL,
 * and writes public/feed-index.json (public metadata only; zero user secrets/notes).
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT, 'public', 'feed-index.json');

const PUBLIC_FEEDS = [
  {
    id: 'pib-en-national',
    publisherName: 'Press Information Bureau (PIB) — English',
    url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3',
    language: 'en',
    isAndhraPradesh: false,
    isOfficialDocument: true,
    categories: ['Government Schemes', 'Polity', 'Economy'],
  },
  {
    id: 'pib-te-regional',
    publisherName: 'Press Information Bureau (PIB) — Telugu',
    url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=14&Regid=3',
    language: 'te',
    isAndhraPradesh: true,
    isOfficialDocument: true,
    categories: ['Andhra Pradesh', 'Government Schemes'],
  },
  {
    id: 'rbi-press-releases',
    publisherName: 'Reserve Bank of India — Press Releases',
    url: 'https://rbi.org.in/pressreleases_rss.xml',
    language: 'en',
    isAndhraPradesh: false,
    isOfficialDocument: true,
    categories: ['Economy', 'RBI Monetary Policy'],
  },
  {
    id: 'rbi-publications',
    publisherName: 'Reserve Bank of India — Publications',
    url: 'https://www.rbi.org.in/Publication_rss.xml',
    language: 'en',
    isAndhraPradesh: false,
    isOfficialDocument: true,
    categories: ['Economy', 'Reports & Indices'],
  },
  {
    id: 'sebi-rss',
    publisherName: 'SEBI — Circulars & Orders',
    url: 'https://www.sebi.gov.in/sebirss.xml',
    language: 'en',
    isAndhraPradesh: false,
    isOfficialDocument: true,
    categories: ['Economy', 'Regulation'],
  },
  {
    id: 'hindu-national',
    publisherName: 'The Hindu — National',
    url: 'https://www.thehindu.com/news/national/feeder/default.rss',
    language: 'en',
    isAndhraPradesh: false,
    isOfficialDocument: false,
    categories: ['Polity', 'National'],
  },
  {
    id: 'hindu-editorial',
    publisherName: 'The Hindu — Editorial',
    url: 'https://www.thehindu.com/opinion/editorial/feeder/default.rss',
    language: 'en',
    isAndhraPradesh: false,
    isOfficialDocument: false,
    categories: ['Editorial', 'Mains'],
  },
  {
    id: 'hindu-ap',
    publisherName: 'The Hindu — Andhra Pradesh',
    url: 'https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss',
    language: 'en',
    isAndhraPradesh: true,
    isOfficialDocument: false,
    categories: ['Andhra Pradesh', 'AP Governance'],
  },
  {
    id: 'ie-explained',
    publisherName: 'The Indian Express — Explained',
    url: 'https://indianexpress.com/section/explained/feed/',
    language: 'en',
    isAndhraPradesh: false,
    isOfficialDocument: false,
    categories: ['Explained', 'Polity', 'Economy'],
  },
  {
    id: 'dte-stories',
    publisherName: 'Down To Earth',
    url: 'https://www.downtoearth.org.in/stories.rss',
    language: 'en',
    isAndhraPradesh: false,
    isOfficialDocument: false,
    categories: ['Environment', 'Biodiversity'],
  },
  {
    id: 'livelaw-all',
    publisherName: 'LiveLaw — Supreme Court & Courts',
    url: 'https://www.livelaw.in/google_feeds.xml',
    language: 'en',
    isAndhraPradesh: false,
    isOfficialDocument: false,
    categories: ['Supreme Court', 'Constitution'],
  },
  {
    id: 'gn-ap-policy',
    publisherName: 'AP Pack — Governance, Budget & Polavaram',
    url: 'https://news.google.com/rss/search?q=%22Andhra%20Pradesh%22%20(budget%20OR%20Polavaram%20OR%20Amaravati%20OR%20APPSC)&hl=en-IN&gl=IN&ceid=IN:en',
    language: 'en',
    isAndhraPradesh: true,
    isOfficialDocument: false,
    categories: ['Andhra Pradesh', 'AP Budget', 'Polavaram', 'Amaravati'],
  },
];

function decodeEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalize(rawUrl) {
  try {
    const u = new URL(rawUrl.trim());
    for (const k of Array.from(u.searchParams.keys())) {
      if (k.startsWith('utm_') || k === 'fbclid' || k === 'gclid') u.searchParams.delete(k);
    }
    u.hash = '';
    return u.toString();
  } catch {
    return '';
  }
}

function extractRssItems(xml) {
  const items = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    const block = m[1];
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const contentMatch = block.match(/<content:encoded\b[^>]*>([\s\S]*?)<\/content:encoded>/i);
    const descMatch = block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i);
    const dateMatch = block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i);

    const title = decodeEntities(titleMatch?.[1] ?? '');
    const link = decodeEntities(linkMatch?.[1] ?? '');
    const canonicalUrl = canonicalize(link);
    if (!title || !canonicalUrl) continue;

    const parsedDate = dateMatch?.[1] ? Date.parse(decodeEntities(dateMatch[1])) : NaN;
    const publishedAt = Number.isNaN(parsedDate)
      ? new Date().toISOString()
      : new Date(parsedDate).toISOString();

    const richBody = decodeEntities(contentMatch?.[1] ?? '') || decodeEntities(descMatch?.[1] ?? '');

    items.push({
      title,
      link,
      canonicalUrl,
      summarySnippet: richBody.slice(0, 2400),
      publishedAt,
    });
  }
  return items;
}

async function main() {
  const seenUrls = new Set();
  const articles = [];
  const sourceHealth = [];
  let successfulSources = 0;

  for (const feed of PUBLIC_FEEDS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const resp = await fetch(feed.url, {
        headers: { 'User-Agent': 'CivicAtlasPro-Collector/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!resp.ok) {
        sourceHealth.push({
          sourceId: feed.id,
          httpStatus: resp.status,
          ok: false,
          itemCount: 0,
          error: `HTTP ${resp.status}`,
        });
        continue;
      }

      const xml = await resp.text();
      const parsed = extractRssItems(xml).slice(0, 15);
      successfulSources += 1;
      sourceHealth.push({
        sourceId: feed.id,
        httpStatus: resp.status,
        ok: true,
        itemCount: parsed.length,
      });

      for (const item of parsed) {
        if (seenUrls.has(item.canonicalUrl)) continue;
        seenUrls.add(item.canonicalUrl);
        const hashId = crypto
          .createHash('sha256')
          .update(`${feed.id}|${item.canonicalUrl}`)
          .digest('hex')
          .slice(0, 16);

        articles.push({
          id: `art_${hashId}`,
          sourceId: feed.id,
          publisherName: feed.publisherName,
          title: item.title,
          canonicalUrl: item.canonicalUrl,
          originalUrl: item.link,
          publishedAt: item.publishedAt,
          language: feed.language,
          summarySnippet: item.summarySnippet,
          categories: feed.categories,
          isAndhraPradesh:
            feed.isAndhraPradesh || /andhra|amaravati|polavaram|visakhapatnam/i.test(item.title),
          apTopics: [],
          isOfficialDocument: feed.isOfficialDocument,
        });
      }
    } catch (err) {
      sourceHealth.push({
        sourceId: feed.id,
        ok: false,
        itemCount: 0,
        error: err instanceof Error ? err.message : 'Fetch error',
      });
    }
  }

  const now = new Date();
  const istHour = new Date(now.getTime() + 5.5 * 3600 * 1000).getUTCHours();
  const cycleLabel = `${String(istHour).padStart(2, '0')}:00 IST Cycle`;

  const payload = {
    generatedAt: now.toISOString(),
    cycleLabel,
    totalSourcesChecked: PUBLIC_FEEDS.length,
    successfulSources,
    articles: articles.slice(0, 150),
    sourceHealth,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  console.log(
    `Collected ${payload.articles.length} unique items from ${successfulSources}/${PUBLIC_FEEDS.length} feeds -> ${OUTPUT_PATH}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
