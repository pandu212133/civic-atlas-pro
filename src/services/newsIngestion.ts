import { CURATED_SOURCE_REGISTRY } from '../data/sourceRegistry';
import {
  SEED_CONSTITUTIONAL_PROVISIONS,
  SEED_PLACES,
  SEED_REPORTS,
  SEED_SCHEMES,
  SEED_SYLLABUS_TOPICS,
  SEED_VERIFIED_PYQS,
} from '../data/syllabusData';
import { db, getPreferences } from '../db/database';
import { FeedIndexSchema } from '../schemas/validation';
import type {
  AIProcessingJobRecord,
  RawArticleRecord,
  SourceRecord,
} from '../types/domain';
import { extractArticleFromHtml } from './articleExtractor';
import { clusterIncomingArticles } from './clusteringEngine';
import {
  canonicalizeUrl,
  normalizeTitle,
  parseFeedDocument,
  sha256Hex,
  sanitizePublishedDate,
} from './feedParser';

export async function ensureInitialSeedData(): Promise<void> {
  await getPreferences();

  const existingSourcesCount = await db.sources.count();
  if (existingSourcesCount === 0) {
    await db.sources.bulkPut(CURATED_SOURCE_REGISTRY);
  }

  if ((await db.syllabusTopics.count()) === 0) {
    await db.syllabusTopics.bulkPut(SEED_SYLLABUS_TOPICS);
  }
  if ((await db.constitutionalProvisions.count()) === 0) {
    await db.constitutionalProvisions.bulkPut(SEED_CONSTITUTIONAL_PROVISIONS);
  }
  if ((await db.governmentSchemes.count()) === 0) {
    await db.governmentSchemes.bulkPut(SEED_SCHEMES);
  }
  if ((await db.reports.count()) === 0) {
    await db.reports.bulkPut(SEED_REPORTS);
  }
  if ((await db.placesInNews.count()) === 0) {
    await db.placesInNews.bulkPut(SEED_PLACES);
  }
  if ((await db.pyqs.count()) === 0) {
    await db.pyqs.bulkPut(SEED_VERIFIED_PYQS);
  }
}

