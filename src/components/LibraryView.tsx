import React, { useState } from 'react';
import { BookOpen, FileText, MapPin, Scale, Search, Share2 } from 'lucide-react';
import { db } from '../db/database';
import {
  generateA4PdfBytes,
  generateDocxBytes,
  logExportAction,
  shareToAppleNotesOrSheet,
  triggerBlobDownload,
} from '../services/exportEngine';
import {
  ALL_COMPILATION_TYPES,
  buildPeriodicCompilation,
  searchKnowledgeBaseLocal,
  type CompilationType,
  type LocalSearchHit,
} from '../services/searchAndCompilations';
import type {
  BookmarkRecord,
  ConstitutionalProvisionRecord,
  GovernmentSchemeRecord,
  NewsEventRecord,
  NoteRecord,
  PlaceInNewsRecord,
  ReportIndexRecord,
} from '../types/domain';

interface LibraryViewProps {
  events: NewsEventRecord[];
  bookmarks: BookmarkRecord[];
  notes: NoteRecord[];
  schemes: GovernmentSchemeRecord[];
  constitution: ConstitutionalProvisionRecord[];
  places: PlaceInNewsRecord[];
  reports: ReportIndexRecord[];
  onSelectEvent: (ev: NewsEventRecord) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  events,
  bookmarks,
  notes,
  schemes,
  constitution,
  places,
  reports,
  onSelectEvent,
}) => {
  const [query, setQuery] = useState('');
  const [searchHits, setSearchHits] = useState<LocalSearchHit[]>([]);
  const [activeSection, setActiveSection] = useState<
    'compilations' | 'bookmarks' | 'databases' | 'notes'
  >('compilations');
  const [selectedCompilation, setSelectedCompilation] = useState<CompilationType>('Morning briefing');
  const [compilationNotice, setCompilationNotice] = useState<string | null>(null);

  const handleSearch = async (value: string) => {
    setQuery(value);
    if (!value.trim()) {
      setSearchHits([]);
      return;
    }
    const hits = await searchKnowledgeBaseLocal(value);
    setSearchHits(hits);
  };

  const handleExportCompilation = async (format: 'pdf' | 'docx' | 'markdown' | 'share') => {
    const compiled = await buildPeriodicCompilation(selectedCompilation);
    const items = compiled.events.map((ev) => ({
      event: ev,
      analysis: compiled.analyses[ev.id],
    }));
    const slug = selectedCompilation.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    if (format === 'markdown') {
      triggerBlobDownload(compiled.markdown, `${slug}.md`, 'text/markdown;charset=utf-8');
      await logExportAction({
        format: 'markdown',
        scope: 'compilation',
        title: selectedCompilation,
        itemCount: items.length,
        success: true,
      });
      setCompilationNotice(`Exported ${selectedCompilation} (${items.length} events) as Markdown.`);
    } else if (format === 'pdf') {
      const pdfBytes = generateA4PdfBytes(`Civic Atlas — ${selectedCompilation}`, items);
      triggerBlobDownload(pdfBytes, `${slug}.pdf`, 'application/pdf');
      await logExportAction({
        format: 'pdf',
        scope: 'compilation',
        title: selectedCompilation,
        itemCount: items.length,
        success: true,
      });
      setCompilationNotice(`Exported ${selectedCompilation} (${items.length} events) as A4 PDF.`);
    } else if (format === 'docx') {
      const docxBytes = await generateDocxBytes(`Civic Atlas — ${selectedCompilation}`, items);
      triggerBlobDownload(
        docxBytes,
        `${slug}.docx`,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      await logExportAction({
        format: 'docx',
        scope: 'compilation',
        title: selectedCompilation,
        itemCount: items.length,
        success: true,
      });
      setCompilationNotice(`Exported ${selectedCompilation} (${items.length} events) as Word .docx.`);
    } else if (format === 'share') {
      const res = await shareToAppleNotesOrSheet({
        title: selectedCompilation,
        text: compiled.markdown,
      });
      setCompilationNotice(
        res.shared ? 'Shared via System Share Sheet.' : 'Copied compilation Markdown to clipboard.'
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Offline Full-Text Search Bar */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 space-y-2.5">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => void handleSearch(e.target.value)}
            placeholder="Offline full-text search (events, schemes, Constitution, PYQs, places)..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] py-2 pl-9 pr-3 text-xs"
          />
        </div>
        {query.trim() && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-[var(--text-muted)]">
              Local MiniSearch Results ({searchHits.length}) — Zero AI tokens used
            </p>
            {searchHits.map((hit) => (
              <div
                key={hit.id}
                onClick={() => {
                  if (hit.kind === 'event') {
                    const ev = events.find((e) => e.id === hit.targetId);
                    if (ev) onSelectEvent(ev);
                  }
                }}
                className="cursor-pointer rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs"
              >
                <p className="font-semibold">{hit.title}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  [{hit.kind.toUpperCase()}] {hit.subtitle}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section Switcher */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['compilations', 'Briefings & Magazines'],
            ['databases', 'Knowledge DBs'],
            ['bookmarks', `Bookmarks (${bookmarks.length})`],
            ['notes', `Notes (${notes.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setActiveSection(id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
              activeSection === id
                ? 'bg-[var(--accent)] text-white'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeSection === 'compilations' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
          <h2 className="flex items-center gap-1.5 text-sm font-bold">
            <BookOpen className="h-4 w-4 text-[var(--accent)]" /> Daily & Periodic Compilations
          </h2>
          <select
            value={selectedCompilation}
            onChange={(e) => setSelectedCompilation(e.target.value as CompilationType)}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
          >
            {ALL_COMPILATION_TYPES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void handleExportCompilation('pdf')}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white"
            >
              <FileText className="h-3.5 w-3.5" /> Export A4 PDF
            </button>
            <button
              onClick={() => void handleExportCompilation('docx')}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
            >
              <FileText className="h-3.5 w-3.5" /> Export .docx
            </button>
            <button
              onClick={() => void handleExportCompilation('markdown')}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
            >
              Markdown
            </button>
            <button
              onClick={() => void handleExportCompilation('share')}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent)]"
            >
              <Share2 className="h-3.5 w-3.5" /> Apple Notes
            </button>
          </div>
          {compilationNotice && (
            <p className="rounded-xl bg-[var(--bg-elevated)] p-2.5 text-xs text-[var(--text-secondary)]">
              {compilationNotice}
            </p>
          )}
        </section>
      )}

      {activeSection === 'databases' && (
        <div className="space-y-3">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <Scale className="h-4 w-4 text-[var(--accent)]" /> Constitutional Articles & Schedules ({constitution.length})
            </h3>
            {constitution.map((c) => (
              <div key={c.id} className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs space-y-1">
                <p className="font-bold">{c.articleOrSchedule} — {c.title}</p>
                <p className="text-[var(--text-secondary)]">{c.summary}</p>
                {c.landmarkCases.length > 0 && (
                  <p className="text-[11px] text-[var(--accent)]">Cases: {c.landmarkCases.join('; ')}</p>
                )}
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2">
            <h3 className="text-sm font-bold">Government Schemes ({schemes.length})</h3>
            {schemes.map((s) => (
              <div key={s.id} className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs space-y-1">
                <p className="font-bold">{s.name} ({s.level})</p>
                <p className="text-[var(--text-secondary)]">{s.objective}</p>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <MapPin className="h-4 w-4 text-[var(--ap-accent)]" /> Places in News ({places.length})
            </h3>
            {places.map((p) => (
              <div key={p.id} className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs space-y-1">
                <p className="font-bold">{p.name} ({p.coordinates})</p>
                <p className="text-[var(--text-secondary)]">{p.significance}</p>
                <p className="text-[11px] text-[var(--ap-accent)]">Map Cue: {p.mapCue}</p>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2">
            <h3 className="text-sm font-bold">Reports & Indices ({reports.length})</h3>
            {reports.map((r) => (
              <div key={r.id} className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs">
                <p className="font-bold">{r.name} — {r.issuingBody} ({r.year})</p>
                <p className="text-[var(--text-secondary)]">{r.keyFindings.join(' ')}</p>
              </div>
            ))}
          </section>
        </div>
      )}

      {activeSection === 'bookmarks' && (
        <section className="space-y-2">
          {bookmarks.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center text-xs text-[var(--text-muted)]">
              No bookmarks saved yet.
            </p>
          ) : (
            bookmarks.map((bm) => (
              <div
                key={bm.id}
                onClick={async () => {
                  const ev = await db.newsEvents.get(bm.targetId);
                  if (ev) onSelectEvent(ev);
                }}
                className="cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-xs"
              >
                <p className="font-bold">{bm.title}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Collection: {bm.collectionName} · {bm.createdAt.slice(0, 10)}
                </p>
              </div>
            ))
          )}
        </section>
      )}

      {activeSection === 'notes' && (
        <section className="space-y-2">
          {notes.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center text-xs text-[var(--text-muted)]">
              No personal notes saved yet. Add highlights and notes inside any article reader.
            </p>
          ) : (
            notes.map((n) => (
              <div key={n.id} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-xs space-y-1">
                <p className="font-bold">{n.title}</p>
                <p className="whitespace-pre-wrap text-[var(--text-secondary)]">{n.contentMarkdown}</p>
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
};
