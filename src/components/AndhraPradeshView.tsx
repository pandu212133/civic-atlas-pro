import React, { useState } from 'react';
import { ExternalLink, Languages, Landmark, MapPin } from 'lucide-react';
import { OFFICIAL_PORTAL_DIRECTORIES } from '../data/sourceRegistry';
import { AP_SPECIALIZED_TOPICS, SEED_SYLLABUS_TOPICS } from '../data/syllabusData';
import type { NewsEventRecord } from '../types/domain';

interface AndhraPradeshViewProps {
  events: NewsEventRecord[];
  onSelectEvent: (ev: NewsEventRecord) => void;
}

export const AndhraPradeshView: React.FC<AndhraPradeshViewProps> = ({
  events,
  onSelectEvent,
}) => {
  const [selectedTopic, setSelectedTopic] = useState<string>('All');
  const [selectedPaper, setSelectedPaper] = useState<string>('All');
  const [languageView, setLanguageView] = useState<'bilingual' | 'en' | 'te'>('bilingual');

  const apEvents = events
    .filter((e) => e.isAndhraPradesh)
    .sort((a, b) => b.appscScore - a.appscScore);

  const filteredEvents = apEvents.filter((ev) => {
    if (selectedTopic !== 'All') {
      const matchesTopic =
        ev.apTopics.includes(selectedTopic) ||
        ev.title.toLowerCase().includes(selectedTopic.toLowerCase());
      if (!matchesTopic) return false;
    }
    if (selectedPaper !== 'All') {
      if (!ev.syllabusTags.some((t) => t.includes(selectedPaper))) return false;
    }
    return true;
  });

  const appscSyllabus = SEED_SYLLABUS_TOPICS.filter((t) => t.exam === 'APPSC');
  const apPortals = OFFICIAL_PORTAL_DIRECTORIES.filter((p) =>
    /AP|Andhra|High Court of Andhra/i.test(p.name)
  );

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-[var(--ap-accent)] bg-[var(--bg-card)] p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ap-accent)]">
              APPSC Group 1 Standalone Module
            </p>
            <h1 className="text-lg font-bold">Andhra Pradesh Intelligence</h1>
          </div>
          <button
            onClick={() =>
              setLanguageView((prev) =>
                prev === 'bilingual' ? 'te' : prev === 'te' ? 'en' : 'bilingual'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ap-soft)] px-3 py-2 text-xs font-semibold text-[var(--ap-accent)]"
          >
            <Languages className="h-3.5 w-3.5" />
            {languageView === 'bilingual'
              ? 'EN + తెలుగు'
              : languageView === 'te'
              ? 'తెలుగు Focus'
              : 'English'}
          </button>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Aligned to official APPSC Group 1 Prelims (Papers I & II, 1/3rd negative marking) and Mains (5 Merit Papers = 750 + Interview 75 = 825 marks, plus Qualifying Telugu & English).
        </p>
      </section>

      {/* APPSC Paper Filter */}
      <section className="space-y-2">
        <p className="text-xs font-semibold text-[var(--text-muted)]">APPSC Syllabus Papers</p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedPaper('All')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${
              selectedPaper === 'All'
                ? 'bg-[var(--ap-accent)] text-white'
                : 'bg-[var(--bg-card)] border border-[var(--border-subtle)]'
            }`}
          >
            All Papers
          </button>
          {appscSyllabus.map((paper) => (
            <button
              key={paper.id}
              onClick={() => setSelectedPaper(paper.paper)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${
                selectedPaper === paper.paper
                  ? 'bg-[var(--ap-accent)] text-white'
                  : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {paper.paper}
            </button>
          ))}
        </div>
      </section>

      {/* 17 Specialized Topic Trackers */}
      <section className="space-y-2">
        <p className="text-xs font-semibold text-[var(--text-muted)]">
          17 AP Specialized Topic Trackers
        </p>
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setSelectedTopic('All')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
              selectedTopic === 'All'
                ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            All Topics ({apEvents.length})
          </button>
          {AP_SPECIALIZED_TOPICS.map((topic) => (
            <button
              key={topic}
              onClick={() => setSelectedTopic(topic)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                selectedTopic === topic
                  ? 'bg-[var(--ap-accent)] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              {topic}
            </button>
          ))}
        </div>
      </section>

      {/* AP Events List */}
      <section className="space-y-2.5">
        {filteredEvents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center text-xs text-[var(--text-muted)]">
            No AP updates matched this filter yet. Sync feeds in Today or import an AP article in Research.
          </div>
        ) : (
          filteredEvents.map((ev) => (
            <article
              key={ev.id}
              onClick={() => onSelectEvent(ev)}
              className="cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="rounded-full bg-[var(--ap-soft)] px-2.5 py-0.5 font-bold text-[var(--ap-accent)]">
                  APPSC {ev.appscScore}/100 · {ev.appscPriority}
                </span>
                <span className="text-[var(--text-muted)]">{ev.eventDate.slice(0, 10)}</span>
              </div>
              <h2 className="text-sm font-bold leading-snug">{ev.title}</h2>
              {ev.apTopics.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {ev.apTopics.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                    >
                      <MapPin className="h-2.5 w-2.5" /> {t}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </section>

      {/* Official AP Portals Quick Directory */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2.5">
        <h2 className="flex items-center gap-1.5 text-sm font-bold">
          <Landmark className="h-4 w-4 text-[var(--ap-accent)]" /> Official Andhra Pradesh Portals
        </h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {apPortals.map((p) => (
            <a
              key={p.url}
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs"
            >
              <div>
                <p className="font-semibold">{p.name}</p>
                <p className="text-[11px] text-[var(--text-muted)]">{p.scope}</p>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};
