import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookMarked,
  Brain,
  Home,
  KeyRound,
  Landmark,
  Layers,
  Settings,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { AndhraPradeshView } from './components/AndhraPradeshView';
import { EventDetailSheet } from './components/EventDetailSheet';
import { LibraryView } from './components/LibraryView';
import { ResearchView } from './components/ResearchView';
import { RevisionView } from './components/RevisionView';
import { TodayView } from './components/TodayView';
import { VaultAndSourcesModal } from './components/VaultAndSourcesModal';
import { DEFAULT_PREFERENCES, db, getPreferences } from './db/database';
import { vaultSession } from './security/cryptoVault';
import {
  ensureInitialSeedData,
  refreshLiveSources,
  syncPrebuiltFeedIndex,
} from './services/newsIngestion';
import { getTodayQuotaRecord } from './services/nvidiaClient';
import { runAlwaysOnProcessingCycle } from './services/ragPipeline';
import type {
  AIProcessingJobRecord,
  BookmarkRecord,
  ConstitutionalProvisionRecord,
  FeedHealthRecord,
  FlashcardRecord,
  GovernmentSchemeRecord,
  NewsEventRecord,
  NoteRecord,
  PYQRecord,
  PlaceInNewsRecord,
  PracticeQuestionRecord,
  PreferencesRecord,
  ReportIndexRecord,
  SourceRecord,
  UsageQuotaRecord,
} from './types/domain';

type PrimaryTab = 'today' | 'ap' | 'research' | 'revision' | 'library';

