import { db } from '../db/database';
import type { EncryptedCredentialRecord } from '../types/domain';

const PBKDF2_ITERATIONS = 310_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Vault passphrase must be at least 4 characters.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 8)}••••••••${trimmed.slice(-4)}`;
}

export async function encryptStringWithPassphrase(
  plaintext: string,
  passphrase: string,
  iterations = PBKDF2_ITERATIONS
): Promise<{
  cipherTextBase64: string;
  ivBase64: string;
  saltBase64: string;
  iterations: number;
}> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, iterations);
  const encoded = new TextEncoder().encode(plaintext);

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(encoded)
  );

  return {
    cipherTextBase64: toBase64(new Uint8Array(cipherBuffer)),
    ivBase64: toBase64(iv),
    saltBase64: toBase64(salt),
    iterations,
  };
}

export async function decryptStringWithPassphrase(
  encrypted: {
    cipherTextBase64: string;
    ivBase64: string;
    saltBase64: string;
    iterations?: number;
  },
  passphrase: string
): Promise<string> {
  const salt = fromBase64(encrypted.saltBase64);
  const iv = fromBase64(encrypted.ivBase64);
  const cipher = fromBase64(encrypted.cipherTextBase64);
  const key = await deriveAesKey(
    passphrase,
    salt,
    encrypted.iterations ?? PBKDF2_ITERATIONS
  );

  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(cipher)
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('Incorrect vault passphrase or corrupted encrypted credential.');
  }
}

/**
 * In-memory vault session controller.
 * Plaintext key is held strictly in closure memory, never in localStorage,
 * sessionStorage, IndexedDB unencrypted stores, or SW caches.
 */
class VaultSessionManager {
  private unlockedApiKey: string | null = null;
  private lockTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  isUnlocked(): boolean {
    return this.unlockedApiKey !== null;
  }

  getUnlockedKey(): string | null {
    return this.unlockedApiKey;
  }

  private scheduleAutoLock(autoLockMinutes: number): void {
    if (this.lockTimer) {
      clearTimeout(this.lockTimer);
      this.lockTimer = null;
    }
    if (autoLockMinutes > 0) {
      this.lockTimer = setTimeout(() => {
        this.lock();
      }, autoLockMinutes * 60_000);
    }
  }

  touchActivity(autoLockMinutes: number): void {
    if (this.unlockedApiKey !== null) {
      this.scheduleAutoLock(autoLockMinutes);
    }
  }

  lock(): void {
    this.unlockedApiKey = null;
    if (this.lockTimer) {
      clearTimeout(this.lockTimer);
      this.lockTimer = null;
    }
    this.notify();
  }

  async hasStoredKey(): Promise<boolean> {
    const record = await db.encryptedCredentials.get('nvidia_api_key');
    return Boolean(record);
  }

  async getStoredMetadata(): Promise<Pick<EncryptedCredentialRecord, 'maskedPreview' | 'updatedAt' | 'iterations'> | null> {
    const record = await db.encryptedCredentials.get('nvidia_api_key');
    if (!record) return null;
    return {
      maskedPreview: record.maskedPreview,
      updatedAt: record.updatedAt,
      iterations: record.iterations,
    };
  }

  async saveEncryptedKey(
    apiKey: string,
    passphrase: string,
    autoLockMinutes = 20
  ): Promise<EncryptedCredentialRecord> {
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      throw new Error('NVIDIA API key cannot be empty.');
    }
    const encrypted = await encryptStringWithPassphrase(trimmedKey, passphrase);
    const record: EncryptedCredentialRecord = {
      id: 'nvidia_api_key',
      cipherTextBase64: encrypted.cipherTextBase64,
      ivBase64: encrypted.ivBase64,
      saltBase64: encrypted.saltBase64,
      iterations: encrypted.iterations,
      algorithm: 'AES-GCM',
      kdf: 'PBKDF2-SHA-256',
      maskedPreview: maskApiKey(trimmedKey),
      updatedAt: new Date().toISOString(),
    };
    await db.encryptedCredentials.put(record);
    this.unlockedApiKey = trimmedKey;
    this.scheduleAutoLock(autoLockMinutes);
    this.notify();
    return record;
  }

  async unlock(passphrase: string, autoLockMinutes = 20): Promise<string> {
    const record = await db.encryptedCredentials.get('nvidia_api_key');
    if (!record) {
      throw new Error('No encrypted NVIDIA API key stored on this device.');
    }
    const plaintext = await decryptStringWithPassphrase(record, passphrase);
    this.unlockedApiKey = plaintext;
    this.scheduleAutoLock(autoLockMinutes);
    this.notify();
    return plaintext;
  }

  async changePassphrase(
    currentPassphrase: string,
    newPassphrase: string,
    autoLockMinutes = 20
  ): Promise<EncryptedCredentialRecord> {
    const existing = await db.encryptedCredentials.get('nvidia_api_key');
    if (!existing) {
      throw new Error('No stored key found to re-encrypt.');
    }
    const plaintext = await decryptStringWithPassphrase(existing, currentPassphrase);
    return this.saveEncryptedKey(plaintext, newPassphrase, autoLockMinutes);
  }

  async removeKey(): Promise<void> {
    await db.encryptedCredentials.delete('nvidia_api_key');
    this.lock();
  }
}

export const vaultSession = new VaultSessionManager();
