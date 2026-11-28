import { z } from 'zod';

export const SafeHttpUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Only http/https URLs are permitted');

export const AIScreeningResultSchema = z.object({
  items: z.array(
    z.object({
      articleId: z.string().min(1),
      isExamRelevant: z.boolean(),
      shortClassification: z.string().min(2).max(240),
      upscRelevance: z.object({
        syllabusRelevance: z.number().min(0).max(30),
        policyGovernance: z.number().min(0).max(20),
        staticLinkage: z.number().min(0).max(15),
        evidenceQuality: z.number().min(0).max(15),
        pyqRelevance: z.number().min(0).max(10),
        currentSignificance: z.number().min(0).max(10),
      }),
      appscRelevance: z.object({
        syllabusRelevance: z.number().min(0).max(30),
        policyGovernance: z.number().min(0).max(20),
        staticLinkage: z.number().min(0).max(15),
        evidenceQuality: z.number().min(0).max(15),
        pyqRelevance: z.number().min(0).max(10),
        currentSignificance: z.number().min(0).max(10),
      }),
      isAndhraPradesh: z.boolean(),
      apTopics: z.array(z.string()).default([]),
      syllabusTags: z.array(z.string()).default([]),
      eventTopicKey: z.string().min(2).max(120),
    })
  ),
});

export const DeepAnalysisAIResponseSchema = z.object({
  title: z.string().min(1).default('Current Affairs Analysis'),
  publicationAndEventDates: z.string().default(''),
  whyInNews: z.string().default('Covered in recent official and news updates.'),
  executiveSummary: z.string().default('Summary unavailable due to partial model output.'),
  coreConcept: z.string().default('Core policy concept under review.'),
  completeBackground: z.string().optional(),
  historicalEvolution: z.string().optional(),
  constitutionalProvisions: z.string().optional(),
  legalAndPolicyFramework: z.string().optional(),
  relevantCommittees: z.string().optional(),
  governmentSchemes: z.string().optional(),
  officialStatistics: z.string().optional(),
  internationalComparisons: z.string().optional(),
  indiaRelevance: z.string().optional(),
  andhraPradeshRelevance: z.string().optional(),
  economicImplications: z.string().optional(),
  socialImplications: z.string().optional(),
  politicalGovernanceImplications: z.string().optional(),
  environmentalImplications: z.string().optional(),
  ethicalImplications: z.string().optional(),
  technologyImplications: z.string().optional(),
  opportunitiesAndChallenges: z.string().optional(),
  stakeholderPerspectives: z.string().optional(),
  balancedCriticalAnalysis: z.string().optional(),
  evidenceBasedWayForward: z.string().optional(),
  staticSyllabusLinkage: z.array(z.string()).default([]),
  currentAffairsLinkage: z.array(z.string()).default([]),
  prelimsFacts: z.array(z.string()).default([]),
  frequentlyConfusedConcepts: z.array(z.string()).optional(),
  importantExceptions: z.array(z.string()).optional(),
  upscEliminationStrategies: z.array(z.string()).optional(),
  trapsAndPitfallsTable: z
    .array(
      z.object({
        trap: z.string(),
        reality: z.string(),
        extremeWordNote: z.string().optional(),
      })
    )
    .optional(),
  mains150WordModelAnswer: z.string().optional(),
  mains250WordModelAnswer: z.string().optional(),
  importantKeywords: z.array(z.string()).default([]),
  mnemonics: z.array(z.string()).optional(),
  timeline: z
    .array(
      z.object({
        date: z.string(),
        milestone: z.string(),
      })
    )
    .optional(),
  mapBasedCues: z.array(z.string()).optional(),
  conceptDiagramMermaid: z.string().optional(),
  activeRecallExercise: z
    .object({
      question: z.string(),
      keyPoints: z.array(z.string()),
    })
    .optional(),
  claims: z
    .array(
      z.object({
        statement: z.string(),
        category: z.enum([
          'Verified fact',
          'Secondary reporting',
          'Editorial opinion',
          'AI interpretation',
          'Unverified information',
        ]),
        evidenceIds: z.array(z.string()).default([]),
      })
    )
    .default([]),
  citedSourceIds: z.array(z.string()).default([]),
  citedUrls: z.array(z.string()).default([]),
  evidenceGaps: z.array(z.string()).default([]),
  confidenceLevel: z.enum(['High', 'Moderate', 'Limited']).default('Moderate'),
  confidenceRationale: z.string().default('Based on retrieved primary and secondary sources.'),
  mcqs: z
    .array(
      z.object({
        questionType: z.enum([
          'statement',
          'multi_statement',
          'pair_matching',
          'assertion_reason',
          'correct_incorrect',
          'map_based',
          'chronological',
          'conceptual',
        ]),
        questionText: z.string(),
        options: z.array(z.string()).length(4),
        correctOptionIndex: z.number().int().min(0).max(3),
        optionExplanations: z.array(z.string()).length(4),
        trapType: z.string().optional(),
        difficulty: z.enum(['Moderate', 'Hard']).default('Moderate'),
        syllabusTag: z.string().default('General Studies'),
      })
    )
    .default([]),
  flashcards: z
    .array(
      z.object({
        front: z.string(),
        back: z.string(),
        syllabusTag: z.string().default('Current Affairs'),
      })
    )
    .default([]),
});

export const BackupEnvelopeSchema = z.object({
  app: z.literal('CivicAtlasPro'),
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string(),
  encrypted: z.boolean(),
  includesEncryptedCredential: z.boolean(),
  payload: z.string().optional(),
  saltBase64: z.string().optional(),
  ivBase64: z.string().optional(),
  tables: z.record(z.string(), z.array(z.unknown())).optional(),
});

export const FeedIndexSchema = z.object({
  generatedAt: z.string(),
  cycleLabel: z.string(),
  totalSourcesChecked: z.number().int().nonnegative(),
  successfulSources: z.number().int().nonnegative(),
  articles: z.array(
    z.object({
      id: z.string(),
      sourceId: z.string(),
      publisherName: z.string(),
      title: z.string(),
      canonicalUrl: z.string(),
      originalUrl: z.string(),
      publishedAt: z.string(),
      language: z.enum(['en', 'te', 'hi']).default('en'),
      summarySnippet: z.string().default(''),
      categories: z.array(z.string()).default([]),
      isAndhraPradesh: z.boolean().default(false),
      apTopics: z.array(z.string()).default([]),
      isOfficialDocument: z.boolean().default(false),
    })
  ),
  sourceHealth: z
    .array(
      z.object({
        sourceId: z.string(),
        httpStatus: z.number().optional(),
        ok: z.boolean(),
        itemCount: z.number().int().nonnegative(),
        error: z.string().optional(),
      })
    )
    .default([]),
});
