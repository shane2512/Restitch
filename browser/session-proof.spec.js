import { test, expect } from '@playwright/test';

test('isolated desktop and mobile proof pages require Solflare', async ({ browser }) => {
  const desktop = await browser.newContext();
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const pages = await Promise.all([desktop.newPage(), mobile.newPage()]);
    for (const page of pages) {
      await page.goto('/session-proof.html');
      await expect(page.getByRole('heading', { name: 'Restitch devnet session proof' })).toBeVisible();
      await page.locator('#room').fill('11111111111111111111111111111111');
      await page.getByRole('button', { name: 'Authorize session' }).click();
      await expect(page.locator('#status')).toContainText('Open this page in Solflare');
    }
  } finally { await desktop.close(); await mobile.close(); }
});
