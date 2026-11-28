export type ThemeMode = 'light' | 'dark' | 'oled';

export type SourceAuthority =
  | 'primary_govt'
  | 'regulator_judiciary'
  | 'national_credible'
  | 'state_ap_credible'
  | 'international_credible'
  | 'research_academic'
  | 'discovery_aggregator'
  | 'user_custom';

export type FeedFormat =
  | 'rss2'
  | 'rss1'
  | 'atom'
  | 'jsonfeed'
  | 'googlenews'
  | 'gdelt'
  | 'crossref'
  | 'openalex'
  | 'html_meta'
  | 'manual';

export type AccessStatus = 'verified_open' | 'partial_or_excerpt' | 'terms_restricted' | 'discovery_only';

export type ExtractionQuality =
  | 'Full accessible content'
  | 'Partial content'
  | 'RSS excerpt'
  | 'Metadata only'
  | 'Paywalled'
  | 'Blocked'
  | 'Failed';

export type ProcessingState =
  | 'Discovered'
  | 'Extracting'
  | 'AI screening'
  | 'Researching'
  | 'Analyzing'
  | 'Verifying'
  | 'Ready'
  | 'Partial evidence'
  | 'Failed'
  | 'Awaiting API quota'
  | 'Awaiting vault unlock';

export type PriorityTier = 'Essential' | 'High priority' | 'Moderate' | 'Low priority';

export type ReadingMode = 'compact' | 'standard' | 'comprehensive';

export type ExamTarget = 'UPSC' | 'APPSC';

export interface SourceRecord {
  id: string;
  publisherName: string;
  homepage: string;
  feedUrl: string;
  format: FeedFormat;
  language: 'en' | 'te' | 'hi' | 'bilingual';
  geography: 'India' | 'Andhra Pradesh' | 'International' | 'Global Research';
  topicCategories: string[];
  authority: SourceAuthority;
  pollingIntervalMinutes: number;
  accessStatus: AccessStatus;
  enabled: boolean;
  isAndhraPradeshFocus?: boolean;
  lastSuccessfulRefresh?: string;
  lastValidationDate?: string;
  errorState?: string;
  etag?: string;
  lastModified?: string;
  corsRelayRequired?: boolean;
}

export interface FeedHealthRecord {
  sourceId: string;
  lastAttemptAt: string;
  lastSuccessAt?: string;
  httpStatus?: number;
  responseTimeMs: number;
  discoveredCount: number;
  duplicateCount: number;
  extractionSuccessCount: number;
  extractionFailureCount: number;
  aiSuccessCount: number;
  consecutiveFailures: number;
  lastError?: string;
}

export interface RawArticleRecord {
  id: string;
  sourceId: string;
  publisherName: string;
  title: string;
  normalizedTitle: string;
  canonicalUrl: string;
  originalUrl: string;
  publishedAt: string;
  fetchedAt: string;
  author?: string;
  language: 'en' | 'te' | 'hi';
  summarySnippet: string;
  categories: string[];
  contentHash: string;
  isSyndicated?: boolean;
  syndicatedFrom?: string;
  processingState: ProcessingState;
  clusterId?: string;
  isAndhraPradesh?: boolean;
  apTopics?: string[];
  isOfficialDocument?: boolean;
}

export interface ExtractedArticleRecord {
  id: string; // matches rawArticle id
  canonicalUrl: string;
  title: string;
  author?: string;
  publishedAt?: string;
  modifiedAt?: string;
  language: 'en' | 'te' | 'hi';
  sanitizedHtml: string;
  plainText: string;
  wordCount: number;
  extractionQuality: ExtractionQuality;
  relatedLinks: string[];
  extractedAt: string;
  contentHash: string;
}

export interface NewsEventRecord {
  id: string;
  title: string;
  normalizedTitle: string;
  eventDate: string;
  updatedAt: string;
  geography: 'India' | 'Andhra Pradesh' | 'International';
  apTopics: string[];
  syllabusTags: string[];
  upscScore: number;
  appscScore: number;
  upscPriority: PriorityTier;
  appscPriority: PriorityTier;
  manualScoreOverride?: { upsc?: number; appsc?: number };
  processingState: ProcessingState;
  latestAnalysisId?: string;
  versionHistory: Array<{
    version: number;
    updatedAt: string;
    changeSummary: string;
    articleIds: string[];
  }>;
  isAndhraPradesh: boolean;
}

export interface ArticleClusterRecord {
  id: string; // matches eventId
  eventId: string;
  primaryArticleId: string;
  articleIds: string[];
  publishers: Array<{
    sourceId: string;
    publisherName: string;
    authority: SourceAuthority;
    url: string;
    isSyndicated: boolean;
  }>;
  entities: string[];
  locations: string[];
  fingerprint: string;
  createdAt: string;
  updatedAt: string;
}

export interface SourceEvidenceRecord {
  id: string;
  eventId: string;
  sourceLabel: string;
  publisher: string;
  url: string;
  authority: SourceAuthority;
  snippet: string;
  publishedAt?: string;
  retrievedAt: string;
  isPrimaryOfficial: boolean;
}

