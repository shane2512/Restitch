import { test, expect } from '@playwright/test';

test('skip the handwritten intro and jump to the invitation', async ({page}) => {
  await page.goto('/');
  await page.locator('.choices a[href="#invite"]').click();
  await expect(page.locator('.ink-intro')).toHaveCount(0);
  await expect(page.locator('#invite')).toBeFocused();
  await expect(page.locator('#invite')).toBeInViewport();
  await expect(page.locator('.desk-nav')).toHaveClass(/compact/);
  await page.locator('#faq summary').first().click();
  await expect(page.locator('#faq details').first()).toHaveAttribute('open', '');
  await page.locator('.brand').click();
  await expect(page.locator('h1')).toBeInViewport();
});

test('mobile reduced motion keeps the controls and artwork guide accessible', async ({page}) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page.locator('.ink-intro')).toHaveCount(0);
  await expect(page.locator('.step')).toHaveCount(6);
  await page.locator('.choices a[href="#play"]').click();
  await expect(page.locator('#create')).toBeInViewport();
  await page.locator('#play a[href="#help"]').click();
  await expect(page.locator('#help')).toBeInViewport();
  await page.locator('.desk-nav a[href="/practice"]').click();
  await expect(page.getByRole('heading',{name:'Practice'})).toBeVisible();
});