export function App() {
  const [activeTab, setActiveTab] = useState<PrimaryTab>('today');
  const [prefs, setPrefs] = useState<PreferencesRecord>(DEFAULT_PREFERENCES);
  const [events, setEvents] = useState<NewsEventRecord[]>([]);
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [feedHealth, setFeedHealth] = useState<FeedHealthRecord[]>([]);
  const [jobs, setJobs] = useState<AIProcessingJobRecord[]>([]);
  const [pyqs, setPyqs] = useState<PYQRecord[]>([]);
  const [mcqs, setMcqs] = useState<PracticeQuestionRecord[]>([]);
  const [flashcards, setFlashcards] = useState<FlashcardRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [schemes, setSchemes] = useState<GovernmentSchemeRecord[]>([]);
  const [constitution, setConstitution] = useState<ConstitutionalProvisionRecord[]>([]);
  const [places, setPlaces] = useState<PlaceInNewsRecord[]>([]);
  const [reports, setReports] = useState<ReportIndexRecord[]>([]);
  const [quota, setQuota] = useState<UsageQuotaRecord | null>(null);
  const [todayCompletedCount, setTodayCompletedCount] = useState(0);

  const [selectedEvent, setSelectedEvent] = useState<NewsEventRecord | null>(null);
  const [researchEventId, setResearchEventId] = useState<string | null>(null);
  const [modalSection, setModalSection] = useState<'vault' | 'sources' | 'settings' | null>(null);
  const [vaultUnlocked, setVaultUnlocked] = useState(vaultSession.isUnlocked());
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusText, setSyncStatusText] = useState<string | null>(null);

  const reloadAllData = useCallback(async () => {
    const [
      loadedPrefs,
      loadedEvents,
      loadedSources,
      loadedHealth,
      loadedJobs,
      loadedPyqs,
      loadedMcqs,
      loadedCards,
      loadedBookmarks,
      loadedNotes,
      loadedSchemes,
      loadedConstitution,
      loadedPlaces,
      loadedReports,
      loadedQuota,
      loadedProgress,
    ] = await Promise.all([
      getPreferences(),
      db.newsEvents.toArray(),
      db.sources.toArray(),
      db.feedHealth.toArray(),
      db.aiProcessingJobs.toArray(),
      db.pyqs.toArray(),
      db.practiceQuestions.toArray(),
      db.flashcards.toArray(),
      db.bookmarks.toArray(),
      db.notes.toArray(),
      db.governmentSchemes.toArray(),
      db.constitutionalProvisions.toArray(),
      db.placesInNews.toArray(),
      db.reports.toArray(),
      getTodayQuotaRecord(),
      db.readingProgress.where('dateKey').equals(new Date().toISOString().slice(0, 10)).count(),
    ]);

    setPrefs(loadedPrefs);
    setEvents(loadedEvents);
    setSources(loadedSources);
    setFeedHealth(loadedHealth);
    setJobs(loadedJobs);
    setPyqs(loadedPyqs);
    setMcqs(loadedMcqs);
    setFlashcards(loadedCards);
    setBookmarks(loadedBookmarks);
    setNotes(loadedNotes);
    setSchemes(loadedSchemes);
    setConstitution(loadedConstitution);
    setPlaces(loadedPlaces);
    setReports(loadedReports);
    setQuota(loadedQuota);
    setTodayCompletedCount(loadedProgress);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
    document.documentElement.style.setProperty('--reader-font-size', `${prefs.fontSizePx}px`);
  }, [prefs.theme, prefs.fontSizePx]);

  useEffect(() => {
    const unsubVault = vaultSession.subscribe(() => {
      setVaultUnlocked(vaultSession.isUnlocked());
    });
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveTab('library');
      }
    };
    window.addEventListener('keydown', onKeyDown);

    (async () => {
      await ensureInitialSeedData();
      try {
        await syncPrebuiltFeedIndex();
      } catch {
        // Offline or feed-index.json not present yet
      }
      await reloadAllData();
    })();

    return () => {
      unsubVault();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [reloadAllData]);

  // Always-on AI processing whenever vault is unlocked and app is online
  useEffect(() => {
    if (!vaultUnlocked || !isOnline || !prefs.autoProcessWhenUnlocked) return;
    let cancelled = false;
    (async () => {
      const result = await runAlwaysOnProcessingCycle({
        maxItems: 5,
        onProgress: (msg) => {
          if (!cancelled) setSyncStatusText(msg);
        },
      });
      if (!cancelled) {
        if (result.pausedReason) {
          setSyncStatusText(result.pausedReason);
        } else if (result.processed > 0) {
          setSyncStatusText(`Processed ${result.processed} event(s) with grounded AI analysis.`);
        }
        await reloadAllData();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vaultUnlocked, isOnline, prefs.autoProcessWhenUnlocked, reloadAllData]);

  const handleRefreshFeeds = async () => {
    setIsSyncing(true);
    setSyncStatusText('Syncing 6-hour public feed index & enabled sources...');
    try {
      const idxRes = await syncPrebuiltFeedIndex();
      let liveNew = 0;
      if (isOnline) {
        const liveRes = await refreshLiveSources();
        liveNew = liveRes.newArticles;
      }
      setSyncStatusText(
        `Sync complete: ${idxRes.synced} from scheduled index, ${liveNew} from live feeds (${idxRes.duplicates} duplicates skipped).`
      );
      await reloadAllData();
    } catch (err) {
      setSyncStatusText(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRunAiQueue = async () => {
    setSyncStatusText('Running AI research & verification queue...');
    const res = await runAlwaysOnProcessingCycle({
      maxItems: 6,
      onProgress: (msg) => setSyncStatusText(msg),
    });
    setSyncStatusText(
      res.pausedReason
        ? res.pausedReason
        : `Completed AI processing for ${res.processed} queued item(s).`
    );
    await reloadAllData();
  };

  const nowIso = new Date().toISOString();
  const dueFlashcardsCount = flashcards.filter((f) => f.nextReviewAt <= nowIso).length;

  const navItems: Array<{ id: PrimaryTab; label: string; icon: React.ReactNode }> = [
    { id: 'today', label: 'Today', icon: <Home className="h-5 w-5" /> },
    { id: 'ap', label: 'Andhra Pradesh', icon: <Landmark className="h-5 w-5" /> },
    { id: 'research', label: 'Research', icon: <Sparkles className="h-5 w-5" /> },
    { id: 'revision', label: 'Revision', icon: <Layers className="h-5 w-5" /> },
    { id: 'library', label: 'Library', icon: <BookMarked className="h-5 w-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] md:flex">
      {/* Desktop / iPad Split Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-[var(--border-subtle)] md:bg-[var(--bg-card)] md:p-4">
        <div className="mb-6 flex items-center gap-2.5">
          <img
            src="./icons/civic-atlas-icon.svg"
            alt="Civic Atlas Pro"
            className="h-9 w-9 rounded-xl"
          />
          <div>
            <p className="text-sm font-extrabold tracking-tight">Civic Atlas Pro</p>
            <p className="text-[11px] text-[var(--text-muted)]">UPSC &amp; APPSC Intelligence</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                activeTab === item.id
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
          <button
            onClick={() => setModalSection('vault')}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)]"
          >
            <KeyRound className="h-4 w-4 text-[var(--accent)]" /> AI Vault &amp; Models
          </button>
          <button
            onClick={() => setModalSection('sources')}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)]"
          >
            <Activity className="h-4 w-4 text-[var(--success)]" /> Source Observatory
          </button>
          <button
            onClick={() => setModalSection('settings')}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)]"
          >
            <Settings className="h-4 w-4 text-[var(--text-muted)]" /> Settings &amp; Backups
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Mobile Bar (iPhone 16 Pro Max Dynamic Island Safe Area) */}
        <header className="safe-top sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/95 px-4 py-2.5 backdrop-blur-md md:hidden">
          <div className="flex items-center gap-2">
            <img
              src="./icons/civic-atlas-icon.svg"
              alt="Civic Atlas Pro"
              className="h-7 w-7 rounded-lg"
            />
            <span className="text-sm font-extrabold">Civic Atlas Pro</span>
          </div>
          <div className="flex items-center gap-1.5">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warning)]/20 px-2 py-1 text-[10px] font-bold text-[var(--warning)]">
                <WifiOff className="h-3 w-3" /> Offline
              </span>
            )}
            <button
              onClick={() => setModalSection('vault')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-elevated)]"
              aria-label="Open AI Vault"
            >
              <Brain className="h-4 w-4 text-[var(--accent)]" />
            </button>
            <button
              onClick={() => setModalSection('sources')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-elevated)]"
              aria-label="Open Source Health"
            >
              <Activity className="h-4 w-4" />
            </button>
            <button
              onClick={() => setModalSection('settings')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-elevated)]"
              aria-label="Open Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {!isOnline && (
          <div className="hidden md:flex items-center justify-center gap-2 bg-[var(--ap-soft)] py-1.5 text-xs font-semibold text-[var(--ap-accent)]">
            <WifiOff className="h-3.5 w-3.5" /> Offline Mode Active — Reading, MiniSearch, Flashcards &amp; Exports remain available locally.
          </div>
        )}

        <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-tab-bar md:pb-8">
          {activeTab === 'today' && (
            <TodayView
              events={events}
              jobs={jobs}
              feedHealth={feedHealth}
              prefs={prefs}
              quota={quota}
              dueFlashcardsCount={dueFlashcardsCount}
              todayCompletedCount={todayCompletedCount}
              vaultUnlocked={vaultUnlocked}
              isSyncing={isSyncing}
              syncStatusText={syncStatusText}
              onRefreshFeeds={() => void handleRefreshFeeds()}
              onRunAiQueue={() => void handleRunAiQueue()}
              onSelectEvent={setSelectedEvent}
              onOpenVaultSettings={() => setModalSection('vault')}
              onOpenSources={() => setModalSection('sources')}
            />
          )}
          {activeTab === 'ap' && (
            <AndhraPradeshView events={events} onSelectEvent={setSelectedEvent} />
          )}
          {activeTab === 'research' && (
            <ResearchView
              events={events}
              initialEventId={researchEventId}
              vaultUnlocked={vaultUnlocked}
              onOpenVaultSettings={() => setModalSection('vault')}
              onDataChanged={() => void reloadAllData()}
            />
          )}
          {activeTab === 'revision' && (
            <RevisionView
              pyqs={pyqs}
              mcqs={mcqs}
              flashcards={flashcards}
              onDataChanged={() => void reloadAllData()}
            />
          )}
          {activeTab === 'library' && (
            <LibraryView
              events={events}
              bookmarks={bookmarks}
              notes={notes}
              schemes={schemes}
              constitution={constitution}
              places={places}
              reports={reports}
              onSelectEvent={setSelectedEvent}
            />
          )}
        </main>
      </div>

      {/* Primary iPhone 16 Pro Max Bottom Tab Bar (One-Handed Thumb Reach) */}
      <nav
        className="safe-bottom fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md md:hidden"
        aria-label="Primary navigation"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 pt-1.5 text-[10px] font-semibold ${
                active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-[74px]">{item.label === 'Andhra Pradesh' ? 'AP' : item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {selectedEvent && (
        <EventDetailSheet
          event={selectedEvent}
          prefs={prefs}
          vaultUnlocked={vaultUnlocked}
          onClose={() => setSelectedEvent(null)}
          onOpenInResearch={(eventId) => {
            setSelectedEvent(null);
            setResearchEventId(eventId);
            setActiveTab('research');
          }}
          onUpdated={() => void reloadAllData()}
        />
      )}

      {modalSection && (
        <VaultAndSourcesModal
          initialSection={modalSection}
          prefs={prefs}
          sources={sources}
          feedHealth={feedHealth}
          quota={quota}
          vaultUnlocked={vaultUnlocked}
          onClose={() => setModalSection(null)}
          onDataChanged={() => void reloadAllData()}
        />
      )}
    </div>
  );
}

export default App;