export interface ClaimRecord {
  id: string;
  eventId: string;
  analysisId: string;
  statement: string;
  category:
    | 'Verified fact'
    | 'Secondary reporting'
    | 'Editorial opinion'
    | 'AI interpretation'
    | 'Unverified information';
  evidenceIds: string[];
  verified: boolean;
  verificationNote?: string;
}

export interface EditorialSectionMap {
  title: string;
  publicationAndEventDates: string;
  whyInNews: string;
  executiveSummary: string;
  coreConcept: string;
  completeBackground?: string;
  historicalEvolution?: string;
  constitutionalProvisions?: string;
  legalAndPolicyFramework?: string;
  relevantCommittees?: string;
  governmentSchemes?: string;
  officialStatistics?: string;
  internationalComparisons?: string;
  indiaRelevance?: string;
  andhraPradeshRelevance?: string;
  economicImplications?: string;
  socialImplications?: string;
  politicalGovernanceImplications?: string;
  environmentalImplications?: string;
  ethicalImplications?: string;
  technologyImplications?: string;
  opportunitiesAndChallenges?: string;
  stakeholderPerspectives?: string;
  balancedCriticalAnalysis?: string;
  evidenceBasedWayForward?: string;
  staticSyllabusLinkage: string[];
  currentAffairsLinkage: string[];
  prelimsFacts: string[];
  frequentlyConfusedConcepts?: string[];
  importantExceptions?: string[];
  upscEliminationStrategies?: string[];
  trapsAndPitfallsTable?: Array<{ trap: string; reality: string; extremeWordNote?: string }>;
  verifiedPyqConnections?: Array<{ pyqId: string; exam: string; year: number; linkReason: string }>;
  mains150WordModelAnswer?: string;
  mains250WordModelAnswer?: string;
  importantKeywords: string[];
  mnemonics?: string[];
  timeline?: Array<{ date: string; milestone: string }>;
  mapBasedCues?: string[];
  conceptDiagramMermaid?: string;
  activeRecallExercise?: { question: string; keyPoints: string[] };
  sourceReferences: Array<{ evidenceId: string; label: string; url: string }>;
  evidenceGaps: string[];
  confidenceAssessment: {
    level: 'High' | 'Moderate' | 'Limited';
    rationale: string;
    extractionQualityBasis: ExtractionQuality;
  };
  teluguTranslation?: {
    title: string;
    whyInNews: string;
    executiveSummary: string;
    coreConcept: string;
    andhraPradeshRelevance?: string;
    prelimsFacts: string[];
  };
}