async function fetchWithRelayFallback(
  targetUrl: string,
  options: {
    relayUrl?: string;
    etag?: string;
    lastModified?: string;
    timeoutMs?: number;
  }
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 12_000);
  const headers: Record<string, string> = {};
  if (options.etag) headers['If-None-Match'] = options.etag;
  if (options.lastModified) headers['If-Modified-Since'] = options.lastModified;

  try {
    try {
      const directResp = await fetch(targetUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      return directResp;
    } catch (directErr) {
      if (!options.relayUrl) throw directErr;
      const relayEndpoint = new URL(options.relayUrl);
      relayEndpoint.pathname = `${relayEndpoint.pathname.replace(/\/$/, '')}/proxy`;
      relayEndpoint.searchParams.set('url', targetUrl);
      const relayResp = await fetch(relayEndpoint.toString(), {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      return relayResp;
    }
  } finally {
    clearTimeout(timer);
  }
}

async function parseDiscoveryApi(source: SourceRecord, rawJson: string) {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  if (source.format === 'crossref') {
    const message = parsed.message as { items?: Array<Record<string, unknown>> } | undefined;
    const items = message?.items ?? [];
    return items
      .map((item) => {
        const title = Array.isArray(item.title) ? String(item.title[0] ?? '') : String(item.title ?? '');
        const url = String(item.URL ?? '');
        return {
          title,
          link: url,
          canonicalUrl: canonicalizeUrl(url),
          publishedAt: sanitizePublishedDate(
            String(((item.created as Record<string, unknown> | undefined)?.['date-time']) ?? '')
          ),
          summarySnippet: `Crossref scholarly work (${String(item['container-title'] ?? 'Journal')}). DOI: ${String(item.DOI ?? '')}`,
          categories: ['Research', 'Crossref'],
        };
      })
      .filter((i) => i.title && i.canonicalUrl);
  }
  if (source.format === 'openalex') {
    const results = (parsed.results as Array<Record<string, unknown>>) ?? [];
    return results
      .map((work) => {
        const title = String(work.title ?? '');
        const url = String(work.id ?? work.doi ?? '');
        return {
          title,
          link: url,
          canonicalUrl: canonicalizeUrl(url),
          publishedAt: sanitizePublishedDate(String(work.publication_date ?? '')),
          summarySnippet: `OpenAlex research work (${String(work.publication_year ?? '')}), cited by ${String(work.cited_by_count ?? 0)}.`,
          categories: ['Research', 'OpenAlex'],
        };
      })
      .filter((i) => i.title && i.canonicalUrl);
  }
  if (source.format === 'gdelt') {
    const articles = (parsed.articles as Array<Record<string, unknown>>) ?? [];
    return articles
      .map((art) => ({
        title: String(art.title ?? ''),
        link: String(art.url ?? ''),
        canonicalUrl: canonicalizeUrl(String(art.url ?? '')),
        publishedAt: sanitizePublishedDate(String(art.seendate ?? '')),
        summarySnippet: `GDELT Global Event Discovery (${String(art.domain ?? '')})`,
        categories: ['GDELT', 'International'],
      }))
      .filter((i) => i.title && i.canonicalUrl);
  }
  return [];
}

export async function syncPrebuiltFeedIndex(): Promise<{
  synced: number;
  duplicates: number;
  generatedAt?: string;
}> {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const indexUrl = `${baseUrl.replace(/\/$/, '')}/feed-index.json`;
  const resp = await fetch(indexUrl, { cache: 'no-cache' });
  if (!resp.ok) {
    return { synced: 0, duplicates: 0 };
  }
  const json = await resp.json();
  const validated = FeedIndexSchema.parse(json);

  const prefs = await getPreferences();
  const sources = await db.sources.toArray();
  const authorityBySource: Record<string, SourceRecord['authority']> = {};
  for (const s of sources) authorityBySource[s.id] = s.authority;

  const incoming: RawArticleRecord[] = [];
  let duplicates = 0;

  const existingUrls = new Set((await db.rawArticles.toArray()).map((a) => a.canonicalUrl));
  for (const item of validated.articles.slice(0, prefs.maxArticlesPerCycle)) {
    const canonical = canonicalizeUrl(item.canonicalUrl || item.originalUrl);
    if (!canonical) continue;
    if (existingUrls.has(canonical)) {
      duplicates += 1;
      continue;
    }
    existingUrls.add(canonical);
    const contentHash = await sha256Hex(`${canonical}|${item.title}|${item.summarySnippet}`);
    incoming.push({
      id: item.id,
      sourceId: item.sourceId,
      publisherName: item.publisherName,
      title: item.title,
      normalizedTitle: normalizeTitle(item.title),
      canonicalUrl: canonical,
      originalUrl: item.originalUrl,
      publishedAt: sanitizePublishedDate(item.publishedAt),
      fetchedAt: new Date().toISOString(),
      language: item.language,
      summarySnippet: item.summarySnippet,
      categories: item.categories,
      contentHash,
      processingState: 'Discovered',
      isAndhraPradesh: item.isAndhraPradesh,
      apTopics: item.apTopics,
      isOfficialDocument: item.isOfficialDocument,
    });
  }

  if (incoming.length > 0) {
    await persistAndClusterArticles(incoming, authorityBySource);
  }

  await db.preferences.update('user_preferences', {
    lastFeedSyncAt: validated.generatedAt,
  });

  return { synced: incoming.length, duplicates, generatedAt: validated.generatedAt };
}

export async function persistAndClusterArticles(
  incoming: RawArticleRecord[],
  authorityBySource: Record<string, SourceRecord['authority']>
): Promise<void> {
  const existingEvents = await db.newsEvents.toArray();
  const existingClusters = await db.articleClusters.toArray();

  const { eventsToPut, clustersToPut, updatedArticles } = await clusterIncomingArticles({
    incoming,
    existingEvents,
    existingClusters,
    authorityBySource,
  });

  const jobs: AIProcessingJobRecord[] = updatedArticles.map((art) => ({
    id: `job_${art.id}`,
    articleId: art.id,
    eventId: art.clusterId,
    state: 'Discovered',
    attempts: 0,
    priorityScore:
      authorityBySource[art.sourceId] === 'primary_govt' ||
      authorityBySource[art.sourceId] === 'regulator_judiciary'
        ? 95
        : art.isAndhraPradesh
        ? 85
        : 70,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));

  await db.transaction(
    'rw',
    [db.rawArticles, db.newsEvents, db.articleClusters, db.aiProcessingJobs],
    async () => {
      await db.rawArticles.bulkPut(updatedArticles);
      await db.newsEvents.bulkPut(eventsToPut);
      await db.articleClusters.bulkPut(clustersToPut);
      await db.aiProcessingJobs.bulkPut(jobs);
    }
  );
}

export async function refreshLiveSources(sourceIds?: string[]): Promise<{
  checked: number;
  succeeded: number;
  newArticles: number;
  errors: Array<{ sourceId: string; message: string }>;
}> {
  const prefs = await getPreferences();
  const allSources = await db.sources.toArray();
  const targetSources = sourceIds
    ? allSources.filter((s) => sourceIds.includes(s.id))
    : allSources.filter((s) => s.enabled);

  const authorityBySource: Record<string, SourceRecord['authority']> = {};
  for (const s of allSources) authorityBySource[s.id] = s.authority;

  const existingUrls = new Set((await db.rawArticles.toArray()).map((a) => a.canonicalUrl));
  const incomingAll: RawArticleRecord[] = [];
  const errors: Array<{ sourceId: string; message: string }> = [];
  let succeeded = 0;

  // Controlled concurrency queue
  const queue = [...targetSources];
  const concurrency = Math.max(1, Math.min(5, prefs.sourceConcurrency));

  async function worker() {
    while (queue.length > 0 && incomingAll.length < prefs.maxArticlesPerCycle) {
      const source = queue.shift();
      if (!source) break;

      const started = performance.now();
      const prevHealth = await db.feedHealth.get(source.id);

      try {
        const resp = await fetchWithRelayFallback(source.feedUrl, {
          relayUrl: prefs.relayUrl || undefined,
          etag: source.etag,
          lastModified: source.lastModified,
        });
        const elapsed = Math.round(performance.now() - started);

        if (resp.status === 304) {
          succeeded += 1;
          await db.feedHealth.put({
            sourceId: source.id,
            lastAttemptAt: new Date().toISOString(),
            lastSuccessAt: new Date().toISOString(),
            httpStatus: 304,
            responseTimeMs: elapsed,
            discoveredCount: prevHealth?.discoveredCount ?? 0,
            duplicateCount: prevHealth?.duplicateCount ?? 0,
            extractionSuccessCount: prevHealth?.extractionSuccessCount ?? 0,
            extractionFailureCount: prevHealth?.extractionFailureCount ?? 0,
            aiSuccessCount: prevHealth?.aiSuccessCount ?? 0,
            consecutiveFailures: 0,
          });
          continue;
        }

        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
        }

        const body = await resp.text();
        const items =
          source.format === 'crossref' || source.format === 'openalex' || source.format === 'gdelt'
            ? await parseDiscoveryApi(source, body)
            : parseFeedDocument(body, source.feedUrl).items;

        let discoveredHere = 0;
        let dupesHere = 0;
        for (const item of items) {
          if (incomingAll.length >= prefs.maxArticlesPerCycle) break;
          if (existingUrls.has(item.canonicalUrl)) {
            dupesHere += 1;
            continue;
          }
          existingUrls.add(item.canonicalUrl);
          const id = `art_${(await sha256Hex(`${source.id}|${item.canonicalUrl}`)).slice(0, 16)}`;
          const contentHash = await sha256Hex(`${item.canonicalUrl}|${item.title}|${item.summarySnippet}`);

          incomingAll.push({
            id,
            sourceId: source.id,
            publisherName: source.publisherName,
            title: item.title,
            normalizedTitle: normalizeTitle(item.title),
            canonicalUrl: item.canonicalUrl,
            originalUrl: item.link,
            publishedAt: item.publishedAt,
            author: 'author' in item && typeof item.author === 'string' ? item.author : undefined,
            fetchedAt: new Date().toISOString(),
            language: source.language === 'te' ? 'te' : source.language === 'hi' ? 'hi' : 'en',
            summarySnippet: item.summarySnippet,
            categories: item.categories.length > 0 ? item.categories : source.topicCategories,
            contentHash,
            processingState: 'Discovered',
            isAndhraPradesh: Boolean(source.isAndhraPradeshFocus),
            isOfficialDocument: source.authority === 'primary_govt' || source.authority === 'regulator_judiciary',
          });
          discoveredHere += 1;
        }

        succeeded += 1;
        await db.sources.update(source.id, {
          lastSuccessfulRefresh: new Date().toISOString(),
          lastValidationDate: new Date().toISOString(),
          errorState: undefined,
          etag: resp.headers.get('etag') ?? source.etag,
          lastModified: resp.headers.get('last-modified') ?? source.lastModified,
        });

        await db.feedHealth.put({
          sourceId: source.id,
          lastAttemptAt: new Date().toISOString(),
          lastSuccessAt: new Date().toISOString(),
          httpStatus: resp.status,
          responseTimeMs: elapsed,
          discoveredCount: (prevHealth?.discoveredCount ?? 0) + discoveredHere,
          duplicateCount: (prevHealth?.duplicateCount ?? 0) + dupesHere,
          extractionSuccessCount: prevHealth?.extractionSuccessCount ?? 0,
          extractionFailureCount: prevHealth?.extractionFailureCount ?? 0,
          aiSuccessCount: prevHealth?.aiSuccessCount ?? 0,
          consecutiveFailures: 0,
        });
      } catch (err) {
        const elapsed = Math.round(performance.now() - started);
        const msg = err instanceof Error ? err.message : 'Network/CORS blocked';
        errors.push({ sourceId: source.id, message: msg });
        await db.sources.update(source.id, {
          lastValidationDate: new Date().toISOString(),
          errorState: msg,
        });
        await db.feedHealth.put({
          sourceId: source.id,
          lastAttemptAt: new Date().toISOString(),
          lastSuccessAt: prevHealth?.lastSuccessAt,
          responseTimeMs: elapsed,
          discoveredCount: prevHealth?.discoveredCount ?? 0,
          duplicateCount: prevHealth?.duplicateCount ?? 0,
          extractionSuccessCount: prevHealth?.extractionSuccessCount ?? 0,
          extractionFailureCount: prevHealth?.extractionFailureCount ?? 0,
          aiSuccessCount: prevHealth?.aiSuccessCount ?? 0,
          consecutiveFailures: (prevHealth?.consecutiveFailures ?? 0) + 1,
          lastError: msg,
        });
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (incomingAll.length > 0) {
    await persistAndClusterArticles(incomingAll, authorityBySource);
  }

  await db.preferences.update('user_preferences', {
    lastFeedSyncAt: new Date().toISOString(),
  });

  return {
    checked: targetSources.length,
    succeeded,
    newArticles: incomingAll.length,
    errors,
  };
}

export async function importManualArticle(options: {
  title: string;
  url?: string;
  pastedText: string;
  publisherName?: string;
  isAndhraPradesh?: boolean;
}): Promise<{ articleId: string; eventId: string }> {
  const cleanUrl = options.url ? canonicalizeUrl(options.url) : '';
  const effectiveUrl = cleanUrl || `https://local.civicatlas.invalid/manual/${Date.now()}`;
  const title = options.title.trim() || 'Manual Research Capture';
  const snippet = options.pastedText.trim().slice(0, 500);
  const articleId = `art_${(await sha256Hex(`manual|${effectiveUrl}|${title}`)).slice(0, 16)}`;
  const contentHash = await sha256Hex(`${effectiveUrl}|${options.pastedText}`);

  const raw: RawArticleRecord = {
    id: articleId,
    sourceId: 'manual-import',
    publisherName: options.publisherName?.trim() || 'User Manual Import',
    title,
    normalizedTitle: normalizeTitle(title),
    canonicalUrl: effectiveUrl,
    originalUrl: effectiveUrl,
    publishedAt: new Date().toISOString(),
    fetchedAt: new Date().toISOString(),
    language: /[\u0C00-\u0C7F]{10,}/.test(options.pastedText) ? 'te' : 'en',
    summarySnippet: snippet,
    categories: options.isAndhraPradesh ? ['Andhra Pradesh', 'Manual'] : ['Manual'],
    contentHash,
    processingState: 'Discovered',
    isAndhraPradesh: Boolean(options.isAndhraPradesh),
  };

  await persistAndClusterArticles([raw], { 'manual-import': 'user_custom' });
  const storedRaw = await db.rawArticles.get(articleId);

  const html = `<article><h1>${title}</h1><p>${options.pastedText
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .join('</p><p>')}</p></article>`;

  const extracted = await extractArticleFromHtml({
    articleId,
    html,
    url: effectiveUrl,
    fallbackTitle: title,
    fallbackSnippet: snippet,
  });
  await db.extractedArticles.put(extracted);

  return {
    articleId,
    eventId: storedRaw?.clusterId ?? '',
  };
}

export async function extractArticleContent(articleId: string): Promise<void> {
  const raw = await db.rawArticles.get(articleId);
  if (!raw) return;
  const existing = await db.extractedArticles.get(articleId);
  if (existing && existing.wordCount > 50) return;

  const prefs = await getPreferences();
  try {
    const resp = await fetchWithRelayFallback(raw.canonicalUrl, {
      relayUrl: prefs.relayUrl || undefined,
      timeoutMs: 10_000,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const contentType = resp.headers.get('content-type') ?? '';
    if (contentType.includes('application/pdf')) {
      const hash = await sha256Hex(`${raw.canonicalUrl}|pdf`);
      await db.extractedArticles.put({
        id: articleId,
        canonicalUrl: raw.canonicalUrl,
        title: raw.title,
        language: raw.language,
        sanitizedHtml: `<p>Official PDF resource linked at <a href="${raw.canonicalUrl}" target="_blank" rel="noopener noreferrer">${raw.canonicalUrl}</a>.</p><p>${raw.summarySnippet}</p>`,
        plainText: `${raw.summarySnippet} [Official PDF Document: ${raw.canonicalUrl}]`,
        wordCount: raw.summarySnippet.split(/\s+/).filter(Boolean).length,
        extractionQuality: 'Metadata only',
        relatedLinks: [],
        extractedAt: new Date().toISOString(),
        contentHash: hash,
      });
      return;
    }

    const html = await resp.text();
    const extracted = await extractArticleFromHtml({
      articleId,
      html,
      url: raw.canonicalUrl,
      fallbackTitle: raw.title,
      fallbackSnippet: raw.summarySnippet,
      maxBytes: prefs.maxExtractionBytes,
    });
    await db.extractedArticles.put(extracted);
  } catch {
    const hash = await sha256Hex(`${raw.canonicalUrl}|${raw.summarySnippet}`);
    await db.extractedArticles.put({
      id: articleId,
      canonicalUrl: raw.canonicalUrl,
      title: raw.title,
      language: raw.language,
      sanitizedHtml: `<p>${raw.summarySnippet || 'Full article extraction unavailable in browser due to publisher CORS/access rules. Use original discovery link.'}</p>`,
      plainText: raw.summarySnippet,
      wordCount: raw.summarySnippet.split(/\s+/).filter(Boolean).length,
      extractionQuality: raw.summarySnippet.length >= 40 ? 'RSS excerpt' : 'Metadata only',
      relatedLinks: [],
      extractedAt: new Date().toISOString(),
      contentHash: hash,
    });
  }
}
