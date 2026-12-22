import { expect, test } from '@playwright/test';
import { artworks } from '../src/artworks.js';

test('all Practice prints load, reset the pose, and move on a narrow phone', async ({page}) => {
  await page.setViewportSize({width:320,height:760});
  await page.goto('/practice');
  await expect(page.getByRole('radio')).toHaveCount(13);
  for (const {title,image} of artworks) {
    await page.getByRole('radio',{name:title,exact:true}).click();
    await expect(page.locator('figcaption')).toHaveText(title);
    await expect(page.locator('.fragment')).toHaveCSS('background-image', new RegExp(image));
    const size = await page.locator(`img[src="${image}"]`).evaluate(async img => {
      await img.decode();
      return img.naturalWidth / img.naturalHeight;
    });
    expect(size).toBeCloseTo(1.25);
    await expect(page.locator('[data-pose]')).toHaveText(/6, -4.*330/);
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('[data-pose]')).toHaveText(/5, -4/);
  }
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth',320);
  await page.getByRole('link',{name:'Back to live play'}).click();
  await expect(page.locator('#create')).toBeInViewport();
});
