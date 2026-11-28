import { AP_SPECIALIZED_TOPICS, SEED_SYLLABUS_TOPICS } from '../data/syllabusData';
import type {
  ArticleClusterRecord,
  NewsEventRecord,
  PriorityTier,
  RawArticleRecord,
  SourceAuthority,
} from '../types/domain';
import { normalizeTitle, sha256Hex } from './feedParser';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'in', 'on', 'at', 'for', 'to', 'of', 'and', 'or', 'is', 'are', 'was',
  'were', 'be', 'by', 'with', 'from', 'as', 'that', 'this', 'it', 'its', 'has', 'have',
  'india', 'indian', 'govt', 'government', 'says', 'over', 'after', 'amid', 'new', 'report',
]);

const AP_LOCATION_KEYWORDS = [
  'andhra pradesh', 'amaravati', 'visakhapatnam', 'vizag', 'vijayawada', 'tirupati',
  'guntur', 'kakinada', 'rajahmundry', 'rajamahendravaram', 'kurnool', 'nellore',
  'anantapur', 'kadapa', 'srikakulam', 'vizianagaram', 'eluru', 'ongole', 'machilipatnam',
  'polavaram', 'sriharikota', 'krishnapatnam', 'coringa', 'kolleru', 'pulicat',
  'godavari', 'krishna river', 'rayalaseema', 'uttarandhra', 'apcrda', 'appsc', 'apsdma',
  'ఆంధ్రప్రదేశ్', 'అమరావతి', 'పోలవరం', 'విశాఖపట్నం',
];

const SYNDICATION_MARKERS = ['pti', 'ani', 'ians', 'uni', 'reuters', 'afp', 'ap news', 'press trust of india'];