export interface AIAnalysisRecord {
  id: string;
  eventId: string;
  contentHash: string;
  promptVersion: string;
  modelId: string;
  mode: ReadingMode;
  createdAt: string;
  sections: EditorialSectionMap;
  verifiedCitationUrls: string[];
  rejectedHallucinatedUrls: string[];
  tokenUsage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface SyllabusTopicRecord {
  id: string;
  exam: ExamTarget;
  paper: string;
  subject: string;
  topic: string;
  subtopics: string[];
  keywords: string[];
  masteryScore: number;
  linkedEventIds: string[];
}

export interface GovernmentSchemeRecord {
  id: string;
  name: string;
  level: 'Union' | 'Andhra Pradesh';
  ministryOrDepartment: string;
  launchYear?: number;
  objective: string;
  beneficiaries: string;
  keyFeatures: string[];
  sourceUrl: string;
  linkedEventIds: string[];
}

export interface ConstitutionalProvisionRecord {
  id: string;
  articleOrSchedule: string;
  title: string;
  part: string;
  summary: string;
  landmarkCases: string[];
  linkedEventIds: string[];
}

export interface ReportIndexRecord {
  id: string;
  name: string;
  issuingBody: string;
  year: number;
  indiaRankOrValue?: string;
  apMetric?: string;
  keyFindings: string[];
  sourceUrl: string;
  linkedEventIds: string[];
}

export interface PersonalityRecord {
  id: string;
  name: string;
  roleOrDomain: string;
  significance: string;
  geography: 'India' | 'Andhra Pradesh' | 'International';
  linkedEventIds: string[];
  sourceUrl: string;
}

export interface PlaceInNewsRecord {
  id: string;
  name: string;
  region: string;
  isAndhraPradesh: boolean;
  coordinates?: string;
  significance: string;
  mapCue: string;
  linkedEventIds: string[];
}

export interface PYQRecord {
  id: string;
  exam: 'UPSC CSE Prelims' | 'UPSC CSE Mains' | 'APPSC Group 1 Prelims' | 'APPSC Group 1 Mains';
  paper: string;
  year: number;
  questionNumber?: number;
  questionText: string;
  options?: string[];
  correctOptionIndex?: number;
  officialAnswerNote?: string;
  subject: string;
  topics: string[];
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  sourceCitation: string;
  isVerifiedOfficialPYQ: true;
}

export type MCQType =
  | 'statement'
  | 'multi_statement'
  | 'pair_matching'
  | 'assertion_reason'
  | 'correct_incorrect'
  | 'map_based'
  | 'chronological'
  | 'conceptual';

export interface PracticeQuestionRecord {
  id: string;
  eventId?: string;
  exam: ExamTarget;
  questionType: MCQType;
  questionText: string;
  options: string[];
  correctOptionIndex: number;
  optionExplanations: string[];
  extremeWordFlags: string[];
  trapType?: string;
  difficulty: 'Moderate' | 'Hard';
  syllabusTag: string;
  sourceLabel: 'AI-Generated Practice Question (Not a PYQ)';
  createdAt: string;
  attempts: number;
  correctAttempts: number;
  lastAttemptedAt?: string;
}

export interface FlashcardRecord {
  id: string;
  eventId?: string;
  front: string;
  back: string;
  syllabusTag: string;
  exam: ExamTarget | 'Both';
  isAndhraPradesh: boolean;
  createdAt: string;
  // SM-2 state
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: string;
  lastReviewedAt?: string;
}

export interface HighlightRecord {
  id: string;
  articleId: string;
  eventId?: string;
  selectedText: string;
  color: 'amber' | 'sky' | 'emerald' | 'rose';
  annotation?: string;
  createdAt: string;
}

export interface NoteRecord {
  id: string;
  title: string;
  contentMarkdown: string;
  eventId?: string;
  tags: string[];
  collectionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookmarkRecord {
  id: string;
  targetType: 'event' | 'article' | 'pyq' | 'scheme';
  targetId: string;
  title: string;
  collectionName: string;
  createdAt: string;
}

export interface ReviewScheduleRecord {
  id: string;
  itemType: 'flashcard' | 'event' | 'mistake';
  itemId: string;
  dueAt: string;
  priority: number;
  completedAt?: string;
}

export interface ReadingProgressRecord {
  id: string; // eventId or articleId
  percentRead: number;
  secondsSpent: number;
  lastReadAt: string;
  completed: boolean;
  dateKey: string; // YYYY-MM-DD
}

export interface ExportHistoryRecord {
  id: string;
  format: 'pdf' | 'docx' | 'markdown' | 'txt' | 'apple_notes_share' | 'apple_shortcut';
  scope: string;
  title: string;
  itemCount: number;
  createdAt: string;
  success: boolean;
  note?: string;
}

export interface AIProcessingJobRecord {
  id: string;
  articleId: string;
  eventId?: string;
  state: ProcessingState;
  attempts: number;
  priorityScore: number;
  createdAt: string;
  updatedAt: string;
  lastError?: string;
  httpStatus?: number;
}

export interface UsageQuotaRecord {
  dateKey: string; // YYYY-MM-DD
  deepAnalysesRun: number;
  screeningBatchesRun: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  rateLimitHits: number;
  quotaExhausted: boolean;
  lastRateLimitAt?: string;
  requestHistory: Array<{
    timestamp: string;
    purpose: 'screening' | 'deep_analysis' | 'verification' | 'telugu' | 'chat' | 'test';
    modelId: string;
    status: number;
    promptTokens: number;
    completionTokens: number;
  }>;
}

export interface PreferencesRecord {
  id: 'user_preferences';
  theme: ThemeMode;
  fontSizePx: number;
  largeAccessibilityText: boolean;
  reducedMotion: boolean;
  readingMode: ReadingMode;
  activeExamFocus: 'Both' | 'UPSC' | 'APPSC';
  relayUrl: string;
  directNvidiaMode: boolean;
  autoProcessWhenUnlocked: boolean;
  autoLockMinutes: number;
  maxArticlesPerCycle: number;
  sourceConcurrency: number;
  maxDeepAnalysesPerDay: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  maxExtractionBytes: number;
  retentionDays: number;
  scoringWeights: {
    syllabusRelevance: number;
    policyGovernance: number;
    staticLinkage: number;
    evidenceQuality: number;
    pyqRelevance: number;
    currentSignificance: number;
  };
  aiModels: {
    defaultModel: string;
    fastModel: string;
    reasoningModel: string;
    multilingualModel: string;
    manualModels: string[];
    discoveredModels: string[];
    temperature: number;
    topP: number;
  };
  appleShortcutName: string;
  lastFeedSyncAt?: string;
  lastAiRunAt?: string;
}

export interface EncryptedCredentialRecord {
  id: 'nvidia_api_key';
  cipherTextBase64: string;
  ivBase64: string;
  saltBase64: string;
  iterations: number;
  algorithm: 'AES-GCM';
  kdf: 'PBKDF2-SHA-256';
  maskedPreview: string;
  updatedAt: string;
}

export interface ResearchChatRecord {
  id: string;
  title: string;
  contextEventIds: string[];
  messages: Array<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    citedSourceIds: string[];
    createdAt: string;
  }>;
  updatedAt: string;
}
