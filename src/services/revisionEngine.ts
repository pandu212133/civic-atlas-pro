import { db } from '../db/database';
import type { FlashcardRecord, PYQRecord, PracticeQuestionRecord } from '../types/domain';

/**
 * Standard SM-2 spaced repetition algorithm.
 * quality: 0 (Blackout) .. 5 (Perfect recall)
 */
export function applySm2Review(card: FlashcardRecord, quality: 0 | 1 | 2 | 3 | 4 | 5, now = new Date()): FlashcardRecord {
  let { repetitions, intervalDays, easeFactor } = card;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    repetitions += 1;
  }

  easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;

  const nextDate = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return {
    ...card,
    repetitions,
    intervalDays,
    easeFactor: Number(easeFactor.toFixed(2)),
    lastReviewedAt: now.toISOString(),
    nextReviewAt: nextDate.toISOString(),
  };
}

export interface QuizResponseInput {
  questionId: string;
  selectedOptionIndex: number | null;
}

export interface QuizScoreSummary {
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  marksPerCorrect: number;
  negativePenaltyPerWrong: number;
  rawScore: number;
  maxScore: number;
  accuracyPercent: number;
  weakTopics: string[];
}

export function scoreTimedQuiz(
  questions: PracticeQuestionRecord[],
  responses: QuizResponseInput[],
  marksPerCorrect = 2,
  negativeFraction = 1 / 3
): QuizScoreSummary {
  const responseMap = new Map(responses.map((r) => [r.questionId, r.selectedOptionIndex]));
  let attempted = 0;
  let correct = 0;
  let incorrect = 0;
  const topicErrors = new Map<string, number>();

  for (const q of questions) {
    const selected = responseMap.get(q.id);
    if (selected === null || selected === undefined) continue;
    attempted += 1;
    if (selected === q.correctOptionIndex) {
      correct += 1;
    } else {
      incorrect += 1;
      topicErrors.set(q.syllabusTag, (topicErrors.get(q.syllabusTag) ?? 0) + 1);
    }
  }

  const penaltyPerWrong = marksPerCorrect * negativeFraction;
  const rawScore = Number((correct * marksPerCorrect - incorrect * penaltyPerWrong).toFixed(2));
  const maxScore = questions.length * marksPerCorrect;
  const accuracyPercent = attempted === 0 ? 0 : Math.round((correct / attempted) * 100);
  const weakTopics = Array.from(topicErrors.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([topic]) => topic);

  return {
    totalQuestions: questions.length,
    attempted,
    correct,
    incorrect,
    unanswered: questions.length - attempted,
    marksPerCorrect,
    negativePenaltyPerWrong: Number(penaltyPerWrong.toFixed(2)),
    rawScore,
    maxScore,
    accuracyPercent,
    weakTopics,
  };
}

export async function recordQuizAttempt(
  questions: PracticeQuestionRecord[],
  responses: QuizResponseInput[]
): Promise<void> {
  const responseMap = new Map(responses.map((r) => [r.questionId, r.selectedOptionIndex]));
  const nowIso = new Date().toISOString();

  await db.transaction('rw', [db.practiceQuestions, db.reviewSchedules], async () => {
    for (const q of questions) {
      const selected = responseMap.get(q.id);
      if (selected === null || selected === undefined) continue;
      const isCorrect = selected === q.correctOptionIndex;
      await db.practiceQuestions.update(q.id, {
        attempts: q.attempts + 1,
        correctAttempts: q.correctAttempts + (isCorrect ? 1 : 0),
        lastAttemptedAt: nowIso,
      });

      if (!isCorrect) {
        await db.reviewSchedules.put({
          id: `mistake_${q.id}`,
          itemType: 'mistake',
          itemId: q.id,
          dueAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          priority: 90,
        });
      }
    }
  });
}

export async function importVerifiedPyqs(
  records: Array<Omit<PYQRecord, 'isVerifiedOfficialPYQ'>>
): Promise<number> {
  const sanitized: PYQRecord[] = records
    .filter((r) => r.questionText.trim().length > 10 && r.sourceCitation.trim().length > 3)
    .map((r) => ({
      ...r,
      isVerifiedOfficialPYQ: true,
    }));

  if (sanitized.length > 0) {
    await db.pyqs.bulkPut(sanitized);
  }
  return sanitized.length;
}
