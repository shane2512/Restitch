import { test, expect, devices } from '@playwright/test';

test('desktop and isolated mobile-view sessions preserve invite routes', async ({ page, browser }) => {
  const second = await browser.newContext(devices['iPhone 13']);
  try {
    const mobile = await second.newPage();
    await page.goto('/');
    await page.getByRole('button', { name: 'Create a room' }).click();
    await expect(page.getByRole('status')).toContainText('awaiting its devnet deployment');
    await page.getByLabel('Join by invite').fill('bad link');
    await page.getByRole('button', { name: 'Open lobby' }).click();
    await expect(page.getByRole('status')).toContainText('complete Restitch invite');
    const exampleAddress = '6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv';
    await page.getByLabel('Join by invite').fill(exampleAddress);
    await page.getByRole('button', { name: 'Open lobby' }).click();
    await expect(page.getByRole('heading')).toHaveText('Room lobby');
    await mobile.goto(page.url());
    await mobile.reload();
    await expect(mobile.getByRole('heading')).toHaveText('Room lobby');
    await expect(mobile.getByRole('link', { name: 'Open this page in Phantom' }))
      .toHaveAttribute('href', /phantom.com\/ul\/v1\/browse/);
  } finally { await second.close(); }
});
