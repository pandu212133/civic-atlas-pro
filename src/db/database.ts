import Dexie, { type Table } from 'dexie';
import type {
  AIAnalysisRecord,
  AIProcessingJobRecord,
  ArticleClusterRecord,
  BookmarkRecord,
  ClaimRecord,
  ConstitutionalProvisionRecord,
  EncryptedCredentialRecord,
  ExportHistoryRecord,
  ExtractedArticleRecord,
  FeedHealthRecord,
  FlashcardRecord,
  GovernmentSchemeRecord,
  HighlightRecord,
  NewsEventRecord,
  NoteRecord,
  PersonalityRecord,
  PlaceInNewsRecord,
  PYQRecord,
  PracticeQuestionRecord,
  PreferencesRecord,
  RawArticleRecord,
  ReadingProgressRecord,
  ReportIndexRecord,
  ResearchChatRecord,
  ReviewScheduleRecord,
  SourceEvidenceRecord,
  SourceRecord,
  SyllabusTopicRecord,
  UsageQuotaRecord,
} from '../types/domain';

export class CivicAtlasDatabase extends Dexie {
  sources!: Table<SourceRecord, string>;
  feedHealth!: Table<FeedHealthRecord, string>;
  rawArticles!: Table<RawArticleRecord, string>;
  extractedArticles!: Table<ExtractedArticleRecord, string>;
  newsEvents!: Table<NewsEventRecord, string>;
  articleClusters!: Table<ArticleClusterRecord, string>;
  aiAnalyses!: Table<AIAnalysisRecord, string>;
  sourceEvidence!: Table<SourceEvidenceRecord, string>;
  claims!: Table<ClaimRecord, string>;
  syllabusTopics!: Table<SyllabusTopicRecord, string>;
  governmentSchemes!: Table<GovernmentSchemeRecord, string>;
  constitutionalProvisions!: Table<ConstitutionalProvisionRecord, string>;
  reports!: Table<ReportIndexRecord, string>;
  personalities!: Table<PersonalityRecord, string>;
  placesInNews!: Table<PlaceInNewsRecord, string>;
  pyqs!: Table<PYQRecord, string>;
  practiceQuestions!: Table<PracticeQuestionRecord, string>;
  flashcards!: Table<FlashcardRecord, string>;
  highlights!: Table<HighlightRecord, string>;
  notes!: Table<NoteRecord, string>;
  bookmarks!: Table<BookmarkRecord, string>;
  reviewSchedules!: Table<ReviewScheduleRecord, string>;
  readingProgress!: Table<ReadingProgressRecord, string>;
  exportHistory!: Table<ExportHistoryRecord, string>;
  aiProcessingJobs!: Table<AIProcessingJobRecord, string>;
  usageQuotas!: Table<UsageQuotaRecord, string>;
  preferences!: Table<PreferencesRecord, string>;
  encryptedCredentials!: Table<EncryptedCredentialRecord, string>;
  researchChats!: Table<ResearchChatRecord, string>;

  constructor(name = 'CivicAtlasProDB') {
    super(name);

    this.version(1).stores({
      sources: 'id, publisherName, format, language, geography, authority, enabled, isAndhraPradeshFocus',
      feedHealth: 'sourceId, lastAttemptAt, lastSuccessAt, consecutiveFailures',
      rawArticles: 'id, sourceId, canonicalUrl, normalizedTitle, publishedAt, fetchedAt, contentHash, processingState, clusterId, isAndhraPradesh',
      extractedArticles: 'id, canonicalUrl, extractionQuality, extractedAt, contentHash',
      newsEvents: 'id, normalizedTitle, eventDate, updatedAt, geography, upscScore, appscScore, processingState, isAndhraPradesh',
      articleClusters: 'id, eventId, primaryArticleId, fingerprint, updatedAt',
      aiAnalyses: 'id, eventId, contentHash, modelId, createdAt',
      sourceEvidence: 'id, eventId, url, authority, isPrimaryOfficial',
      claims: 'id, eventId, analysisId, category, verified',
      syllabusTopics: 'id, exam, paper, subject, topic',
      governmentSchemes: 'id, name, level, ministryOrDepartment',
      constitutionalProvisions: 'id, articleOrSchedule, part',
      reports: 'id, name, issuingBody, year',
      personalities: 'id, name, geography',
      placesInNews: 'id, name, region, isAndhraPradesh',
      pyqs: 'id, exam, paper, year, subject, isVerifiedOfficialPYQ',
      practiceQuestions: 'id, eventId, exam, questionType, syllabusTag, createdAt',
      flashcards: 'id, eventId, exam, isAndhraPradesh, nextReviewAt, syllabusTag',
      highlights: 'id, articleId, eventId, createdAt',
      notes: 'id, title, eventId, collectionId, updatedAt',
      bookmarks: 'id, targetType, targetId, collectionName, createdAt',
      reviewSchedules: 'id, itemType, itemId, dueAt, completedAt',
      readingProgress: 'id, dateKey, completed, lastReadAt',
      exportHistory: 'id, format, createdAt',
      aiProcessingJobs: 'id, articleId, eventId, state, priorityScore, updatedAt',
      usageQuotas: 'dateKey',
      preferences: 'id',
      encryptedCredentials: 'id',
      researchChats: 'id, updatedAt',
    });

    // Schema v2 adds compound deduplication index on rawArticles [canonicalUrl+sourceId]
    this.version(2)
      .stores({
        rawArticles:
          'id, sourceId, canonicalUrl, normalizedTitle, publishedAt, fetchedAt, contentHash, processingState, clusterId, isAndhraPradesh, [canonicalUrl+sourceId]',
      })
      .upgrade(() => {
        // Non-destructive index upgrade
      });
  }
}

