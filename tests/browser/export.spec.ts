import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { TA } from '../../src/i18n/ta';
import { button, catalog, customer, makeOrder } from './fixtures';

test('a multi-page order preserves the original letterhead through print and sharing', async ({ page, browserName }, testInfo) => {
  test.skip(!['desktop-chromium', 'iphone'].includes(testInfo.project.name), 'Check the large export on desktop and mobile.');
  const owner = 'a'.repeat(64);
  const order = makeOrder({ customer: { ...customer, service: { type: 'contract', guestCount: 175 } },
    selectedFoodIds: catalog.items.slice(0, 3).map(({ id }) => id),
  });
  const baseDishes = order.selectedFoodSnapshots;
  order.selectedFoodSnapshots = Array.from({ length: 43 }, (_, index) => ({
    ...baseDishes[index % baseDishes.length],
    foodId: `dish-${index}`,
    foodNameTa: `சோதனை உணவு ${index + 1}`,
  }));
  order.selectedFoodIds = order.selectedFoodSnapshots.map(({ foodId }) => foodId);
  await page.addInitScript(({ id, ownerToken }) => {
    window.sessionStorage.setItem('kotti_active_summary_v1', id);
    window.sessionStorage.setItem(`cloud-owner:${id}`, ownerToken);
    window.print = () => { document.documentElement.dataset.printReady = 'true'; };
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: async ({ files }: { files: File[] }) => {
      if (document.documentElement.dataset.cancelShare === 'true') {
        document.documentElement.dataset.shareCancelled = 'true';
        throw new DOMException('Share cancelled by the user', 'AbortError');
      }
      const [file] = files;
      const signature = new Uint8Array(await file.slice(0, 24).arrayBuffer());
      document.documentElement.dataset.sharedFile = file.type;
      document.documentElement.dataset.sharedHeight = String(new DataView(signature.buffer).getUint32(20));
    }, configurable: true });
  }, { id: order.id, ownerToken: owner });
  await page.route('**/api/**', (route) => {
    expect(new URL(route.request().url()).searchParams.get('action')).toBe('order-detail');
    expect(route.request().postDataJSON()).toEqual({ id: order.id, owner });
    return route.fulfill({ json: { ok: true, data: order } });
  });
  let releaseArtwork!: () => void;
  const waitForArtwork = new Promise<void>((resolve) => { releaseArtwork = resolve; });
  await page.route('**/images/kotti-order-letterhead.png', async (route) => {
    await waitForArtwork;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-sheet-dish]')).toHaveCount(43);
  const pageCount = await page.locator('[data-sheet-page]').count();
  expect(pageCount).toBeGreaterThan(1);
  const printButton = button(page, TA.summary.printPreviewButton);
  await printButton.click();
  await expect(printButton).toBeDisabled();
  expect(await page.locator('html').getAttribute('data-print-ready')).toBeNull();
  releaseArtwork();
  await expect(page.locator('html')).toHaveAttribute('data-print-ready', 'true', { timeout: 35_000 });
  if (browserName === 'chromium') {
    const print = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    expect(print.match(/\/Type\s*\/Page\b/g)).toHaveLength(pageCount);
    expect(/\/Subtype\s*\/Image\s*\/Width\s+1086\s*\/Height\s+1448/.test(print)).toBe(true);
  }
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    button(page, TA.summary.downloadHtmlButton).click(),
  ]);
  const html = await readFile(await file.path(), 'utf8');
  const artwork = (await readFile('public/images/kotti-order-letterhead.png')).toString('base64');
  const letterheads = [...html.matchAll(/data-sheet-letterhead="" href="data:image\/png;base64,([^"]+)"/g)];
  expect(letterheads).toHaveLength(pageCount);
  expect(letterheads.every(([, embedded]) => embedded === artwork)).toBeTruthy();
  await page.evaluate(() => { document.documentElement.dataset.cancelShare = 'true'; });
  await button(page, TA.summary.shareListButton).click();
  await expect(page.locator('html')).toHaveAttribute('data-share-cancelled', 'true');
  await expect(button(page, TA.summary.shareListButton)).toBeEnabled();
  await expect(page.getByText(TA.summary.shareFailedToast)).toHaveCount(0);
  await page.evaluate(() => { delete document.documentElement.dataset.cancelShare; });
  await button(page, TA.summary.shareListButton).click();
  await expect(page.locator('html')).toHaveAttribute('data-shared-file', 'image/png');
  await expect(page.locator('html')).toHaveAttribute('data-shared-height', String(1448 * pageCount));
});
