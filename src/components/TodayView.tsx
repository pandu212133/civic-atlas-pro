import React, { useState } from 'react';
import {
  AlertCircle,
  Clock,
  Cpu,
  Flame,
  Globe,
  Landmark,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AIProcessingJobRecord,
  FeedHealthRecord,
  NewsEventRecord,
  PreferencesRecord,
  UsageQuotaRecord,
} from '../types/domain';

interface TodayViewProps {
  events: NewsEventRecord[];
  jobs: AIProcessingJobRecord[];
  feedHealth: FeedHealthRecord[];
  prefs: PreferencesRecord;
  quota: UsageQuotaRecord | null;
  dueFlashcardsCount: number;
  todayCompletedCount: number;
  vaultUnlocked: boolean;
  isSyncing: boolean;
  syncStatusText: string | null;
  onRefreshFeeds: () => void;
  onRunAiQueue: () => void;
  onSelectEvent: (event: NewsEventRecord) => void;
  onOpenVaultSettings: () => void;
  onOpenSources: () => void;
}

type StudyDuration = 'all' | '5m' | '15m' | '30m';

export const TodayView: React.FC<TodayViewProps> = ({
  events,
  jobs,
  feedHealth,
  prefs,
  quota,
  dueFlashcardsCount,
  todayCompletedCount,
  vaultUnlocked,
  isSyncing,
  syncStatusText,
  onRefreshFeeds,
  onRunAiQueue,
  onSelectEvent,
  onOpenVaultSettings,
  onOpenSources,
}) => {
  const [studyMode, setStudyMode] = useState<StudyDuration>('all');
  const [geoFilter, setGeoFilter] = useState<'All' | 'Essential' | 'Official'>('All');

  const essentialCount = events.filter((e) => e.upscScore >= 85 || e.appscScore >= 85).length;
  const apCount = events.filter((e) => e.isAndhraPradesh).length;
  const nationalCount = events.filter((e) => e.geography === 'India' && !e.isAndhraPradesh).length;
  const intlCount = events.filter((e) => e.geography === 'International').length;
  const queuedJobsCount = jobs.filter((j) => j.state !== 'Ready').length;
  const failingSourcesCount = feedHealth.filter((h) => h.consecutiveFailures > 0).length;

  const sortedEvents = [...events].sort((a, b) => {
    const scoreA = Math.max(a.upscScore, a.appscScore);
    const scoreB = Math.max(b.upscScore, b.appscScore);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.eventDate.localeCompare(a.eventDate);
  });

  let filtered = sortedEvents;
  if (geoFilter === 'Essential') {
    filtered = filtered.filter((e) => e.upscScore >= 85 || e.appscScore >= 85);
  } else if (geoFilter === 'Official') {
    filtered = filtered.filter((e) => e.syllabusTags.some((t) => /polity|economy|govt/i.test(t)));
  }

  if (studyMode === '5m') filtered = filtered.slice(0, 3);
  else if (studyMode === '15m') filtered = filtered.slice(0, 7);
  else if (studyMode === '30m') filtered = filtered.slice(0, 14);

  const highPriorityTopics = Array.from(
    new Set(
      sortedEvents
        .slice(0, 12)
        .flatMap((e) => e.syllabusTags)
    )
  ).slice(0, 6);

  return (
    <div className="space-y-4">
      {/* Action Header & Status */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              Daily Intelligence Briefing
            </p>
            <h1 className="text-lg font-bold">Today&apos;s Command Center</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Feed Sync: {prefs.lastFeedSyncAt ? prefs.lastFeedSyncAt.slice(0, 16).replace('T', ' ') : 'Not synced yet'} ·
              AI Run: {prefs.lastAiRunAt ? prefs.lastAiRunAt.slice(0, 16).replace('T', ' ') : 'Pending'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onRefreshFeeds}
              disabled={isSyncing}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              Sync News
            </button>
          </div>
        </div>

        {syncStatusText && (
          <p className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {syncStatusText}
          </p>
        )}

        {/* Vault & Quota Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)] px-3 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            {vaultUnlocked ? (
              <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
            ) : (
              <Lock className="h-4 w-4 text-[var(--warning)]" />
            )}
            <span>
              {vaultUnlocked
                ? `AI Vault Unlocked · ${quota?.deepAnalysesRun ?? 0}/${prefs.maxDeepAnalysesPerDay} deep analyses today`
                : 'AI Vault Locked — unlock to auto-process queued articles'}
            </span>
          </div>
          {vaultUnlocked ? (
            <button
              onClick={onRunAiQueue}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 font-semibold text-white"
            >
              <Sparkles className="h-3 w-3" /> Process Queue ({queuedJobsCount})
            </button>
          ) : (
            <button
              onClick={onOpenVaultSettings}
              className="rounded-lg bg-[var(--ap-accent)] px-2.5 py-1 font-semibold text-white"
            >
              Unlock / Setup Key
            </button>
          )}
        </div>
      </section>

      {/* Metrics Grid */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatTile icon={<Flame className="h-4 w-4 text-[var(--danger)]" />} label="Essential (85+)" value={essentialCount} />
        <StatTile icon={<Landmark className="h-4 w-4 text-[var(--ap-accent)]" />} label="Andhra Pradesh" value={apCount} />
        <StatTile icon={<Globe className="h-4 w-4 text-[var(--accent)]" />} label="National / Intl" value={`${nationalCount} / ${intlCount}`} />
        <StatTile icon={<Cpu className="h-4 w-4 text-[var(--success)]" />} label="Flashcards Due / Read" value={`${dueFlashcardsCount} / ${todayCompletedCount}`} />
      </section>

      {/* Source Health Warning if any */}
      {failingSourcesCount > 0 && (
        <button
          onClick={onOpenSources}
          className="flex w-full items-center justify-between rounded-2xl border border-[var(--warning)] bg-[var(--ap-soft)] px-4 py-2.5 text-left text-xs text-[var(--ap-accent)]"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {failingSourcesCount} source(s) reported CORS/fetch errors during last refresh.
          </span>
          <span className="font-semibold underline">Inspect</span>
        </button>
      )}

      {/* Study Mode Selector (5 / 15 / 30 min) */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          <Clock className="h-3.5 w-3.5 text-[var(--accent)]" /> Study Mode:
        </div>
        <div className="flex gap-1.5">
          {(
            [
              ['all', 'Full'],
              ['5m', '5 min (Top 3)'],
              ['15m', '15 min (Top 7)'],
              ['30m', '30 min (Top 14)'],
            ] as Array<[StudyDuration, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setStudyMode(id)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                studyMode === id
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* High Priority Topics & Filter Chips */}
      <section className="space-y-2">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(['All', 'Essential', 'Official'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setGeoFilter(f)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                geoFilter === f
                  ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
              }`}
            >
              {f}
            </button>
          ))}
          {highPriorityTopics.map((topic) => (
            <span
              key={topic}
              className="shrink-0 rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
            >
              {topic}
            </span>
          ))}
        </div>

        {/* Event Feed List */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center space-y-2">
            <p className="text-sm font-semibold">No news events in local database yet.</p>
            <p className="text-xs text-[var(--text-muted)]">
              Tap <strong>Sync News</strong> to pull the 6-hour public feed index or refresh live sources, or import an article URL in Research.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((ev) => (
              <article
                key={ev.id}
                onClick={() => onSelectEvent(ev)}
                className="cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 transition active:scale-[0.99]"
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-bold text-[var(--accent)]">
                      UPSC {ev.upscScore}
                    </span>
                    <span className="rounded-full bg-[var(--ap-soft)] px-2 py-0.5 font-bold text-[var(--ap-accent)]">
                      APPSC {ev.appscScore}
                    </span>
                    {ev.isAndhraPradesh && (
                      <span className="rounded-full border border-[var(--ap-accent)] px-2 py-0.5 font-semibold text-[var(--ap-accent)]">
                        AP Focus
                      </span>
                    )}
                  </div>
                  <span className="text-[var(--text-muted)]">{ev.processingState}</span>
                </div>
                <h2 className="text-sm font-bold leading-snug sm:text-base">{ev.title}</h2>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <span>{ev.syllabusTags.slice(0, 2).join(' · ') || ev.geography}</span>
                  <span>{ev.eventDate.slice(0, 10)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: number | string }> = ({
  icon,
  label,
  value,
}) => (
  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
    <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
      {icon}
      <span>{label}</span>
    </div>
    <p className="mt-1 text-lg font-bold">{value}</p>
  </div>
);