export const db = new CivicAtlasDatabase();

export const DEFAULT_PREFERENCES: PreferencesRecord = {
  id: 'user_preferences',
  theme: 'oled',
  fontSizePx: 16,
  largeAccessibilityText: false,
  reducedMotion: false,
  readingMode: 'standard',
  activeExamFocus: 'Both',
  relayUrl: 'https://civic-atlas-pro-relay.pandu-harry.workers.dev',
  directNvidiaMode: false,
  autoProcessWhenUnlocked: true,
  autoLockMinutes: 20,
  maxArticlesPerCycle: 150,
  sourceConcurrency: 3,
  maxDeepAnalysesPerDay: 20,
  maxInputTokens: 6000,
  maxOutputTokens: 3500,
  maxExtractionBytes: 524288,
  retentionDays: 60,
  scoringWeights: {
    syllabusRelevance: 30,
    policyGovernance: 20,
    staticLinkage: 15,
    evidenceQuality: 15,
    pyqRelevance: 10,
    currentSignificance: 10,
  },
  aiModels: {
    defaultModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    fastModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    reasoningModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    multilingualModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    manualModels: [
      'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
      'nvidia/nemotron-3-ultra-550b-a55b',
      'google/gemma-3-12b-it',
      'mistralai/mistral-large-4-1t-a52b',
    ],
    discoveredModels: [],
    temperature: 0.2,
    topP: 0.9,
  },
  appleShortcutName: 'Civic Atlas Save to Notes',
};

const RETIRED_MODELS = new Set([
  'meta/llama-3.1-70b-instruct',
  'meta/llama-3.1-8b-instruct',
  'deepseek-ai/deepseek-r1',
  'qwen/qwen2.5-72b-instruct',
  'google/gemma-3-4b-it',
  'mistralai/mistral-large-4-1t-a52b',
  'google/gemma-3-12b-it',
]);

export async function getPreferences(): Promise<PreferencesRecord> {
  const existing = await db.preferences.get('user_preferences');
  if (existing) {
    let dirty = false;
    const patched: PreferencesRecord = { ...existing, aiModels: { ...existing.aiModels } };

    if (!patched.relayUrl && patched.directNvidiaMode) {
      patched.relayUrl = DEFAULT_PREFERENCES.relayUrl;
      patched.directNvidiaMode = false;
      dirty = true;
    }
    if (RETIRED_MODELS.has(patched.aiModels.defaultModel)) {
      patched.aiModels.defaultModel = DEFAULT_PREFERENCES.aiModels.defaultModel;
      dirty = true;
    }
    if (RETIRED_MODELS.has(patched.aiModels.fastModel)) {
      patched.aiModels.fastModel = DEFAULT_PREFERENCES.aiModels.fastModel;
      dirty = true;
    }
    if (RETIRED_MODELS.has(patched.aiModels.reasoningModel)) {
      patched.aiModels.reasoningModel = DEFAULT_PREFERENCES.aiModels.reasoningModel;
      dirty = true;
    }
    if (RETIRED_MODELS.has(patched.aiModels.multilingualModel)) {
      patched.aiModels.multilingualModel = DEFAULT_PREFERENCES.aiModels.multilingualModel;
      dirty = true;
    }
    if (dirty) {
      await db.preferences.put(patched);
      return patched;
    }
    return existing;
  }
  await db.preferences.put(DEFAULT_PREFERENCES);
  return DEFAULT_PREFERENCES;
}

export async function requestPersistentStorage(): Promise<{
  supported: boolean;
  persisted: boolean;
  estimateBytes?: number;
  quotaBytes?: number;
}> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { supported: false, persisted: false };
  }
  let persisted = false;
  try {
    if (navigator.storage.persisted) {
      persisted = await navigator.storage.persisted();
    }
    if (!persisted && navigator.storage.persist) {
      persisted = await navigator.storage.persist();
    }
    const estimate = navigator.storage.estimate ? await navigator.storage.estimate() : undefined;
    return {
      supported: true,
      persisted,
      estimateBytes: estimate?.usage,
      quotaBytes: estimate?.quota,
    };
  } catch {
    return { supported: true, persisted: false };
  }
}

export async function validateDatabaseHealth(database: CivicAtlasDatabase = db): Promise<{
  healthy: boolean;
  tableCounts: Record<string, number>;
  errors: string[];
}> {
  const errors: string[] = [];
  const tableCounts: Record<string, number> = {};
  try {
    await database.open();
    for (const table of database.tables) {
      tableCounts[table.name] = await table.count();
    }
    return { healthy: true, tableCounts, errors };
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Unknown IndexedDB error');
    return { healthy: false, tableCounts, errors };
  }
}
