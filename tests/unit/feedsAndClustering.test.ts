import { describe, expect, it } from 'vitest';
import {
  canonicalizeUrl,
  discoverFeedsFromHtml,
  generateOpml,
  parseFeedDocument,
  parseOpml,
  sanitizePublishedDate,
} from '../../src/services/feedParser';
import { extractArticleFromHtml, sanitizeHtmlFragment } from '../../src/services/articleExtractor';
import {
  clusterIncomingArticles,
  detectSyndication,
  extractEntitiesAndLocations,
} from '../../src/services/clusteringEngine';
import type { RawArticleRecord } from '../../src/types/domain';

describe('Universal Feed Parser & OPML', () => {
  it('parses valid RSS 2.0 and strips UTM tracking parameters', () => {
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel><title>PIB Releases</title>
        <item>
          <title>Cabinet approves Polavaram Phase-II funding</title>
          <link>https://pib.gov.in/PressReleasePage.aspx?PRID=12345&amp;utm_source=twitter&amp;fbclid=abc</link>
          <pubDate>Thu, 26 Nov 2026 08:00:00 GMT</pubDate>
          <description>&lt;p&gt;Union Cabinet clears funds for Polavaram project in Andhra Pradesh.&lt;/p&gt;</description>
        </item>
      </channel></rss>`;
    const parsed = parseFeedDocument(rss);
    expect(parsed.format).toBe('rss2');
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].canonicalUrl).toBe('https://pib.gov.in/PressReleasePage.aspx?PRID=12345');
  });

  it('parses Atom 1.0 and JSON Feed 1.1', () => {
    const atom = `<?xml version="1.0" encoding="utf-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>Test Atom</title>
        <entry>
          <title>RBI MPC retains Repo Rate</title>
          <link rel="alternate" href="https://rbi.org.in/mpc-2026" />
          <updated>2026-11-26T10:00:00Z</updated>
          <summary>Monetary Policy Committee decision</summary>
        </entry>
      </feed>`;
    expect(parseFeedDocument(atom).format).toBe('atom');

    const jsonFeed = JSON.stringify({
      version: 'https://jsonfeed.org/version/1.1',
      title: 'Policy JSON',
      items: [
        {
          id: '1',
          title: 'SEBI updates green bond framework',
          url: 'https://www.sebi.gov.in/green-bonds',
          date_published: '2026-11-25T12:00:00Z',
          summary: 'New disclosure norms',
        },
      ],
    });
    const jf = parseFeedDocument(jsonFeed);
    expect(jf.format).toBe('jsonfeed');
    expect(jf.items[0].title).toContain('SEBI');
  });

  it('rejects empty feeds and malformed XML cleanly', () => {
    expect(() => parseFeedDocument('   ')).toThrow(/Empty feed/);
    expect(() => parseFeedDocument('<rss><channel><item><title>Broken')).toThrow();
    expect(() => parseFeedDocument('<html><body>Not a feed</body></html>')).toThrow();
  });

  it('sanitizes wildly invalid future or pre-1995 dates', () => {
    const fallback = '2026-11-28T00:00:00.000Z';
    expect(sanitizePublishedDate('2099-01-01T00:00:00Z', fallback)).toBe(fallback);
    expect(sanitizePublishedDate('1970-01-01T00:00:00Z', fallback)).toBe(fallback);
    expect(sanitizePublishedDate('not-a-date', fallback)).toBe(fallback);
  });

  it('supports OPML import/export and HTML feed discovery', () => {
    const opml = `<?xml version="1.0"?><opml version="2.0"><body>
      <outline title="Polity"><outline type="rss" text="The Hindu" xmlUrl="https://www.thehindu.com/news/national/feeder/default.rss" /></outline>
    </body></opml>`;
    const entries = parseOpml(opml);
    expect(entries).toHaveLength(1);
    expect(entries[0].category).toBe('Polity');

    const regenerated = generateOpml([
      {
        id: '1',
        publisherName: 'The Hindu',
        homepage: 'https://www.thehindu.com',
        feedUrl: entries[0].feedUrl,
        format: 'rss2',
        language: 'en',
        geography: 'India',
        topicCategories: ['Polity'],
        authority: 'national_credible',
        pollingIntervalMinutes: 360,
        accessStatus: 'partial_or_excerpt',
        enabled: true,
      },
    ]);
    expect(regenerated).toContain('<opml version="2.0">');

    const html = `<html><head><link rel="alternate" type="application/rss+xml" title="Main RSS" href="/feed.xml" /></head></html>`;
    const found = discoverFeedsFromHtml(html, 'https://example.gov.in');
    expect(found[0].url).toBe('https://example.gov.in/feed.xml');
  });
});

describe('Article Extraction, XSS Defense & Hybrid Clustering', () => {
  it('strips malicious script tags, event handlers, and javascript: links', async () => {
    const malicious = `<html><body><article>
      <h1>RBI Issues Circular</h1>
      <script>window.stolen = localStorage.getItem('x');</script>
      <p onclick="alert(1)">Important monetary policy update for UPSC Economy GS3.</p>
      <a href="javascript:alert('xss')">Bad Link</a>
      <a href="https://rbi.org.in/circular">Official Link</a>
      <img src="x" onerror="fetch('https://evil.example')" />
    </article></body></html>`;

    const extracted = await extractArticleFromHtml({
      articleId: 'art_xss',
      html: malicious,
      url: 'https://rbi.org.in/news',
      fallbackTitle: 'RBI Issues Circular',
      fallbackSnippet: 'Update',
    });

    expect(extracted.sanitizedHtml).not.toContain('<script');
    expect(extracted.sanitizedHtml).not.toContain('onerror');
    expect(extracted.sanitizedHtml).not.toContain('onclick');
    expect(extracted.sanitizedHtml).not.toContain('javascript:');
    expect(sanitizeHtmlFragment('<iframe src="https://evil.com"></iframe><p>Safe</p>')).toBe('<p>Safe</p>');
  });

  it('clusters multi-publisher coverage of the same event and detects syndication + AP topics', async () => {
    const a1: RawArticleRecord = {
      id: 'a1',
      sourceId: 'hindu-ap',
      publisherName: 'The Hindu — AP',
      title: 'Polavaram diaphragm wall works accelerated in Andhra Pradesh',
      normalizedTitle: 'polavaram diaphragm wall works accelerated in andhra pradesh',
      canonicalUrl: canonicalizeUrl('https://thehindu.com/polavaram-1'),
      originalUrl: 'https://thehindu.com/polavaram-1',
      publishedAt: '2026-11-27T08:00:00Z',
      fetchedAt: '2026-11-27T09:00:00Z',
      language: 'en',
      summarySnippet: 'Polavaram irrigation project on Godavari enters key phase in Amaravati review.',
      categories: ['Andhra Pradesh'],
      contentHash: 'hash1',
      processingState: 'Discovered',
    };
    const a2: RawArticleRecord = {
      id: 'a2',
      sourceId: 'deccan-chronicle',
      publisherName: 'Deccan Chronicle',
      title: 'Andhra Pradesh accelerates Polavaram diaphragm wall works on Godavari',
      normalizedTitle: 'andhra pradesh accelerates polavaram diaphragm wall works on godavari',
      canonicalUrl: canonicalizeUrl('https://deccanchronicle.com/polavaram-2'),
      originalUrl: 'https://deccanchronicle.com/polavaram-2',
      publishedAt: '2026-11-27T10:00:00Z',
      fetchedAt: '2026-11-27T11:00:00Z',
      author: 'PTI',
      language: 'en',
      summarySnippet: 'PTI report on Polavaram project works.',
      categories: ['Andhra Pradesh'],
      contentHash: 'hash2',
      processingState: 'Discovered',
    };

    expect(detectSyndication(a2).isSyndicated).toBe(true);
    const meta = extractEntitiesAndLocations(`${a1.title} ${a1.summarySnippet}`);
    expect(meta.isAndhraPradesh).toBe(true);
    expect(meta.apTopics).toContain('Polavaram');

    const clustered = await clusterIncomingArticles({
      incoming: [a1, a2],
      existingEvents: [],
      existingClusters: [],
      authorityBySource: { 'hindu-ap': 'state_ap_credible', 'deccan-chronicle': 'state_ap_credible' },
    });

    expect(clustered.eventsToPut).toHaveLength(1);
    expect(clustered.clustersToPut[0].publishers).toHaveLength(2);
    expect(clustered.eventsToPut[0].versionHistory).toHaveLength(2);
  });
});
