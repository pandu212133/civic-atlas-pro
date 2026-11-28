import React, { useEffect, useState } from 'react';
import { FilePlus2, Lock, Send, Sparkles } from 'lucide-react';
import { db } from '../db/database';
import { importManualArticle } from '../services/newsIngestion';
import { runResearchChatTurn } from '../services/ragPipeline';
import type { NewsEventRecord, ResearchChatRecord } from '../types/domain';

interface ResearchViewProps {
  events: NewsEventRecord[];
  initialEventId?: string | null;
  vaultUnlocked: boolean;
  onOpenVaultSettings: () => void;
  onDataChanged: () => void;
}

const QUICK_COMMANDS = [
  'Explain this topic from basics.',
  'Explain like a UPSC lecturer.',
  'Compare government and critical perspectives.',
  'Find relevant constitutional provisions.',
  'Explain Andhra Pradesh implications.',
  'Generate a 250-word mains answer.',
  'Verify these statistics against sources.',
  'Generate ten difficult prelims questions.',
  'Identify missing evidence.',
];

export const ResearchView: React.FC<ResearchViewProps> = ({
  events,
  initialEventId,
  vaultUnlocked,
  onOpenVaultSettings,
  onDataChanged,
}) => {
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>(
    initialEventId ? [initialEventId] : events.slice(0, 1).map((e) => e.id)
  );
  const [chat, setChat] = useState<ResearchChatRecord | null>(null);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual Article / URL Import state
  const [showManualImport, setShowManualImport] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualText, setManualText] = useState('');
  const [manualIsAp, setManualIsAp] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (initialEventId && !selectedEventIds.includes(initialEventId)) {
      setSelectedEventIds([initialEventId]);
    }
  }, [initialEventId]);

  useEffect(() => {
    db.researchChats
      .orderBy('updatedAt')
      .reverse()
      .first()
      .then((latest) => {
        if (latest) setChat(latest);
      });
  }, []);

  const toggleEventContext = (id: string) => {
    setSelectedEventIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 5)
    );
  };

  const handleSend = async (customPrompt?: string) => {
    const q = (customPrompt ?? prompt).trim();
    if (!q) return;
    if (!vaultUnlocked) {
      setErrorMsg('AI Vault is locked. Unlock your NVIDIA key to run grounded Research Chat.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const updated = await runResearchChatTurn({
        chatId: chat?.id,
        eventIds: selectedEventIds.length > 0 ? selectedEventIds : events.slice(0, 2).map((e) => e.id),
        userPrompt: q,
      });
      setChat(updated);
      if (!customPrompt) setPrompt('');
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Research request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim() && !manualText.trim()) return;
    const res = await importManualArticle({
      title: manualTitle,
      url: manualUrl || undefined,
      pastedText: manualText,
      isAndhraPradesh: manualIsAp,
    });
    setSelectedEventIds((prev) => Array.from(new Set([res.eventId, ...prev])).slice(0, 5));
    setManualTitle('');
    setManualUrl('');
    setManualText('');
    setImportFeedback('Article imported, sanitized & clustered locally! Ready for AI analysis.');
    setShowManualImport(false);
    onDataChanged();
  };

  return (
    <div className="space-y-4">
      {/* Header + Manual Import Toggle */}
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
            NotebookLM-Style Source Grounding
          </p>
          <h1 className="text-lg font-bold">AI Research Workspace</h1>
        </div>
        <button
          onClick={() => setShowManualImport((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
        >
          <FilePlus2 className="h-3.5 w-3.5 text-[var(--accent)]" />
          Import URL / Text
        </button>
      </section>

      {importFeedback && (
        <div className="rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent)]">
          {importFeedback}
        </div>
      )}

      {showManualImport && (
        <form
          onSubmit={handleManualImport}
          className="space-y-2.5 rounded-2xl border border-[var(--accent)] bg-[var(--bg-card)] p-4"
        >
          <h2 className="text-sm font-bold">Manual Article / Official Text Capture</h2>
          <input
            type="text"
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder="Article or PIB / Gazette Title"
            required
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
          />
          <input
            type="url"
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
            placeholder="Optional canonical https:// source URL"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
          />
          <textarea
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="Paste article body, Budget speech excerpt, or editorial text (English or Telugu)..."
            rows={4}
            required
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={manualIsAp}
              onChange={(e) => setManualIsAp(e.target.checked)}
            />
            Tag as Andhra Pradesh / APPSC Group 1 relevant
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
            >
              Ingest & Cluster Locally
            </button>
            <button
              type="button"
              onClick={() => setShowManualImport(false)}
              className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Select Events as Context (up to 5) */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 space-y-2">
        <p className="text-xs font-semibold text-[var(--text-muted)]">
          Grounded Context ({selectedEventIds.length}/5 events selected)
        </p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {events.slice(0, 12).map((ev) => {
            const active = selectedEventIds.includes(ev.id);
            return (
              <button
                key={ev.id}
                onClick={() => toggleEventContext(ev.id)}
                className={`shrink-0 max-w-[220px] truncate rounded-xl px-3 py-1.5 text-xs font-medium ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {ev.title}
              </button>
            );
          })}
        </div>
      </section>

      {!vaultUnlocked && (
        <div className="flex items-center justify-between rounded-2xl border border-[var(--warning)] bg-[var(--ap-soft)] p-3 text-xs text-[var(--ap-accent)]">
          <span className="flex items-center gap-1.5">
            <Lock className="h-4 w-4" /> Unlock AI Vault to query your NVIDIA model.
          </span>
          <button
            onClick={onOpenVaultSettings}
            className="rounded-lg bg-[var(--ap-accent)] px-2.5 py-1 font-semibold text-white"
          >
            Unlock
          </button>
        </div>
      )}

      {/* Quick Command Prompts */}
      <section className="flex gap-1.5 overflow-x-auto pb-1">
        {QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            onClick={() => handleSend(cmd)}
            disabled={busy}
            className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)]"
          >
            <Sparkles className="mr-1 inline h-3 w-3 text-[var(--accent)]" />
            {cmd}
          </button>
        ))}
      </section>

      {/* Chat Thread */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 min-h-[240px]">
        {chat && chat.messages.length > 0 ? (
          chat.messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-2xl p-3 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'ml-6 bg-[var(--accent)] text-white'
                  : 'mr-4 bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              }`}
            >
              <p className="whitespace-pre-wrap">{m.content}</p>
              {m.citedSourceIds.length > 0 && (
                <p className="mt-1.5 text-[10px] opacity-80">
                  Cited Sources: {m.citedSourceIds.join(', ')}
                </p>
              )}
            </div>
          ))
        ) : (
          <p className="py-10 text-center text-xs text-[var(--text-muted)]">
            Select up to 5 news events above and tap a quick command or ask a question grounded in your retrieved sources.
          </p>
        )}
        {errorMsg && <p className="text-xs text-[var(--danger)]">{errorMsg}</p>}
      </section>

      {/* Input Bar */}
      <div className="flex gap-2">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void handleSend()}
          placeholder="Ask about constitutional provisions, AP implications, 250w Mains answer..."
          className="flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 text-xs"
        />
        <button
          onClick={() => void handleSend()}
          disabled={busy || !prompt.trim()}
          className="inline-flex min-w-[48px] items-center justify-center rounded-2xl bg-[var(--accent)] px-4 text-white disabled:opacity-50"
          aria-label="Send research prompt"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
