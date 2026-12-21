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

test('mobile Practice remains usable offline and restores its initial pose', async ({ browser }) => {
  const context = await browser.newContext(devices['iPhone 13']);
  const page = await context.newPage();
  try {
    await page.goto('/practice');
    await expect(page.getByRole('heading', { name: 'Practice' })).toBeVisible();
    await expect(page.locator('[data-pose]')).toHaveText(/6, -4.*330/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await context.setOffline(true);
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
    for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Rotate right' }).tap();
    await expect(page.locator('[data-pose]')).toHaveText(/0, 0.*0°.*Aligned/);
    await page.getByRole('button', { name: 'Reset' }).tap();
    await expect(page.locator('[data-pose]')).toHaveText(/6, -4.*330/);
  } finally { await context.close(); }
});

test('live play and results remain separate and fail closed without deployment', async ({ page }) => {
  const room = '/room/6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv';
  await page.goto(room + '/play');
  await expect(page.getByRole('heading', { name: 'Restore the seam' })).toBeVisible();
  await expect(page.getByText(/awaiting its devnet deployment/)).toBeVisible();
  await page.goto(room + '/result');
  await expect(page.getByRole('heading', { name: 'Restoration results' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chain state unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Claim my edition' })).toHaveCount(0);
});
