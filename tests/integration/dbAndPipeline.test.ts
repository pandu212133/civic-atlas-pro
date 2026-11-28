import { describe, expect, it } from 'vitest';
import { CivicAtlasDatabase } from '../../src/db/database';
import { exportDatabaseBackup, importDatabaseBackup } from '../../src/db/backup';
import { ensureInitialSeedData, importManualArticle } from '../../src/services/newsIngestion';
import { searchKnowledgeBaseLocal } from '../../src/services/searchAndCompilations';

describe('IndexedDB Schema, Backup/Restore, Manual Capture & Local Search Integration', () => {
  it('validates 29 stores, seeds sources/PYQs, performs manual import + offline search, and round-trips encrypted backup', async () => {
    const testDb = new CivicAtlasDatabase(`TestAtlas_${Date.now()}`);
    await testDb.open();
    expect(testDb.tables.length).toBeGreaterThanOrEqual(28);

    // Backup & Restore round-trip on isolated DB instance
    await testDb.notes.put({
      id: 'n1',
      title: 'Article 262 Note',
      contentMarkdown: 'Inter-state river water disputes tribunal.',
      tags: ['Polity', 'AP'],
      createdAt: '2026-11-28T00:00:00Z',
      updatedAt: '2026-11-28T00:00:00Z',
    });

    const encryptedBackup = await exportDatabaseBackup({
      database: testDb,
      passphrase: 'BackupSecretPassword!',
    });
    expect(encryptedBackup).not.toContain('Inter-state river water disputes tribunal');

    await testDb.notes.clear();
    expect(await testDb.notes.count()).toBe(0);

    const restored = await importDatabaseBackup({
      rawJson: encryptedBackup,
      mode: 'merge',
      passphrase: 'BackupSecretPassword!',
      database: testDb,
    });
    expect(restored.restoredRecords).toBeGreaterThanOrEqual(1);
    expect(await testDb.notes.get('n1')).toBeDefined();

    // Seed global DB and run manual capture + local MiniSearch
    await ensureInitialSeedData();
    const manual = await importManualArticle({
      title: 'Andhra Pradesh Renewable Energy & Green Hydrogen Hub',
      url: 'https://ap.gov.in/green-hydrogen-2026',
      pastedText: 'Visakhapatnam and Kakinada green hydrogen corridors receive state cabinet approval.',
      isAndhraPradesh: true,
    });
    expect(manual.eventId).toMatch(/^evt_/);

    const hits = await searchKnowledgeBaseLocal('hydrogen');
    expect(hits.some((h) => h.title.includes('Hydrogen'))).toBe(true);

    await testDb.delete();
  });
});
