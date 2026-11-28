import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Highlighter,
  Languages,
  RefreshCw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import {
  buildAppleShortcutRunUrl,
  buildMarkdownDocument,
  buildPlainTextDocument,
  generateA4PdfBytes,
  generateDocxBytes,
  logExportAction,
  shareToAppleNotesOrSheet,
  triggerBlobDownload,
} from '../services/exportEngine';
import { analyzeEventWithAI } from '../services/ragPipeline';
import type {
  AIAnalysisRecord,
  ArticleClusterRecord,
  ExtractedArticleRecord,
  NewsEventRecord,
  PreferencesRecord,
  ReadingMode,
} from '../types/domain';

interface EventDetailSheetProps {
  event: NewsEventRecord;
  prefs: PreferencesRecord;
  vaultUnlocked: boolean;
  onClose: () => void;
  onOpenInResearch: (eventId: string) => void;
  onUpdated: () => void;
}

export const EventDetailSheet: React.FC<EventDetailSheetProps> = ({
  event,
  prefs,
  vaultUnlocked,
  onClose,
  onOpenInResearch,
  onUpdated,
}) => {
  const [analysis, setAnalysis] = useState<AIAnalysisRecord | null>(null);
  const [cluster, setCluster] = useState<ArticleClusterRecord | null>(null);
  const [extracted, setExtracted] = useState<ExtractedArticleRecord | null>(null);
  const [readingMode, setReadingMode] = useState<ReadingMode>(prefs.readingMode);
  const [showSideBySideTelugu, setShowSideBySideTelugu] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [highlightText, setHighlightText] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const [cl, ana, bm] = await Promise.all([
        db.articleClusters.get(event.id),
        event.latestAnalysisId ? db.aiAnalyses.get(event.latestAnalysisId) : undefined,
        db.bookmarks.where('targetId').equals(event.id).first(),
      ]);
      const ext = cl?.primaryArticleId
        ? await db.extractedArticles.get(cl.primaryArticleId)
        : undefined;
      if (!active) return;
      setCluster(cl ?? null);
      setAnalysis(ana ?? null);
      setExtracted(ext ?? null);
      setBookmarked(Boolean(bm));

      await db.readingProgress.put({
        id: event.id,
        percentRead: 100,
        secondsSpent: 90,
        lastReadAt: new Date().toISOString(),
        completed: true,
        dateKey: new Date().toISOString().slice(0, 10),
      });
    }
    void load();
    return () => {
      active = false;
    };
  }, [event]);

  const handleRunAnalysis = async (force = false) => {
    if (!vaultUnlocked) {
      setStatusNotice('Unlock your NVIDIA API Vault in Settings → AI Vault before running analysis.');
      return;
    }
    setBusyMessage('Retrieving sources, analyzing & verifying citations...');
    setStatusNotice(null);
    try {
      const res = await analyzeEventWithAI({ eventId: event.id, forceRegenerate: force });
      setAnalysis(res);
      setStatusNotice(`Analysis ready (${res.modelId}).`);
      onUpdated();
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleToggleBookmark = async () => {
    if (bookmarked) {
      await db.bookmarks.where('targetId').equals(event.id).delete();
      setBookmarked(false);
    } else {
      await db.bookmarks.put({
        id: `bm_${event.id}`,
        targetType: 'event',
        targetId: event.id,
        title: event.title,
        collectionName: event.isAndhraPradesh ? 'Andhra Pradesh' : 'UPSC Core',
        createdAt: new Date().toISOString(),
      });
      setBookmarked(true);
    }
    onUpdated();
  };

  const handleSaveHighlight = async () => {
    if (!highlightText.trim()) return;
    await db.highlights.put({
      id: `hl_${Date.now()}`,
      articleId: cluster?.primaryArticleId ?? event.id,
      eventId: event.id,
      selectedText: highlightText.trim(),
      color: 'amber',
      annotation: noteInput.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    if (noteInput.trim()) {
      await db.notes.put({
        id: `note_${Date.now()}`,
        title: `Note: ${event.title.slice(0, 50)}`,
        contentMarkdown: `> ${highlightText.trim()}\n\n${noteInput.trim()}`,
        eventId: event.id,
        tags: event.syllabusTags.slice(0, 3),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    setHighlightText('');
    setNoteInput('');
    setStatusNotice('Highlight & annotation saved offline.');
    onUpdated();
  };

  const bundleItem = [{ event, analysis: analysis ?? undefined }];
  const safeSlug = event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'briefing';

  const handleExport = async (
    format: 'pdf' | 'docx' | 'markdown' | 'txt' | 'share' | 'copy_md' | 'shortcut'
  ) => {
    try {
      if (format === 'pdf') {
        const bytes = generateA4PdfBytes(event.title, bundleItem);
        triggerBlobDownload(bytes, `${safeSlug}.pdf`, 'application/pdf');
        await logExportAction({ format: 'pdf', scope: 'event', title: event.title, itemCount: 1, success: true });
        setStatusNotice('A4 PDF downloaded.');
      } else if (format === 'docx') {
        const bytes = await generateDocxBytes(event.title, bundleItem);
        triggerBlobDownload(
          bytes,
          `${safeSlug}.docx`,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        await logExportAction({ format: 'docx', scope: 'event', title: event.title, itemCount: 1, success: true });
        setStatusNotice('Microsoft Word .docx downloaded.');
      } else if (format === 'markdown') {
        const md = buildMarkdownDocument(event.title, bundleItem);
        triggerBlobDownload(md, `${safeSlug}.md`, 'text/markdown;charset=utf-8');
        await logExportAction({ format: 'markdown', scope: 'event', title: event.title, itemCount: 1, success: true });
      } else if (format === 'txt') {
        const txt = buildPlainTextDocument(event.title, bundleItem);
        triggerBlobDownload(txt, `${safeSlug}.txt`, 'text/plain;charset=utf-8');
        await logExportAction({ format: 'txt', scope: 'event', title: event.title, itemCount: 1, success: true });
      } else if (format === 'copy_md') {
        const md = buildMarkdownDocument(event.title, bundleItem);
        await navigator.clipboard.writeText(md);
        setStatusNotice('Formatted note copied for Apple Notes.');
      } else if (format === 'share') {
        const md = buildMarkdownDocument(event.title, bundleItem);
        const bytes = await generateDocxBytes(event.title, bundleItem);
        const res = await shareToAppleNotesOrSheet({
          title: event.title,
          text: md,
          file: {
            bytes,
            filename: `${safeSlug}.docx`,
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          },
        });
        await logExportAction({ format: 'apple_notes_share', scope: 'event', title: event.title, itemCount: 1, success: true });
        setStatusNotice(
          res.shared
            ? `Shared via system sheet (${res.method}).`
            : 'Web Share unavailable here — copied formatted note to clipboard.'
        );
      } else if (format === 'shortcut') {
        const txt = buildPlainTextDocument(event.title, bundleItem);
        const shortcutUrl = buildAppleShortcutRunUrl(prefs.appleShortcutName, txt);
        await logExportAction({ format: 'apple_shortcut', scope: 'event', title: event.title, itemCount: 1, success: true });
        window.location.href = shortcutUrl;
      }
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const s = analysis?.sections;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]"
      role="dialog"
      aria-label={event.title}
    >
      {/* Top Safe-Area Sticky Bar */}
      <header className="safe-top flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3">
        <button
          onClick={onClose}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-sm font-medium"
          aria-label="Close reader"
        >
          <X className="h-4 w-4" /> Close
        </button>

        <div className="flex items-center gap-1.5">
          {(['compact', 'standard', 'comprehensive'] as ReadingMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setReadingMode(m)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                readingMode === m
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <button
          onClick={handleToggleBookmark}
          className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full ${
            bookmarked ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
          }`}
          aria-label="Bookmark event"
        >
          <Bookmark className="h-4 w-4" />
        </button>
      </header>

      {/* Scrollable Article & Editorial Body */}
      <main className="flex-1 overflow-y-auto px-4 py-5 pb-24">
        <div className="mx-auto max-w-3xl space-y-5">
          {/* Metadata & Scores */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)]">
                UPSC {event.upscScore}/100 · {event.upscPriority}
              </span>
              <span className="rounded-full bg-[var(--ap-soft)] px-2.5 py-0.5 font-semibold text-[var(--ap-accent)]">
                APPSC {event.appscScore}/100 · {event.appscPriority}
              </span>
              <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[var(--text-secondary)]">
                {extracted?.extractionQuality ?? 'RSS excerpt'}
              </span>
              <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[var(--text-secondary)]">
                Status: {event.processingState}
              </span>
            </div>

            <h1 className="text-xl font-bold leading-snug sm:text-2xl">
              {s?.title ?? event.title}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Event Date: {event.eventDate.slice(0, 10)} · Updated: {event.updatedAt.slice(0, 16).replace('T', ' ')}
            </p>
            {event.syllabusTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {event.syllabusTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
            <button
              onClick={() => handleRunAnalysis(Boolean(analysis))}
              disabled={Boolean(busyMessage)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {analysis ? <RefreshCw className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
              {analysis ? 'Regenerate AI Note' : 'Run Deep AI Analysis'}
            </button>
            <button
              onClick={() => onOpenInResearch(event.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
              Research Chat
            </button>
            {s?.teluguTranslation && (
              <button
                onClick={() => setShowSideBySideTelugu((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium ${
                  showSideBySideTelugu ? 'bg-[var(--ap-accent)] text-white' : 'bg-[var(--bg-elevated)]'
                }`}
              >
                <Languages className="h-3.5 w-3.5" />
                {showSideBySideTelugu ? 'Hide Telugu Split' : 'English + తెలుగు'}
              </button>
            )}
          </div>

          {busyMessage && (
            <div className="rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] p-3 text-xs text-[var(--accent)]">
              {busyMessage}
            </div>
          )}
          {statusNotice && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
              {statusNotice}
            </div>
          )}

          {/* Export Strip */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Export & Apple Notes Integration
            </p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => handleExport('pdf')} className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium">
                <FileText className="h-3.5 w-3.5" /> A4 PDF
              </button>
              <button onClick={() => handleExport('docx')} className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium">
                <FileText className="h-3.5 w-3.5" /> Word .docx
              </button>
              <button onClick={() => handleExport('markdown')} className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium">
                Markdown
              </button>
              <button onClick={() => handleExport('txt')} className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium">
                Plain Text
              </button>
              <button onClick={() => handleExport('copy_md')} className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium">
                <Copy className="h-3.5 w-3.5" /> Copy Note
              </button>
              <button onClick={() => handleExport('share')} className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)]">
                <Share2 className="h-3.5 w-3.5" /> Share / Apple Notes
              </button>
              <button onClick={() => handleExport('shortcut')} className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium">
                Apple Shortcut
              </button>
            </div>
          </div>

          {/* Side-by-side Telugu Panel if active */}
          {showSideBySideTelugu && s?.teluguTranslation && (
            <section className="grid gap-3 rounded-2xl border border-[var(--ap-accent)] bg-[var(--bg-card)] p-4 md:grid-cols-2">
              <div className="space-y-2 border-b pb-3 md:border-b-0 md:border-r md:pr-3 border-[var(--border-subtle)]">
                <span className="text-[11px] font-bold uppercase text-[var(--accent)]">English</span>
                <h3 className="font-bold">{s.title}</h3>
                <p className="text-sm leading-relaxed">{s.executiveSummary}</p>
                <p className="text-xs text-[var(--text-secondary)]">{s.andhraPradeshRelevance}</p>
              </div>
              <div className="space-y-2" lang="te">
                <span className="text-[11px] font-bold uppercase text-[var(--ap-accent)]">తెలుగు (APPSC)</span>
                <h3 className="font-bold">{s.teluguTranslation.title}</h3>
                <p className="text-sm leading-relaxed">{s.teluguTranslation.executiveSummary}</p>
                {s.teluguTranslation.andhraPradeshRelevance && (
                  <p className="text-xs text-[var(--text-secondary)]">
                    {s.teluguTranslation.andhraPradeshRelevance}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Master Editorial Content */}
          {s ? (
            <div className="reader-prose space-y-4">
              <EditorialCard title="Why in News" body={s.whyInNews} />
              <EditorialCard title="Core Concept (2–3 Lines)" body={s.coreConcept} highlight />
              <EditorialCard title="Executive Summary" body={s.executiveSummary} />

              {readingMode !== 'compact' && (
                <>
                  <EditorialCard title="Complete Background" body={s.completeBackground} />
                  <EditorialCard title="Constitutional Provisions" body={s.constitutionalProvisions} />
                  <EditorialCard title="Legal & Policy Framework" body={s.legalAndPolicyFramework} />
                  <EditorialCard title="Official Statistics" body={s.officialStatistics} />
                  <EditorialCard title="Andhra Pradesh Relevance" body={s.andhraPradeshRelevance} />
                  <EditorialCard title="Balanced Critical Analysis" body={s.balancedCriticalAnalysis} />
                  <EditorialCard title="Evidence-Based Way Forward" body={s.evidenceBasedWayForward} />
                </>
              )}

              {readingMode === 'comprehensive' && (
                <>
                  <EditorialCard title="Historical Evolution" body={s.historicalEvolution} />
                  <EditorialCard title="Relevant Committees & Commissions" body={s.relevantCommittees} />
                  <EditorialCard title="Government Schemes" body={s.governmentSchemes} />
                  <EditorialCard title="International Comparisons" body={s.internationalComparisons} />
                  <EditorialCard title="Economic Implications" body={s.economicImplications} />
                  <EditorialCard title="Social Implications" body={s.socialImplications} />
                  <EditorialCard title="Political & Governance Implications" body={s.politicalGovernanceImplications} />
                  <EditorialCard title="Environmental Implications" body={s.environmentalImplications} />
                  <EditorialCard title="Ethical Implications" body={s.ethicalImplications} />
                  <EditorialCard title="Technology Implications" body={s.technologyImplications} />
                  <EditorialCard title="Opportunities & Challenges" body={s.opportunitiesAndChallenges} />
                  <EditorialCard title="Stakeholder Perspectives" body={s.stakeholderPerspectives} />
                </>
              )}

              {s.prelimsFacts.length > 0 && (
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                  <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--accent)]">
                    Prelims Key Facts
                  </h2>
                  <ul className="list-disc space-y-1.5 pl-5 text-sm">
                    {s.prelimsFacts.map((fact, idx) => (
                      <li key={idx}>{fact}</li>
                    ))}
                  </ul>
                </section>
              )}

              {readingMode !== 'compact' && s.trapsAndPitfallsTable && s.trapsAndPitfallsTable.length > 0 && (
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                  <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--warning)]">
                    UPSC / APPSC Traps & Elimination Notes
                  </h2>
                  <div className="space-y-2 text-xs">
                    {s.trapsAndPitfallsTable.map((row, idx) => (
                      <div key={idx} className="rounded-xl bg-[var(--bg-elevated)] p-2.5">
                        <p className="font-semibold text-[var(--danger)]">Trap: {row.trap}</p>
                        <p className="mt-0.5 text-[var(--text-primary)]">Reality: {row.reality}</p>
                        {row.extremeWordNote && (
                          <p className="mt-0.5 text-[var(--text-muted)]">Note: {row.extremeWordNote}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {readingMode !== 'compact' && (s.mains150WordModelAnswer || s.mains250WordModelAnswer) && (
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--accent)]">
                    Mains Model Answers
                  </h2>
                  {s.mains150WordModelAnswer && (
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-muted)]">150-Word Structure</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm">{s.mains150WordModelAnswer}</p>
                    </div>
                  )}
                  {s.mains250WordModelAnswer && (
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-muted)]">250-Word Structure</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm">{s.mains250WordModelAnswer}</p>
                    </div>
                  )}
                </section>
              )}

              {s.verifiedPyqConnections && s.verifiedPyqConnections.length > 0 && (
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                  <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--success)]">
                    Verified PYQ Connections
                  </h2>
                  <ul className="space-y-1.5 text-xs">
                    {s.verifiedPyqConnections.map((p) => (
                      <li key={p.pyqId} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                        <span>
                          <strong>{p.exam} ({p.year}):</strong> {p.linkReason}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Evidence Gaps & Confidence */}
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Evidence Confidence: {s.confidenceAssessment.level}</h2>
                  <span className="text-xs text-[var(--text-muted)]">
                    Basis: {s.confidenceAssessment.extractionQualityBasis}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{s.confidenceAssessment.rationale}</p>
                {s.evidenceGaps.length > 0 && (
                  <div className="rounded-xl bg-[var(--bg-elevated)] p-2.5 text-xs">
                    <p className="flex items-center gap-1 font-semibold text-[var(--warning)]">
                      <AlertTriangle className="h-3.5 w-3.5" /> Evidence Gaps
                    </p>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {s.evidenceGaps.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            </div>
          ) : (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
              <h2 className="text-sm font-bold">Extracted Source Reader</h2>
              <p className="text-xs text-[var(--text-muted)]">
                AI analysis has not run for this event yet ({event.processingState}). You can read the extracted content below or trigger Deep AI Analysis above when your vault is unlocked.
              </p>
              {extracted?.sanitizedHtml ? (
                <div
                  className="reader-prose text-sm leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: extracted.sanitizedHtml }}
                />
              ) : (
                <p className="text-sm text-[var(--text-secondary)]">
                  Tap a source link below or run extraction to fetch accessible article content.
                </p>
              )}
            </section>
          )}

          {/* Contributing Publishers & Event Evolution */}
          {cluster && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
              <h2 className="text-sm font-bold">
                Multi-Source Cluster ({cluster.publishers.length} report{cluster.publishers.length > 1 ? 's' : ''})
              </h2>
              <div className="space-y-1.5">
                {cluster.publishers.map((pub, idx) => (
                  <a
                    key={`${pub.sourceId}-${idx}`}
                    href={pub.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs hover:opacity-90"
                  >
                    <span>
                      <strong>{pub.publisherName}</strong>
                      {pub.isSyndicated ? ' (Syndicated wire)' : ''}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 text-[var(--accent)]" />
                  </a>
                ))}
              </div>
              {event.versionHistory.length > 1 && (
                <div className="border-t border-[var(--border-subtle)] pt-2">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)]">Story Evolution</p>
                  <ul className="mt-1 space-y-1 text-xs text-[var(--text-secondary)]">
                    {event.versionHistory.map((v) => (
                      <li key={v.version}>
                        v{v.version} ({v.updatedAt.slice(0, 10)}): {v.changeSummary}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Inline Highlight & Annotation Capture */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2.5">
            <h2 className="flex items-center gap-1.5 text-sm font-bold">
              <Highlighter className="h-4 w-4 text-[var(--warning)]" /> Quick Highlight & Personal Note
            </h2>
            <textarea
              value={highlightText}
              onChange={(e) => setHighlightText(e.target.value)}
              placeholder="Paste key quote, statistic, or constitutional clause to highlight..."
              rows={2}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2.5 text-xs"
            />
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Optional Mains angle or personal annotation..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2.5 text-xs"
            />
            <button
              onClick={handleSaveHighlight}
              className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
            >
              Save Highlight & Note Locally
            </button>
          </section>
        </div>
      </main>
    </div>
  );
};

const EditorialCard: React.FC<{ title: string; body?: string; highlight?: boolean }> = ({
  title,
  body,
  highlight,
}) => {
  if (!body || !body.trim()) return null;
  return (
    <section
      className={`rounded-2xl border p-4 ${
        highlight
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
      }`}
    >
      <h2 className="mb-1.5 text-sm font-bold uppercase tracking-wide text-[var(--accent)]">{title}</h2>
      <p className="whitespace-pre-wrap text-sm leading-relaxed">{body}</p>
    </section>
  );
};
