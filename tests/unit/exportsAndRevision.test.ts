import { describe, expect, it } from 'vitest';
import {
  buildAppleShortcutRunUrl,
  buildMarkdownDocument,
  generateA4PdfBytes,
  generateDocxBytes,
} from '../../src/services/exportEngine';
import { detectExtremeWords } from '../../src/services/ragPipeline';
import { applySm2Review, scoreTimedQuiz } from '../../src/services/revisionEngine';
import type { FlashcardRecord, NewsEventRecord, PracticeQuestionRecord } from '../../src/types/domain';

describe('Revision Engine (SM-2, Negative Marking & Extreme Words)', () => {
  it('advances SM-2 intervals on recall and resets on lapse', () => {
    const base: FlashcardRecord = {
      id: 'fc1',
      front: 'Which Article deals with Inter-State River Water Disputes?',
      back: 'Article 262 of the Indian Constitution.',
      syllabusTag: 'Polity',
      exam: 'Both',
      isAndhraPradesh: true,
      createdAt: '2026-11-20T00:00:00Z',
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      nextReviewAt: '2026-11-20T00:00:00Z',
    };

    const r1 = applySm2Review(base, 4, new Date('2026-11-21T00:00:00Z'));
    expect(r1.repetitions).toBe(1);
    expect(r1.intervalDays).toBe(1);

    const r2 = applySm2Review(r1, 5, new Date('2026-11-22T00:00:00Z'));
    expect(r2.repetitions).toBe(2);
    expect(r2.intervalDays).toBe(6);

    const lapse = applySm2Review(r2, 1, new Date('2026-11-28T00:00:00Z'));
    expect(lapse.repetitions).toBe(0);
    expect(lapse.intervalDays).toBe(1);
  });

  it('scores timed UPSC quiz with +2 / -1/3 negative marking and identifies weak topics', () => {
    const qs: PracticeQuestionRecord[] = [
      {
        id: 'q1',
        exam: 'UPSC',
        questionType: 'statement',
        questionText: 'RBI is the only regulator of NBFCs.',
        options: ['A', 'B', 'C', 'D'],
        correctOptionIndex: 1,
        optionExplanations: ['e0', 'e1', 'e2', 'e3'],
        extremeWordFlags: detectExtremeWords('RBI is the only regulator of NBFCs.'),
        difficulty: 'Moderate',
        syllabusTag: 'Economy',
        sourceLabel: 'AI-Generated Practice Question (Not a PYQ)',
        createdAt: '2026-11-28T00:00:00Z',
        attempts: 0,
        correctAttempts: 0,
      },
      {
        id: 'q2',
        exam: 'UPSC',
        questionType: 'conceptual',
        questionText: 'Article 262 governs river water tribunals.',
        options: ['A', 'B', 'C', 'D'],
        correctOptionIndex: 0,
        optionExplanations: ['e0', 'e1', 'e2', 'e3'],
        extremeWordFlags: [],
        difficulty: 'Moderate',
        syllabusTag: 'Polity',
        sourceLabel: 'AI-Generated Practice Question (Not a PYQ)',
        createdAt: '2026-11-28T00:00:00Z',
        attempts: 0,
        correctAttempts: 0,
      },
    ];

    expect(qs[0].extremeWordFlags).toContain('only');

    const summary = scoreTimedQuiz(
      qs,
      [
        { questionId: 'q1', selectedOptionIndex: 0 }, // wrong (-0.67)
        { questionId: 'q2', selectedOptionIndex: 0 }, // correct (+2.00)
      ],
      2,
      1 / 3
    );

    expect(summary.correct).toBe(1);
    expect(summary.incorrect).toBe(1);
    expect(summary.rawScore).toBeCloseTo(1.33, 2);
    expect(summary.weakTopics).toEqual(['Economy']);
  });
});

describe('Export Engines (A4 PDF, Real DOCX, Markdown & Apple Shortcut)', () => {
  const sampleEvent: NewsEventRecord = {
    id: 'evt_test_1',
    title: 'Polavaram & Krishna-Godavari Interlinking Review',
    normalizedTitle: 'polavaram krishna godavari interlinking review',
    eventDate: '2026-11-28T06:00:00Z',
    updatedAt: '2026-11-28T06:00:00Z',
    geography: 'Andhra Pradesh',
    apTopics: ['Polavaram', 'Krishna and Godavari water issues'],
    syllabusTags: ['APPSC: Mains Paper IV — Economy'],
    upscScore: 88,
    appscScore: 95,
    upscPriority: 'Essential',
    appscPriority: 'Essential',
    processingState: 'Ready',
    versionHistory: [],
    isAndhraPradesh: true,
  };

  it('generates valid A4 PDF bytes, valid OOXML DOCX bytes, Markdown, and Shortcut URL', async () => {
    const md = buildMarkdownDocument('Daily AP & UPSC Briefing', [{ event: sampleEvent }]);
    expect(md).toContain('# Daily AP & UPSC Briefing');

    const pdfBytes = generateA4PdfBytes('Daily Briefing', [{ event: sampleEvent }]);
    const pdfHeader = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(pdfHeader).toBe('%PDF-');
    expect(pdfBytes.byteLength).toBeGreaterThan(500);

    const docxBytes = await generateDocxBytes('Daily Briefing', [{ event: sampleEvent }]);
    // Valid DOCX is a PK ZIP archive containing word/document.xml
    expect(docxBytes[0]).toBe(0x50); // 'P'
    expect(docxBytes[1]).toBe(0x4b); // 'K'
    const docxBinaryText = new TextDecoder('latin1').decode(docxBytes);
    expect(docxBinaryText).toContain('word/document.xml');

    const shortcut = buildAppleShortcutRunUrl('Civic Atlas Save to Notes', 'Sample note text');
    expect(shortcut).toContain('shortcuts://run-shortcut?name=Civic%20Atlas%20Save%20to%20Notes');
  });
});
