import { db, getPreferences } from '../db/database';
import { vaultSession } from '../security/cryptoVault';
import type { UsageQuotaRecord } from '../types/domain';

export const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

export class NvidiaApiError extends Error {
  readonly status: number;
  readonly retryable: boolean;
  readonly isQuotaOrRateLimit: boolean;
  readonly isAuthFailure: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'NvidiaApiError';
    this.status = status;
    this.isAuthFailure = status === 401 || status === 403;
    this.isQuotaOrRateLimit = status === 429;
    this.retryable = status === 429 || status >= 500;
  }
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionResult {
  content: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  status: number;
}

export function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getTodayQuotaRecord(): Promise<UsageQuotaRecord> {
  const key = todayDateKey();
  const existing = await db.usageQuotas.get(key);
  if (existing) return existing;
  const fresh: UsageQuotaRecord = {
    dateKey: key,
    deepAnalysesRun: 0,
    screeningBatchesRun: 0,
    totalPromptTokens: 0,
    totalCompletionTokens: 0,
    rateLimitHits: 0,
    quotaExhausted: false,
    requestHistory: [],
  };
  await db.usageQuotas.put(fresh);
  return fresh;
}

async function recordUsageEvent(entry: UsageQuotaRecord['requestHistory'][number]): Promise<void> {
  const quota = await getTodayQuotaRecord();
  quota.totalPromptTokens += entry.promptTokens;
  quota.totalCompletionTokens += entry.completionTokens;
  if (entry.purpose === 'deep_analysis' && entry.status === 200) {
    quota.deepAnalysesRun += 1;
  }
  if (entry.purpose === 'screening' && entry.status === 200) {
    quota.screeningBatchesRun += 1;
  }
  if (entry.status === 429) {
    quota.rateLimitHits += 1;
    quota.lastRateLimitAt = entry.timestamp;
  }
  quota.requestHistory = [entry, ...quota.requestHistory].slice(0, 80);
  await db.usageQuotas.put(quota);
}

function buildTargetUrl(path: string, relayUrl?: string, directMode = true): string {
  const directUrl = `${NVIDIA_BASE_URL}${path}`;
  if (directMode || !relayUrl) return directUrl;
  const relay = new URL(relayUrl);
  relay.pathname = `${relay.pathname.replace(/\/$/, '')}/nvidia/v1${path}`;
  return relay.toString();
}

function diagnoseHttpError(status: number, bodyText: string): NvidiaApiError {
  const snippet = bodyText.slice(0, 200).replace(/\s+/g, ' ');
  if (status === 400) {
    return new NvidiaApiError(`400 Bad Request: Check parameters or prompt length. ${snippet}`, 400);
  }
  if (status === 401) {
    return new NvidiaApiError('401 Unauthorized: Invalid or expired NVIDIA API key. Verify key in AI Vault.', 401);
  }
  if (status === 403) {
    return new NvidiaApiError(`403 Forbidden: API key does not have access to this model. ${snippet}`, 403);
  }
  if (status === 404) {
    return new NvidiaApiError(`404 Not Found: Model identifier or endpoint not supported. ${snippet}`, 404);
  }
  if (status === 410) {
    return new NvidiaApiError(`410 Gone: Model retired by NVIDIA. Click "Discover Models" in AI Vault to select an active model. ${snippet}`, 410);
  }
  if (status === 429) {
    return new NvidiaApiError('429 Rate Limit / Quota Exhausted: NVIDIA free-tier limit reached. Processing paused.', 429);
  }
  return new NvidiaApiError(`HTTP ${status}: Upstream NVIDIA NIM service error. ${snippet}`, status);
}

