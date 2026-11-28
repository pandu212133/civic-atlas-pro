import React, { useState } from 'react';
import { AlertTriangle, Award, CheckCircle2, Layers, ShieldAlert, Timer } from 'lucide-react';
import { db } from '../db/database';
import {
  applySm2Review,
  recordQuizAttempt,
  scoreTimedQuiz,
  type QuizScoreSummary,
} from '../services/revisionEngine';
import type { FlashcardRecord, PYQRecord, PracticeQuestionRecord } from '../types/domain';

interface RevisionViewProps {
  pyqs: PYQRecord[];
  mcqs: PracticeQuestionRecord[];
  flashcards: FlashcardRecord[];
  onDataChanged: () => void;
}

export const RevisionView: React.FC<RevisionViewProps> = ({
  pyqs,
  mcqs,
  flashcards,
  onDataChanged,
}) => {
  const [subTab, setSubTab] = useState<'flashcards' | 'quiz' | 'pyqs'>('flashcards');
  const [showCardBack, setShowCardBack] = useState(false);

  // Timed quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSummary, setQuizSummary] = useState<QuizScoreSummary | null>(null);
  const [examScale, setExamScale] = useState<'UPSC' | 'APPSC'>('UPSC');

  const nowIso = new Date().toISOString();
  const dueCards = flashcards.filter((f) => f.nextReviewAt <= nowIso);
  const activeCard = dueCards[0] ?? flashcards[0];

  const handleGradeCard = async (quality: 0 | 2 | 4 | 5) => {
    if (!activeCard) return;
    const updated = applySm2Review(activeCard, quality);
    await db.flashcards.put(updated);
    setShowCardBack(false);
    onDataChanged();
  };

  const handleSubmitQuiz = async () => {
    const responses = mcqs.map((q) => ({
      questionId: q.id,
      selectedOptionIndex: quizAnswers[q.id] ?? null,
    }));
    const marksPerCorrect = examScale === 'UPSC' ? 2 : 1;
    const summary = scoreTimedQuiz(mcqs, responses, marksPerCorrect, 1 / 3);
    setQuizSummary(summary);
    await recordQuizAttempt(mcqs, responses);
    onDataChanged();
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
              Active Recall & Testing (Offline Ready)
            </p>
            <h1 className="text-lg font-bold">Revision Engine</h1>
          </div>
          <div className="flex gap-1.5">
            {(
              [
                ['flashcards', `Flashcards (${dueCards.length})`],
                ['quiz', `AI MCQs (${mcqs.length})`],
                ['pyqs', `Verified PYQs (${pyqs.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setSubTab(id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  subTab === id
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {subTab === 'flashcards' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-[var(--accent)]" /> SM-2 Spaced Repetition Queue
            </span>
            <span>{dueCards.length} due now · {flashcards.length} total</span>
          </div>

          {activeCard ? (
            <div className="space-y-4">
              <div
                onClick={() => setShowCardBack((v) => !v)}
                className="min-h-[160px] cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 flex flex-col justify-between"
              >
                <span className="text-[11px] font-semibold text-[var(--accent)]">
                  {activeCard.syllabusTag} · Interval {activeCard.intervalDays}d
                </span>
                <p className="my-3 text-base font-bold leading-snug">{activeCard.front}</p>
                {showCardBack ? (
                  <p className="border-t border-[var(--border-subtle)] pt-3 text-sm text-[var(--text-secondary)]">
                    {activeCard.back}
                  </p>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">Tap card to reveal answer</p>
                )}
              </div>

              {showCardBack && (
                <div className="grid grid-cols-4 gap-2 text-xs font-semibold">
                  <button onClick={() => void handleGradeCard(0)} className="rounded-xl bg-[var(--danger)]/15 py-2.5 text-[var(--danger)]">
                    Again
                  </button>
                  <button onClick={() => void handleGradeCard(2)} className="rounded-xl bg-[var(--warning)]/15 py-2.5 text-[var(--warning)]">
                    Hard
                  </button>
                  <button onClick={() => void handleGradeCard(4)} className="rounded-xl bg-[var(--accent-soft)] py-2.5 text-[var(--accent)]">
                    Good
                  </button>
                  <button onClick={() => void handleGradeCard(5)} className="rounded-xl bg-[var(--success)]/15 py-2.5 text-[var(--success)]">
                    Easy
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              No flashcards generated yet. Analyze a news event with your AI Vault unlocked to create SM-2 flashcards automatically.
            </p>
          )}
        </section>
      )}

      {subTab === 'quiz' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[var(--warning)]">
              <ShieldAlert className="h-4 w-4" />
              Clearly Labeled AI-Generated Practice Questions (Never PYQs)
            </span>
            <div className="flex items-center gap-2">
              <Timer className="h-3.5 w-3.5 text-[var(--accent)]" />
              <button
                onClick={() => setExamScale('UPSC')}
                className={`rounded-lg px-2 py-1 ${examScale === 'UPSC' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-elevated)]'}`}
              >
                UPSC (+2 / -0.67)
              </button>
              <button
                onClick={() => setExamScale('APPSC')}
                className={`rounded-lg px-2 py-1 ${examScale === 'APPSC' ? 'bg-[var(--ap-accent)] text-white' : 'bg-[var(--bg-elevated)]'}`}
              >
                APPSC (+1 / -0.33)
              </button>
            </div>
          </div>

          {mcqs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center text-xs text-[var(--text-muted)]">
              No AI practice MCQs generated yet. Analyze an event to generate statement, pair-matching, and assertion-reason MCQs.
            </div>
          ) : (
            <>
              {mcqs.map((q, idx) => (
                <div key={q.id} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent)]">
                      {q.sourceLabel}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {q.questionType} · {q.difficulty}
                    </span>
                  </div>
                  <p className="text-sm font-semibold">
                    Q{idx + 1}. {q.questionText}
                  </p>
                  {q.extremeWordFlags.length > 0 && (
                    <p className="flex items-center gap-1 text-[11px] text-[var(--warning)]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Extreme word cue ({q.extremeWordFlags.join(', ')}): inspect carefully without assuming automatic falsehood.
                    </p>
                  )}
                  <div className="space-y-1.5">
                    {q.options.map((opt, oIdx) => {
                      const chosen = quizAnswers[q.id] === oIdx;
                      const showResult = Boolean(quizSummary);
                      const isRight = oIdx === q.correctOptionIndex;
                      return (
                        <button
                          key={oIdx}
                          onClick={() =>
                            !quizSummary &&
                            setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                          }
                          className={`w-full rounded-xl border px-3 py-2 text-left text-xs ${
                            showResult && isRight
                              ? 'border-[var(--success)] bg-[var(--success)]/15 font-semibold'
                              : showResult && chosen && !isRight
                              ? 'border-[var(--danger)] bg-[var(--danger)]/15'
                              : chosen
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                          }`}
                        >
                          {String.fromCharCode(65 + oIdx)}. {opt}
                        </button>
                      );
                    })}
                  </div>
                  {quizSummary && (
                    <div className="rounded-xl bg-[var(--bg-elevated)] p-2.5 text-xs space-y-1">
                      <p className="font-semibold text-[var(--success)]">
                        Correct Option: {String.fromCharCode(65 + q.correctOptionIndex)}
                      </p>
                      {q.optionExplanations.map((exp, eIdx) => (
                        <p key={eIdx} className="text-[11px] text-[var(--text-secondary)]">
                          <strong>{String.fromCharCode(65 + eIdx)}:</strong> {exp}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {!quizSummary ? (
                <button
                  onClick={() => void handleSubmitQuiz()}
                  className="w-full rounded-2xl bg-[var(--accent)] py-3 text-sm font-bold text-white"
                >
                  Submit Timed Quiz (With Negative Marking)
                </button>
              ) : (
                <div className="rounded-2xl border border-[var(--success)] bg-[var(--bg-card)] p-4 space-y-1.5">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--success)]">
                    <Award className="h-4 w-4" />
                    Score: {quizSummary.rawScore} / {quizSummary.maxScore} ({quizSummary.accuracyPercent}% accuracy)
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Correct: {quizSummary.correct} · Wrong: {quizSummary.incorrect} · Unanswered: {quizSummary.unanswered}
                  </p>
                  {quizSummary.weakTopics.length > 0 && (
                    <p className="text-xs text-[var(--warning)]">
                      Weak topics added to Mistake Notebook: {quizSummary.weakTopics.join(', ')}
                    </p>
                  )}
                  <button
                    onClick={() => {
                      setQuizSummary(null);
                      setQuizAnswers({});
                    }}
                    className="mt-2 rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold"
                  >
                    Retake Quiz
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {subTab === 'pyqs' && (
        <section className="space-y-3">
          <div className="rounded-2xl border border-[var(--success)] bg-[var(--bg-card)] p-3 text-xs text-[var(--success)] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Verified Official PYQ Database — Strictly separated from AI-generated practice questions.
          </div>
          {pyqs.map((pyq) => (
            <div key={pyq.id} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="rounded-full bg-[var(--success)]/15 px-2.5 py-0.5 font-bold text-[var(--success)]">
                  {pyq.exam} · {pyq.year} · {pyq.paper}
                </span>
                <span className="text-[var(--text-muted)]">{pyq.subject}</span>
              </div>
              <p className="text-sm font-medium leading-relaxed">{pyq.questionText}</p>
              {pyq.options && (
                <ul className="space-y-1 pl-2 text-xs text-[var(--text-secondary)]">
                  {pyq.options.map((opt, idx) => (
                    <li
                      key={idx}
                      className={idx === pyq.correctOptionIndex ? 'font-bold text-[var(--success)]' : ''}
                    >
                      ({String.fromCharCode(97 + idx)}) {opt}
                    </li>
                  ))}
                </ul>
              )}
              {pyq.officialAnswerNote && (
                <p className="rounded-xl bg-[var(--bg-elevated)] p-2.5 text-xs text-[var(--text-secondary)]">
                  <strong>Official Note:</strong> {pyq.officialAnswerNote}
                </p>
              )}
              <p className="text-[10px] text-[var(--text-muted)]">Citation: {pyq.sourceCitation}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