export function tokenizeSignificant(text: string): Set<string> {
  const norm = normalizeTitle(text);
  const tokens = norm.split(' ').filter((w) => w.length > 2 && !STOPWORDS.has(w));
  return new Set(tokens);
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function extractEntitiesAndLocations(text: string): {
  entities: string[];
  locations: string[];
  isAndhraPradesh: boolean;
  apTopics: string[];
} {
  const lower = text.toLowerCase();
  const locations: string[] = [];
  for (const loc of AP_LOCATION_KEYWORDS) {
    if (lower.includes(loc.toLowerCase())) {
      locations.push(loc);
    }
  }

  // Extract capitalized multi-word or acronym entities (e.g. RBI, SEBI, Supreme Court, ISRO)
  const entityMatches = text.match(/\b(?:[A-Z]{2,6}|[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/g) ?? [];
  const entities = Array.from(new Set(entityMatches.filter((e) => !STOPWORDS.has(e.toLowerCase())))).slice(0, 14);

  const apTopics: string[] = [];
  if (lower.includes('budget') && (lower.includes('andhra') || lower.includes('ap '))) apTopics.push('Andhra Pradesh Budget');
  if (lower.includes('socio-economic survey') || lower.includes('gsdp')) apTopics.push('AP Socio-Economic Survey');
  if (lower.includes('amaravati') || lower.includes('apcrda')) apTopics.push('Amaravati');
  if (lower.includes('polavaram')) apTopics.push('Polavaram');
  if (lower.includes('krishna') || lower.includes('godavari') || lower.includes('brijesh') || lower.includes('kwdt')) {
    apTopics.push('Krishna and Godavari water issues');
  }
  if (lower.includes('port') || lower.includes('gangavaram') || lower.includes('krishnapatnam') || lower.includes('machilipatnam') || lower.includes('ramayapatnam')) {
    apTopics.push('Ports and infrastructure');
  }
  if (lower.includes('coastal') || lower.includes('aquaculture') || lower.includes('blue economy')) {
    apTopics.push('Coastal economy');
  }
  if (lower.includes('solar') || lower.includes('green hydrogen') || lower.includes('renewable') || lower.includes('aperc')) {
    apTopics.push('Renewable energy');
  }
  if (lower.includes('reorganisation act') || lower.includes('special category')) {
    apTopics.push('Andhra Pradesh Reorganisation Act');
  }
  if (lower.includes('cyclone') || lower.includes('flood') || lower.includes('apsdma')) {
    apTopics.push('Disaster management');
  }
  if (lower.includes('welfare') || lower.includes('pension') || lower.includes('talliki') || lower.includes('annadata')) {
    apTopics.push('State welfare schemes');
  }

  const isAndhraPradesh = locations.length > 0 || apTopics.length > 0 || lower.includes('appsc');
  return {
    entities,
    locations,
    isAndhraPradesh,
    apTopics: apTopics.filter((t) => (AP_SPECIALIZED_TOPICS as readonly string[]).includes(t)),
  };
}

export function detectSyndication(article: RawArticleRecord): { isSyndicated: boolean; wire?: string } {
  const combined = `${article.author ?? ''} ${article.summarySnippet}`.toLowerCase();
  for (const wire of SYNDICATION_MARKERS) {
    if (new RegExp(`\\b${wire}\\b`, 'i').test(combined)) {
      return { isSyndicated: true, wire: wire.toUpperCase() };
    }
  }
  return { isSyndicated: false };
}

export function classifyPriorityTier(score: number): PriorityTier {
  if (score >= 85) return 'Essential';
  if (score >= 70) return 'High priority';
  if (score >= 50) return 'Moderate';
  return 'Low priority';
}

export function computeHeuristicExamScores(article: RawArticleRecord, authority: SourceAuthority): {
  upscScore: number;
  appscScore: number;
  syllabusTags: string[];
} {
  const combined = `${article.title} ${article.summarySnippet} ${article.categories.join(' ')}`.toLowerCase();
  const matchedTags = new Set<string>();

  let keywordHits = 0;
  for (const topic of SEED_SYLLABUS_TOPICS) {
    const hits = topic.keywords.filter((kw) => combined.includes(kw.toLowerCase()));
    if (hits.length > 0) {
      matchedTags.add(`${topic.exam}: ${topic.paper} — ${topic.subject}`);
      keywordHits += hits.length;
    }
  }

  const authorityBonus =
    authority === 'primary_govt' || authority === 'regulator_judiciary'
      ? 24
      : authority === 'national_credible' || authority === 'state_ap_credible'
      ? 18
      : 12;

  const baseScore = Math.min(96, 40 + authorityBonus + Math.min(32, keywordHits * 7));
  const apContext = extractEntitiesAndLocations(combined);
  const appscBonus = apContext.isAndhraPradesh ? 14 : 0;

  return {
    upscScore: Math.min(98, baseScore),
    appscScore: Math.min(98, baseScore + appscBonus),
    syllabusTags: Array.from(matchedTags).slice(0, 6),
  };
}

export async function clusterIncomingArticles(options: {
  incoming: RawArticleRecord[];
  existingEvents: NewsEventRecord[];
  existingClusters: ArticleClusterRecord[];
  authorityBySource: Record<string, SourceAuthority>;
}): Promise<{
  eventsToPut: NewsEventRecord[];
  clustersToPut: ArticleClusterRecord[];
  updatedArticles: RawArticleRecord[];
}> {
  const eventsById = new Map<string, NewsEventRecord>(
    options.existingEvents.map((e) => [e.id, { ...e, versionHistory: [...e.versionHistory] }])
  );
  const clustersById = new Map<string, ArticleClusterRecord>(
    options.existingClusters.map((c) => [
      c.id,
      { ...c, articleIds: [...c.articleIds], publishers: [...c.publishers] },
    ])
  );

  const eventsToPut = new Map<string, NewsEventRecord>();
  const clustersToPut = new Map<string, ArticleClusterRecord>();
  const updatedArticles: RawArticleRecord[] = [];

  for (const article of options.incoming) {
    const incomingTokens = tokenizeSignificant(article.title);
    const incomingMeta = extractEntitiesAndLocations(`${article.title} ${article.summarySnippet}`);
    const syndication = detectSyndication(article);
    const articleTime = Date.parse(article.publishedAt) || Date.now();

    let matchedEventId: string | null = null;
    for (const ev of eventsById.values()) {
      const evTime = Date.parse(ev.eventDate) || Date.now();
      const daysApart = Math.abs(articleTime - evTime) / (1000 * 3600 * 24);
      if (daysApart > 4) continue;

      if (ev.normalizedTitle === article.normalizedTitle) {
        matchedEventId = ev.id;
        break;
      }

      const sim = jaccardSimilarity(incomingTokens, tokenizeSignificant(ev.title));
      const cluster = clustersById.get(ev.id);
      const entityOverlap = cluster
        ? cluster.entities.filter((e) => incomingMeta.entities.includes(e)).length
        : 0;

      if (sim >= 0.45 || (sim >= 0.28 && entityOverlap >= 2)) {
        matchedEventId = ev.id;
        break;
      }
    }

    const authority = options.authorityBySource[article.sourceId] ?? 'user_custom';

    if (matchedEventId) {
      const ev = eventsById.get(matchedEventId)!;
      const cluster = clustersById.get(matchedEventId)!;

      if (!cluster.articleIds.includes(article.id)) {
        cluster.articleIds.push(article.id);
        cluster.publishers.push({
          sourceId: article.sourceId,
          publisherName: article.publisherName,
          authority,
          url: article.canonicalUrl,
          isSyndicated: syndication.isSyndicated,
        });
        cluster.entities = Array.from(new Set([...cluster.entities, ...incomingMeta.entities])).slice(0, 18);
        cluster.locations = Array.from(new Set([...cluster.locations, ...incomingMeta.locations]));
        cluster.updatedAt = new Date().toISOString();

        const nextVer = ev.versionHistory.length + 1;
        ev.versionHistory.push({
          version: nextVer,
          updatedAt: new Date().toISOString(),
          changeSummary: `Added ${syndication.isSyndicated ? 'syndicated ' : ''}coverage from ${article.publisherName}`,
          articleIds: [...cluster.articleIds],
        });
        ev.updatedAt = new Date().toISOString();
        if (incomingMeta.isAndhraPradesh) ev.isAndhraPradesh = true;
        ev.apTopics = Array.from(new Set([...ev.apTopics, ...incomingMeta.apTopics]));

        eventsToPut.set(ev.id, ev);
        clustersToPut.set(cluster.id, cluster);
      }

      updatedArticles.push({
        ...article,
        clusterId: ev.id,
        isSyndicated: syndication.isSyndicated,
        syndicatedFrom: syndication.wire,
        isAndhraPradesh: incomingMeta.isAndhraPradesh || ev.isAndhraPradesh,
        apTopics: incomingMeta.apTopics,
      });
    } else {
      const eventId = `evt_${(await sha256Hex(`${article.normalizedTitle}|${article.publishedAt.slice(0, 10)}`)).slice(0, 16)}`;
      const scores = computeHeuristicExamScores(article, authority);
      const geography =
        incomingMeta.isAndhraPradesh
          ? 'Andhra Pradesh'
          : article.categories.some((c) => /international|world|geopolitics/i.test(c))
          ? 'International'
          : 'India';

      const newEvent: NewsEventRecord = {
        id: eventId,
        title: article.title,
        normalizedTitle: article.normalizedTitle,
        eventDate: article.publishedAt,
        updatedAt: new Date().toISOString(),
        geography,
        apTopics: incomingMeta.apTopics,
        syllabusTags: scores.syllabusTags,
        upscScore: scores.upscScore,
        appscScore: scores.appscScore,
        upscPriority: classifyPriorityTier(scores.upscScore),
        appscPriority: classifyPriorityTier(scores.appscScore),
        processingState: article.processingState,
        versionHistory: [
          {
            version: 1,
            updatedAt: new Date().toISOString(),
            changeSummary: `Initial discovery from ${article.publisherName}`,
            articleIds: [article.id],
          },
        ],
        isAndhraPradesh: incomingMeta.isAndhraPradesh || Boolean(article.isAndhraPradesh),
      };

      const newCluster: ArticleClusterRecord = {
        id: eventId,
        eventId,
        primaryArticleId: article.id,
        articleIds: [article.id],
        publishers: [
          {
            sourceId: article.sourceId,
            publisherName: article.publisherName,
            authority,
            url: article.canonicalUrl,
            isSyndicated: syndication.isSyndicated,
          },
        ],
        entities: incomingMeta.entities,
        locations: incomingMeta.locations,
        fingerprint: article.contentHash.slice(0, 16),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      eventsById.set(eventId, newEvent);
      clustersById.set(eventId, newCluster);
      eventsToPut.set(eventId, newEvent);
      clustersToPut.set(eventId, newCluster);

      updatedArticles.push({
        ...article,
        clusterId: eventId,
        isSyndicated: syndication.isSyndicated,
        syndicatedFrom: syndication.wire,
        isAndhraPradesh: newEvent.isAndhraPradesh,
        apTopics: incomingMeta.apTopics,
      });
    }
  }

  return {
    eventsToPut: Array.from(eventsToPut.values()),
    clustersToPut: Array.from(clustersToPut.values()),
    updatedArticles,
  };
}
