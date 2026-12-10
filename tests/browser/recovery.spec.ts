import { expect, test } from '@playwright/test';
import { TA } from '../../src/i18n/ta';
import { fillOrderDetails } from './fixtures';

test('an upgrade retires the old offline cache and an empty catalog still opens', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Check the cache migration in a browser that supports service workers.');
  await page.route('**/api/**', (route) => route.fulfill({ json: { categories: [], items: [], isSampleOnly: false } }));
  await page.goto('/');
  const migrated = await page.evaluate(async () => {
    const scope = new URL('./', location.href).href;
    const oldCache = `kotti-catering:${scope}:browser-test`;
    const otherCache = 'browser-test-other-app';
    await caches.open(oldCache);
    await caches.open(otherCache);
    await navigator.serviceWorker.register('./sw.js');
    return { oldCache, otherCache };
  });
  await expect.poll(() => page.evaluate((key) => caches.has(key), migrated.oldCache)).toBe(false);
  await expect.poll(() => page.evaluate(async () => !!await navigator.serviceWorker.getRegistration())).toBe(false);
  expect(await page.evaluate((key) => caches.has(key), migrated.otherCache)).toBe(true);
  await page.getByRole('button', { name: /^User/ }).click();
  await fillOrderDetails(page);
  await page.locator('[data-service="labour"]').click();
  await expect(page.getByRole('button', { name: TA.orderForm.saveAndViewSummary })).toBeDisabled();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});