async function fetchNvidiaWithFallback(
  path: string,
  init: RequestInit,
  apiKey: string
): Promise<Response> {
  const prefs = await getPreferences();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${apiKey}`);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  const requestInit: RequestInit = { ...init, headers };
  const directUrl = buildTargetUrl(path, prefs.relayUrl, true);

  if (prefs.directNvidiaMode || !prefs.relayUrl) {
    try {
      return await fetch(directUrl, requestInit);
    } catch (err) {
      if (!prefs.relayUrl) {
        throw new NvidiaApiError(
          `Network/CORS error reaching NVIDIA API directly (${err instanceof Error ? err.message : 'failed'}). Configure a private Cloudflare Worker relay in Settings if browser CORS blocks direct requests.`,
          0
        );
      }
      const relayUrl = buildTargetUrl(path, prefs.relayUrl, false);
      return await fetch(relayUrl, requestInit);
    }
  } else {
    const relayUrl = buildTargetUrl(path, prefs.relayUrl, false);
    return await fetch(relayUrl, requestInit);
  }
}

export async function discoverNvidiaModels(explicitKey?: string): Promise<string[]> {
  const apiKey = explicitKey ?? vaultSession.getUnlockedKey();
  if (!apiKey) {
    throw new NvidiaApiError('Vault is locked. Unlock vault to discover models.', 401);
  }

  const resp = await fetchNvidiaWithFallback('/models', { method: 'GET' }, apiKey);
  if (!resp.ok) {
    throw diagnoseHttpError(resp.status, await resp.text());
  }

  const data = (await resp.json()) as { data?: Array<{ id?: string }> };
  const ids = (data.data ?? [])
    .map((m) => m.id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0)
    .sort();

  const prefs = await getPreferences();
  await db.preferences.update('user_preferences', {
    aiModels: {
      ...prefs.aiModels,
      discoveredModels: ids,
    },
  });

  return ids;
}

export async function testNvidiaConnection(options: {
  apiKey?: string;
  model?: string;
}): Promise<{ ok: boolean; model: string; latencyMs: number; message: string }> {
  const prefs = await getPreferences();
  const key = options.apiKey ?? vaultSession.getUnlockedKey();
  const model = options.model ?? prefs.aiModels.fastModel ?? prefs.aiModels.defaultModel;
  if (!key) {
    return { ok: false, model, latencyMs: 0, message: 'No unlocked API key provided.' };
  }

  const started = performance.now();
  try {
    const result = await callNvidiaChatCompletion({
      apiKey: key,
      model,
      messages: [{ role: 'user', content: 'Reply with OK in JSON: {"status":"OK"}' }],
      maxTokens: 32,
      temperature: 0,
      purpose: 'test',
      maxRetries: 0,
    });
    return {
      ok: true,
      model: result.model,
      latencyMs: Math.round(performance.now() - started),
      message: `Connected (${result.totalTokens} tokens).`,
    };
  } catch (err) {
    return {
      ok: false,
      model,
      latencyMs: Math.round(performance.now() - started),
      message: err instanceof Error ? err.message : 'Connection failed.',
    };
  }
}

export async function callNvidiaChatCompletion(options: {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  purpose: UsageQuotaRecord['requestHistory'][number]['purpose'];
  apiKey?: string;
  signal?: AbortSignal;
  stream?: boolean;
  onToken?: (chunk: string) => void;
  maxRetries?: number;
  disableThinking?: boolean;
}): Promise<ChatCompletionResult> {
  const apiKey = options.apiKey ?? vaultSession.getUnlockedKey();
  if (!apiKey) {
    throw new NvidiaApiError('Vault is locked. Unlock your NVIDIA API key first.', 401);
  }

  const prefs = await getPreferences();
  vaultSession.touchActivity(prefs.autoLockMinutes);

  const maxRetries = options.maxRetries ?? 2;
  let attempt = 0;
  let includeThinkingToggle =
    Boolean(options.disableThinking) && options.model.toLowerCase().includes('nemotron');

  while (true) {
    const bodyPayload: Record<string, unknown> = {
      model: options.model,
      messages: options.messages,
      temperature: options.temperature ?? prefs.aiModels.temperature,
      top_p: options.topP ?? prefs.aiModels.topP,
      max_tokens: options.maxTokens ?? prefs.maxOutputTokens,
      stream: Boolean(options.stream),
    };
    if (includeThinkingToggle) {
      bodyPayload.chat_template_kwargs = { enable_thinking: false };
    }

    const resp = await fetchNvidiaWithFallback(
      '/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: options.stream ? 'text/event-stream, application/json' : 'application/json',
        },
        body: JSON.stringify(bodyPayload),
        signal: options.signal,
      },
      apiKey
    );

    if (!resp.ok) {
      const errText = await resp.text();
      const apiErr = diagnoseHttpError(resp.status, errText);

      await recordUsageEvent({
        timestamp: new Date().toISOString(),
        purpose: options.purpose,
        modelId: options.model,
        status: resp.status,
        promptTokens: 0,
        completionTokens: 0,
      });

      // If a model rejects chat_template_kwargs with 400, retry once cleanly without it
      if (resp.status === 400 && includeThinkingToggle) {
        includeThinkingToggle = false;
        continue;
      }

      // Never repeatedly retry invalid credentials (401/403) or 400/404
      if (!apiErr.retryable || attempt >= maxRetries) {
        if (resp.status === 429) {
          const quota = await getTodayQuotaRecord();
          quota.quotaExhausted = true;
          await db.usageQuotas.put(quota);
        }
        throw apiErr;
      }

      const backoffMs = Math.min(8000, 1000 * Math.pow(2, attempt));
      attempt += 1;
      await new Promise((r) => setTimeout(r, backoffMs));
      continue;
    }

    const contentType = resp.headers.get('content-type') ?? '';
    if (options.stream && resp.body && contentType.includes('text/event-stream')) {
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let buffer = '';

      const processLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) return;
        const payloadStr = trimmed.slice(5).trim();
        if (!payloadStr || payloadStr === '[DONE]') return;
        try {
          const parsed = JSON.parse(payloadStr) as {
            choices?: Array<{
              delta?: { content?: string };
            }>;
          };
          const delta = parsed.choices?.[0]?.delta?.content ?? '';
          if (delta) {
            fullText += delta;
            options.onToken?.(delta);
          }
        } catch {
          // Skip malformed SSE partial frame
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          processLine(line);
        }
      }
      if (buffer.trim()) {
        processLine(buffer);
      }

      const estPrompt = Math.ceil(
        options.messages.reduce((acc, m) => acc + m.content.length, 0) / 4
      );
      const estCompletion = Math.ceil(fullText.length / 4);
      await recordUsageEvent({
        timestamp: new Date().toISOString(),
        purpose: options.purpose,
        modelId: options.model,
        status: 200,
        promptTokens: estPrompt,
        completionTokens: estCompletion,
      });

      return {
        content: fullText,
        model: options.model,
        promptTokens: estPrompt,
        completionTokens: estCompletion,
        totalTokens: estPrompt + estCompletion,
        status: 200,
      };
    }

    const json = (await resp.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };

    const content = json.choices?.[0]?.message?.content ?? '';
    const promptTokens = json.usage?.prompt_tokens ?? 0;
    const completionTokens = json.usage?.completion_tokens ?? 0;

    await recordUsageEvent({
      timestamp: new Date().toISOString(),
      purpose: options.purpose,
      modelId: json.model ?? options.model,
      status: 200,
      promptTokens,
      completionTokens,
    });

    return {
      content,
      model: json.model ?? options.model,
      promptTokens,
      completionTokens,
      totalTokens: json.usage?.total_tokens ?? promptTokens + completionTokens,
      status: 200,
    };
  }
}
