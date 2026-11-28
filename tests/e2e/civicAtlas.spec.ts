import { expect, test } from '@playwright/test';

test.describe('Civic Atlas Pro — iPhone 16 Pro Max & Desktop E2E', () => {
  test('loads prebuilt 6h feed index, navigates all 5 tabs, imports article, tests AI Vault & offline mode', async ({
    page,
    context,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');

    // Wait for initial seed & prebuilt feed-index.json sync
    await expect(page.getByText("Today's Command Center")).toBeVisible();
    await expect(page.locator('article').first()).toBeVisible({ timeout: 10_000 });

    // Verify no horizontal overflow on viewport (critical for iPhone 16 Pro Max 430px width)
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth + 1;
    });
    expect(hasOverflow).toBe(false);

    // Navigate to Andhra Pradesh module
    const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
    if (isMobile) {
      await page.getByRole('navigation', { name: 'Primary navigation' }).getByText('AP').click();
    } else {
      await page.getByRole('button', { name: 'Andhra Pradesh' }).click();
    }
    await expect(page.getByText('Andhra Pradesh Intelligence')).toBeVisible();
    await expect(page.getByText('17 AP Specialized Topic Trackers')).toBeVisible();

    // Navigate to Research & perform manual article capture
    if (isMobile) {
      await page.getByRole('navigation', { name: 'Primary navigation' }).getByText('Research').click();
    } else {
      await page.getByRole('button', { name: 'Research' }).click();
    }
    await page.getByRole('button', { name: /Import URL \/ Text/i }).click();
    await page.getByPlaceholder('Article or PIB / Gazette Title').fill('APCRDA Amaravati Capital Bond Review');
    await page
      .getByPlaceholder(/Paste article body/i)
      .fill('Amaravati infrastructure and Polavaram irrigation financing under Andhra Pradesh Budget.');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Ingest & Cluster Locally' }).click();
    await expect(page.getByText(/Article imported, sanitized & clustered locally/i)).toBeVisible();

    // Navigate to Revision & verify Verified PYQs separation
    if (isMobile) {
      await page.getByRole('navigation', { name: 'Primary navigation' }).getByText('Revision').click();
    } else {
      await page.getByRole('button', { name: 'Revision' }).click();
    }
    await page.getByRole('button', { name: /Verified PYQs/i }).click();
    await expect(page.getByText(/Strictly separated from AI-generated practice questions/i)).toBeVisible();

    // Navigate to Library & test offline MiniSearch
    if (isMobile) {
      await page.getByRole('navigation', { name: 'Primary navigation' }).getByText('Library').click();
    } else {
      await page.getByRole('button', { name: 'Library' }).click();
    }
    await page.getByPlaceholder(/Offline full-text search/i).fill('Amaravati');
    await expect(page.getByText(/Local MiniSearch Results/i)).toBeVisible();
    await expect(page.getByText('APCRDA Amaravati Capital Bond Review').first()).toBeVisible();

    // Open AI Vault modal, save encrypted key, verify zero plaintext in Web Storage
    if (isMobile) {
      await page.getByRole('button', { name: 'Open AI Vault' }).click();
    } else {
      await page.getByRole('button', { name: /AI Vault & Models/i }).click();
    }
    await page.getByPlaceholder(/nvapi-/i).fill('nvapi-playwright-demo-key-9999');
    await page.getByPlaceholder(/Vault passphrase/i).fill('TestPass123!');
    await page.getByRole('button', { name: 'Save Encrypted Key' }).click();
    await expect(page.getByText(/Encrypted with PBKDF2-SHA-256/i)).toBeVisible();

    const leakedInStorage = await page.evaluate(() => {
      return (
        JSON.stringify(localStorage).includes('nvapi-playwright-demo-key-9999') ||
        JSON.stringify(sessionStorage).includes('nvapi-playwright-demo-key-9999')
      );
    });
    expect(leakedInStorage).toBe(false);

    await page.getByRole('button', { name: 'Close modal' }).click();

    // Open first event reader & verify Master Reader + Export controls
    if (isMobile) {
      await page.getByRole('navigation', { name: 'Primary navigation' }).getByText('Today').click();
    } else {
      await page.getByRole('button', { name: 'Today' }).click();
    }
    await page.locator('article').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('button', { name: 'A4 PDF' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Word .docx' })).toBeVisible();
    await page.getByRole('button', { name: 'Close reader' }).click();

    // Test offline state resilience
    await context.setOffline(true);
    if (isMobile) {
      await expect(page.getByText('Offline', { exact: true })).toBeVisible();
    } else {
      await expect(page.getByText(/Offline Mode Active/i)).toBeVisible();
    }
    await context.setOffline(false);

    expect(pageErrors).toEqual([]);
  });
});
