import type { CivicAtlasDatabase } from './database';
import { db } from './database';
import { BackupEnvelopeSchema } from '../schemas/validation';
import { decryptStringWithPassphrase, encryptStringWithPassphrase } from '../security/cryptoVault';

const BACKUP_EXPORTABLE_TABLES = [
  'sources',
  'feedHealth',
  'rawArticles',
  'extractedArticles',
  'newsEvents',
  'articleClusters',
  'aiAnalyses',
  'sourceEvidence',
  'claims',
  'syllabusTopics',
  'governmentSchemes',
  'constitutionalProvisions',
  'reports',
  'personalities',
  'placesInNews',
  'pyqs',
  'practiceQuestions',
  'flashcards',
  'highlights',
  'notes',
  'bookmarks',
  'reviewSchedules',
  'readingProgress',
  'exportHistory',
  'aiProcessingJobs',
  'usageQuotas',
  'preferences',
  'researchChats',
] as const;

export type ExportableTableName = (typeof BACKUP_EXPORTABLE_TABLES)[number];

export async function exportDatabaseBackup(options: {
  database?: CivicAtlasDatabase;
  selectedTables?: ExportableTableName[];
  passphrase?: string;
}): Promise<string> {
  const database = options.database ?? db;
  const tablesToExport = options.selectedTables ?? [...BACKUP_EXPORTABLE_TABLES];
  const snapshot: Record<string, unknown[]> = {};

  await database.transaction('r', database.tables, async () => {
    for (const tableName of tablesToExport) {
      // Never include encryptedCredentials or plaintext secrets in unencrypted backups
      if (tableName === ('encryptedCredentials' as unknown)) continue;
      const table = database.table(tableName);
      snapshot[tableName] = await table.toArray();
    }
  });

  if (options.passphrase && options.passphrase.trim().length > 0) {
    const encrypted = await encryptStringWithPassphrase(
      JSON.stringify(snapshot),
      options.passphrase
    );
    return JSON.stringify(
      {
        app: 'CivicAtlasPro',
        schemaVersion: 2,
        exportedAt: new Date().toISOString(),
        encrypted: true,
        includesEncryptedCredential: false,
        payload: encrypted.cipherTextBase64,
        saltBase64: encrypted.saltBase64,
        ivBase64: encrypted.ivBase64,
      },
      null,
      2
    );
  }

  return JSON.stringify(
    {
      app: 'CivicAtlasPro',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      encrypted: false,
      includesEncryptedCredential: false,
      tables: snapshot,
    },
    null,
    2
  );
}

export async function importDatabaseBackup(options: {
  rawJson: string;
  mode: 'merge' | 'replace';
  passphrase?: string;
  database?: CivicAtlasDatabase;
}): Promise<{ restoredTables: number; restoredRecords: number }> {
  const database = options.database ?? db;
  const parsed = BackupEnvelopeSchema.parse(JSON.parse(options.rawJson));

  let tablesData: Record<string, unknown[]>;
  if (parsed.encrypted) {
    if (!options.passphrase) {
      throw new Error('Passphrase required to decrypt backup.');
    }
    if (!parsed.payload || !parsed.saltBase64 || !parsed.ivBase64) {
      throw new Error('Encrypted backup is missing cipher payload, salt, or IV.');
    }
    const decryptedJson = await decryptStringWithPassphrase(
      {
        cipherTextBase64: parsed.payload,
        saltBase64: parsed.saltBase64,
        ivBase64: parsed.ivBase64,
      },
      options.passphrase
    );
    tablesData = JSON.parse(decryptedJson) as Record<string, unknown[]>;
  } else {
    tablesData = parsed.tables ?? {};
  }

  let restoredTables = 0;
  let restoredRecords = 0;

  const validNames = new Set<string>(BACKUP_EXPORTABLE_TABLES);
  const targetTables = Object.keys(tablesData).filter((k) => validNames.has(k));

  await database.transaction(
    'rw',
    targetTables.map((t) => database.table(t)),
    async () => {
      for (const tableName of targetTables) {
        const rows = tablesData[tableName];
        if (!Array.isArray(rows)) continue;
        const table = database.table(tableName);
        if (options.mode === 'replace') {
          await table.clear();
        }
        if (rows.length > 0) {
          await table.bulkPut(rows);
          restoredRecords += rows.length;
        }
        restoredTables += 1;
      }
    }
  );

  return { restoredTables, restoredRecords };
}
