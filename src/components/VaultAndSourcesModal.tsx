import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { db, requestPersistentStorage } from '../db/database';
import { exportDatabaseBackup, importDatabaseBackup } from '../db/backup';
import { vaultSession } from '../security/cryptoVault';
import { triggerBlobDownload } from '../services/exportEngine';
import { generateOpml, parseOpml } from '../services/feedParser';
import { refreshLiveSources } from '../services/newsIngestion';
import { discoverNvidiaModels, testNvidiaConnection } from '../services/nvidiaClient';
import type {
  FeedHealthRecord,
  PreferencesRecord,
  SourceRecord,
  ThemeMode,
  UsageQuotaRecord,
} from '../types/domain';

interface VaultAndSourcesModalProps {
  initialSection: 'vault' | 'sources' | 'settings';
  prefs: PreferencesRecord;
  sources: SourceRecord[];
  feedHealth: FeedHealthRecord[];
  quota: UsageQuotaRecord | null;
  vaultUnlocked: boolean;
  onClose: () => void;
  onDataChanged: () => void;
}

export const VaultAndSourcesModal: React.FC<VaultAndSourcesModalProps> = ({
  initialSection,
  prefs,
  sources,
  feedHealth,
  quota,
  vaultUnlocked,
  onClose,
  onDataChanged,
}) => {
  const [section, setSection] = useState<'vault' | 'sources' | 'settings'>(initialSection);

  // Vault state
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [passphraseInput, setPassphraseInput] = useState('');
  const [newPassphraseInput, setNewPassphraseInput] = useState('');
  const [storedMeta, setStoredMeta] = useState<{ maskedPreview: string; updatedAt: string } | null>(null);
  const [vaultMsg, setVaultMsg] = useState<string | null>(null);
  const [manualModelInput, setManualModelInput] = useState('');

  // Sources state
  const [customFeedName, setCustomFeedName] = useState('');
  const [customFeedUrl, setCustomFeedUrl] = useState('');
  const [sourceMsg, setSourceMsg] = useState<string | null>(null);

  // Settings & Storage state
  const [storageStatus, setStorageStatus] = useState<{
    supported: boolean;
    persisted: boolean;
    estimateBytes?: number;
    quotaBytes?: number;
  } | null>(null);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  useEffect(() => {
    vaultSession.getStoredMetadata().then(setStoredMeta);
    requestPersistentStorage().then(setStorageStatus);
  }, [vaultUnlocked]);

  const handleSaveKey = async () => {
    try {
      const rec = await vaultSession.saveEncryptedKey(
        apiKeyInput,
        passphraseInput,
        prefs.autoLockMinutes
      );
      setStoredMeta({ maskedPreview: rec.maskedPreview, updatedAt: rec.updatedAt });
      setApiKeyInput('');
      setPassphraseInput('');
      setVaultMsg('Encrypted with PBKDF2-SHA-256 + AES-GCM and unlocked in memory.');
      onDataChanged();
    } catch (err) {
      setVaultMsg(err instanceof Error ? err.message : 'Failed to save encrypted key.');
    }
  };

  const handleUnlockVault = async () => {
    try {
      await vaultSession.unlock(passphraseInput, prefs.autoLockMinutes);
      setPassphraseInput('');
      setVaultMsg('Vault unlocked in memory. Auto-processing enabled while open.');
      onDataChanged();
    } catch (err) {
      setVaultMsg(err instanceof Error ? err.message : 'Unlock failed.');
    }
  };

  const handleChangePassphrase = async () => {
    try {
      await vaultSession.changePassphrase(passphraseInput, newPassphraseInput, prefs.autoLockMinutes);
      setPassphraseInput('');
      setNewPassphraseInput('');
      setVaultMsg('Vault passphrase rotated with fresh salt and IV.');
    } catch (err) {
      setVaultMsg(err instanceof Error ? err.message : 'Failed to rotate passphrase.');
    }
  };

  const handleTestConnection = async () => {
    setVaultMsg('Testing NVIDIA NIM endpoint...');
    const res = await testNvidiaConnection({
      apiKey: apiKeyInput.trim() || undefined,
      model: prefs.aiModels.defaultModel,
    });
    setVaultMsg(`${res.ok ? 'Success' : 'Failed'} (${res.latencyMs}ms): ${res.message}`);
  };

  const handleDiscoverModels = async () => {
    try {
      setVaultMsg('Querying GET /v1/models...');
      const models = await discoverNvidiaModels(apiKeyInput.trim() || undefined);
      setVaultMsg(`Discovered ${models.length} models from NVIDIA catalog.`);
      onDataChanged();
    } catch (err) {
      setVaultMsg(
        err instanceof Error
          ? `${err.message} (You can always enter model IDs manually below.)`
          : 'Model discovery failed.'
      );
    }
  };

  const updatePref = async (patch: Partial<PreferencesRecord>) => {
    await db.preferences.update('user_preferences', patch);
    onDataChanged();
  };

  const handleAddManualModel = async () => {
    const id = manualModelInput.trim();
    if (!id) return;
    const nextManual = Array.from(new Set([...prefs.aiModels.manualModels, id]));
    await updatePref({
      aiModels: {
        ...prefs.aiModels,
        manualModels: nextManual,
        defaultModel: id,
      },
    });
    setManualModelInput('');
    setVaultMsg(`Added manual model "${id}".`);
  };

  const allAvailableModels = Array.from(
    new Set([
      prefs.aiModels.defaultModel,
      prefs.aiModels.fastModel,
      prefs.aiModels.reasoningModel,
      prefs.aiModels.multilingualModel,
      ...prefs.aiModels.manualModels,
      ...prefs.aiModels.discoveredModels,
    ])
  ).filter(Boolean);

  const handleAddCustomSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customFeedUrl.trim()) return;
    const id = `custom_${Date.now()}`;
    await db.sources.put({
      id,
      publisherName: customFeedName.trim() || customFeedUrl.trim(),
      homepage: new URL(customFeedUrl).origin,
      feedUrl: customFeedUrl.trim(),
      format: 'rss2',
      language: 'en',
      geography: 'India',
      topicCategories: ['Custom'],
      authority: 'user_custom',
      pollingIntervalMinutes: 360,
      accessStatus: 'verified_open',
      enabled: true,
      corsRelayRequired: true,
    });
    setCustomFeedName('');
    setCustomFeedUrl('');
    setSourceMsg('Custom RSS/Atom source added.');
    onDataChanged();
  };

  const handleImportOpmlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseOpml(text);
    const records: SourceRecord[] = parsed.map((p, idx) => ({
      id: `opml_${Date.now()}_${idx}`,
      publisherName: p.title,
      homepage: p.htmlUrl ?? new URL(p.feedUrl).origin,
      feedUrl: p.feedUrl,
      format: 'rss2',
      language: 'en',
      geography: 'India',
      topicCategories: [p.category ?? 'OPML Import'],
      authority: 'user_custom',
      pollingIntervalMinutes: 360,
      accessStatus: 'verified_open',
      enabled: true,
      corsRelayRequired: true,
    }));
    await db.sources.bulkPut(records);
    setSourceMsg(`Imported ${records.length} feeds from OPML.`);
    onDataChanged();
  };

  const handleExportOpml = () => {
    const xml = generateOpml(sources);
    triggerBlobDownload(xml, 'civic-atlas-sources.opml', 'text/x-opml+xml');
  };

  const handleExportBackup = async (encrypted: boolean) => {
    try {
      const json = await exportDatabaseBackup({
        passphrase: encrypted ? backupPassphrase : undefined,
      });
      triggerBlobDownload(
        json,
        `civic-atlas-backup-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json'
      );
      setSettingsMsg(encrypted ? 'Encrypted JSON backup exported.' : 'Unencrypted backup exported (credentials excluded).');
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : 'Backup failed.');
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawJson = await file.text();
      const res = await importDatabaseBackup({
        rawJson,
        mode: 'merge',
        passphrase: backupPassphrase || undefined,
      });
      setSettingsMsg(`Restored ${res.restoredRecords} records across ${res.restoredTables} tables.`);
      onDataChanged();
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : 'Restore failed.');
    }
  };

  const healthMap = new Map(feedHealth.map((h) => [h.sourceId, h]));

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="safe-top flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3">
        <div className="flex gap-1.5">
          {(
            [
              ['vault', 'AI Vault'],
              ['sources', 'Sources'],
              ['settings', 'Settings & Backup'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setSection(id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                section === id ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-elevated)]"
          aria-label="Close modal"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <main className="flex-1 overflow-y-auto p-4 pb-20">
        <div className="mx-auto max-w-3xl space-y-4">
          {section === 'vault' && (
            <>
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold">
                    <KeyRound className="h-4 w-4 text-[var(--accent)]" /> NVIDIA NIM API Vault
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      vaultUnlocked
                        ? 'bg-[var(--success)]/15 text-[var(--success)]'
                        : 'bg-[var(--warning)]/15 text-[var(--warning)]'
                    }`}
                  >
                    {vaultUnlocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    {vaultUnlocked ? 'Unlocked' : 'Locked'}
                  </span>
                </div>

                {storedMeta && (
                  <p className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs">
                    Stored Key: <strong>{storedMeta.maskedPreview}</strong> (Updated {storedMeta.updatedAt.slice(0, 10)})
                  </p>
                )}

                <div className="space-y-2">
                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder="nvapi-... (NVIDIA Build API Key)"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2.5 pr-10 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2.5 top-2.5 text-[var(--text-muted)]"
                      aria-label="Toggle API key visibility"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <input
                    type="password"
                    value={passphraseInput}
                    onChange={(e) => setPassphraseInput(e.target.value)}
                    placeholder="Vault passphrase (min 4 chars — derives AES-GCM key via PBKDF2-SHA-256)"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2.5 text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => void handleSaveKey()}
                    disabled={!apiKeyInput.trim() || passphraseInput.length < 4}
                    className="rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Save Encrypted Key
                  </button>
                  {storedMeta && !vaultUnlocked && (
                    <button
                      onClick={() => void handleUnlockVault()}
                      className="rounded-xl bg-[var(--success)] px-3 py-2 text-xs font-semibold text-white"
                    >
                      Unlock Vault
                    </button>
                  )}
                  {vaultUnlocked && (
                    <button
                      onClick={() => {
                        vaultSession.lock();
                        onDataChanged();
                      }}
                      className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
                    >
                      Lock Now
                    </button>
                  )}
                  <button
                    onClick={() => void handleTestConnection()}
                    className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
                  >
                    Test Connection
                  </button>
                  {storedMeta && (
                    <button
                      onClick={async () => {
                        await vaultSession.removeKey();
                        setStoredMeta(null);
                        setVaultMsg('Encrypted key deleted from device.');
                        onDataChanged();
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[var(--danger)]/15 px-3 py-2 text-xs font-semibold text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove Key
                    </button>
                  )}
                </div>

                {storedMeta && (
                  <div className="flex gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <input
                      type="password"
                      value={newPassphraseInput}
                      onChange={(e) => setNewPassphraseInput(e.target.value)}
                      placeholder="New passphrase (enter current passphrase above)"
                      className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
                    />
                    <button
                      onClick={() => void handleChangePassphrase()}
                      className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
                    >
                      Change Passphrase
                    </button>
                  </div>
                )}

                {vaultMsg && <p className="text-xs text-[var(--accent)]">{vaultMsg}</p>}

                <p className="rounded-xl bg-[var(--bg-elevated)] p-2.5 text-[11px] text-[var(--text-muted)]">
                  Security Disclosure: Your key is encrypted in IndexedDB via Web Crypto (PBKDF2-SHA-256 + AES-GCM) and never written to localStorage, sessionStorage, logs, or exports. Browser IndexedDB is not hardware-backed iOS Keychain. If you configure a Cloudflare Worker relay, that relay receives the key over HTTPS in-flight during requests.
                </p>
              </section>

              {/* Model Routing & Discovery */}
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">Model Routing & Discovery</h3>
                  <button
                    onClick={() => void handleDiscoverModels()}
                    className="rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold"
                  >
                    Discover Models (/v1/models)
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualModelInput}
                    onChange={(e) => setManualModelInput(e.target.value)}
                    placeholder="Manual NVIDIA model ID (e.g. nvidia/nemotron-3.5-lightning-30b-a3b)"
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
                  />
                  <button
                    onClick={() => void handleAddManualModel()}
                    className="rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Add
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 text-xs">
                  {(
                    [
                      ['defaultModel', 'Default Balanced Model'],
                      ['fastModel', 'Fast Screening Model'],
                      ['reasoningModel', 'Deep Reasoning Model'],
                      ['multilingualModel', 'Telugu / Multilingual Model'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">{label}</span>
                      <select
                        value={prefs.aiModels[field]}
                        onChange={(e) =>
                          void updatePref({
                            aiModels: { ...prefs.aiModels, [field]: e.target.value },
                          })
                        }
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2.5 py-2 text-xs"
                      >
                        {allAvailableModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Temperature ({prefs.aiModels.temperature})</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={prefs.aiModels.temperature}
                      onChange={(e) =>
                        void updatePref({
                          aiModels: { ...prefs.aiModels, temperature: Number(e.target.value) },
                        })
                      }
                      className="w-full"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Max Deep Analyses/Day</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={prefs.maxDeepAnalysesPerDay}
                      onChange={(e) =>
                        void updatePref({ maxDeepAnalysesPerDay: Number(e.target.value) || 20 })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-1"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Auto-Lock (min)</span>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={prefs.autoLockMinutes}
                      onChange={(e) =>
                        void updatePref({ autoLockMinutes: Number(e.target.value) || 20 })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-1"
                    />
                  </label>
                </div>
              </section>

              {/* Request History (Sensitive content stripped) */}
              {quota && quota.requestHistory.length > 0 && (
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2">
                  <h3 className="text-sm font-bold">
                    Today&apos;s Token Usage & Request Log ({quota.totalPromptTokens + quota.totalCompletionTokens} tokens)
                  </h3>
                  <div className="max-h-40 overflow-y-auto space-y-1 text-[11px]">
                    {quota.requestHistory.slice(0, 15).map((r, i) => (
                      <div key={i} className="flex justify-between rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5">
                        <span>{r.purpose} · {r.modelId}</span>
                        <span>HTTP {r.status} · {r.promptTokens + r.completionTokens} tok</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {section === 'sources' && (
            <>
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold">
                    <Activity className="h-4 w-4 text-[var(--accent)]" /> Source Health & OPML ({sources.length} sources)
                  </h2>
                  <div className="flex gap-2">
                    <label className="cursor-pointer inline-flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold">
                      <Upload className="h-3.5 w-3.5" /> Import OPML
                      <input type="file" accept=".opml,.xml" onChange={(e) => void handleImportOpmlFile(e)} className="hidden" />
                    </label>
                    <button
                      onClick={handleExportOpml}
                      className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold"
                    >
                      <Download className="h-3.5 w-3.5" /> Export OPML
                    </button>
                  </div>
                </div>

                <form onSubmit={handleAddCustomSource} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={customFeedName}
                    onChange={(e) => setCustomFeedName(e.target.value)}
                    placeholder="Publisher Name"
                    className="flex-1 min-w-[140px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
                  />
                  <input
                    type="url"
                    value={customFeedUrl}
                    onChange={(e) => setCustomFeedUrl(e.target.value)}
                    placeholder="https://example.com/rss.xml"
                    required
                    className="flex-1 min-w-[180px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>
                {sourceMsg && <p className="text-xs text-[var(--accent)]">{sourceMsg}</p>}
              </section>

              <section className="space-y-2">
                {sources.map((src) => {
                  const h = healthMap.get(src.id);
                  return (
                    <div
                      key={src.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="truncate font-bold">{src.publisherName}</p>
                        <p className="truncate text-[11px] text-[var(--text-muted)]">{src.feedUrl}</p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {h
                            ? `HTTP ${h.httpStatus ?? 'ERR'} · ${h.responseTimeMs}ms · Discovered ${h.discoveredCount} · Dupes ${h.duplicateCount}`
                            : 'Not polled live in browser yet (covered via 6h static index or tap refresh)'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={async () => {
                            const res = await refreshLiveSources([src.id]);
                            setSourceMsg(
                              `${src.publisherName}: ${res.newArticles} new, ${res.errors[0]?.message ?? 'OK'}`
                            );
                            onDataChanged();
                          }}
                          className="rounded-lg bg-[var(--bg-elevated)] p-2"
                          aria-label={`Refresh ${src.publisherName}`}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="checkbox"
                          checked={src.enabled}
                          onChange={async (e) => {
                            await db.sources.update(src.id, { enabled: e.target.checked });
                            onDataChanged();
                          }}
                          aria-label={`Toggle ${src.publisherName}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </section>
            </>
          )}

          {section === 'settings' && (
            <>
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
                <h2 className="text-sm font-bold">Appearance & iPhone Accessibility</h2>
                <div className="flex flex-wrap gap-2 text-xs">
                  {(['light', 'dark', 'oled'] as ThemeMode[]).map((t) => (
                    <button
                      key={t}
                      onClick={() => void updatePref({ theme: t })}
                      className={`rounded-xl px-3 py-2 font-semibold capitalize ${
                        prefs.theme === t
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {t === 'oled' ? 'OLED Black' : `${t} Mode`}
                    </button>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <label className="space-y-1">
                    <span>Reader Font Size ({prefs.fontSizePx}px)</span>
                    <input
                      type="range"
                      min={14}
                      max={22}
                      value={prefs.fontSizePx}
                      onChange={(e) => void updatePref({ fontSizePx: Number(e.target.value) })}
                      className="w-full"
                    />
                  </label>
                  <label className="flex items-center gap-2 pt-4">
                    <input
                      type="checkbox"
                      checked={prefs.reducedMotion}
                      onChange={(e) => void updatePref({ reducedMotion: e.target.checked })}
                    />
                    Reduced Motion
                  </label>
                </div>

                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-xs">
                  <label className="block font-semibold">Cloudflare Worker Relay URL (Optional)</label>
                  <input
                    type="url"
                    value={prefs.relayUrl}
                    onChange={(e) => void updatePref({ relayUrl: e.target.value })}
                    placeholder="https://civic-atlas-relay.your-subdomain.workers.dev"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2"
                  />
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={prefs.directNvidiaMode}
                      onChange={(e) => void updatePref({ directNvidiaMode: e.target.checked })}
                    />
                    Prefer direct browser requests to NVIDIA API before falling back to relay
                  </label>
                </div>
              </section>

              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
                <h2 className="flex items-center gap-1.5 text-sm font-bold">
                  <Database className="h-4 w-4 text-[var(--accent)]" /> Persistent Storage & Encrypted Backups
                </h2>
                {storageStatus && (
                  <p className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    {storageStatus.persisted ? (
                      <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-[var(--warning)]" />
                    )}
                    Persistent Storage: {storageStatus.persisted ? 'Granted' : 'Best-Effort (iOS Safari may evict unused origins)'}
                  </p>
                )}

                <input
                  type="password"
                  value={backupPassphrase}
                  onChange={(e) => setBackupPassphrase(e.target.value)}
                  placeholder="Optional backup encryption passphrase"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    onClick={() => void handleExportBackup(true)}
                    disabled={backupPassphrase.length < 4}
                    className="rounded-xl bg-[var(--accent)] px-3 py-2 font-semibold text-white disabled:opacity-50"
                  >
                    Export Encrypted Backup
                  </button>
                  <button
                    onClick={() => void handleExportBackup(false)}
                    className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 font-semibold"
                  >
                    Export Unencrypted JSON (No Keys)
                  </button>
                  <label className="cursor-pointer rounded-xl bg-[var(--bg-elevated)] px-3 py-2 font-semibold">
                    Merge / Restore Backup
                    <input type="file" accept=".json" onChange={(e) => void handleRestoreBackup(e)} className="hidden" />
                  </label>
                </div>
                {settingsMsg && <p className="text-xs text-[var(--accent)]">{settingsMsg}</p>}
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
