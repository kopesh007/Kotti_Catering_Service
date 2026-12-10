import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { TA } from '../../src/i18n/ta';
import { MAX_ORDER_FOOD_ITEMS } from '../../src/services/orderValidation';
import { button, catalog, customer, makeOrder } from './fixtures';

test('a full order with photos fits one A4 page through print and sharing', async ({ page, browserName }, testInfo) => {
  test.skip(!['desktop-chromium', 'iphone'].includes(testInfo.project.name), 'Check the large export on desktop and mobile.');
  const owner = 'a'.repeat(64);
  const order = makeOrder({ customer: { ...customer, service: { type: 'contract', guestCount: 175 } },
    selectedFoodIds: catalog.items.map(({ id }) => id),
  });
  const baseDishes = order.selectedFoodSnapshots;
  order.selectedFoodSnapshots = Array.from({ length: MAX_ORDER_FOOD_ITEMS }, (_, index) => ({
    ...baseDishes[index % baseDishes.length],
    foodId: `dish-${index}`,
    foodNameTa: `${baseDishes[index % baseDishes.length].foodNameTa} ${index + 1}`,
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
      const dimensions = new DataView(signature.buffer);
      document.documentElement.dataset.sharedSize = `${dimensions.getUint32(16)} × ${dimensions.getUint32(20)}`;
    }, configurable: true });
  }, { id: order.id, ownerToken: owner });
  await page.route('**/api/**', (route) => {
    expect(new URL(route.request().url()).searchParams.get('action')).toBe('order-detail');
    expect(route.request().postDataJSON()).toEqual({ id: order.id, owner });
    return route.fulfill({ json: { ok: true, data: order } });
  });
  let releaseArtwork!: () => void;
  const waitForArtwork = new Promise<void>((resolve) => { releaseArtwork = resolve; });
  await page.route('**/images/kotti-order-letterhead.png?*', async (route) => {
    await waitForArtwork;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-sheet-dish]')).toHaveCount(MAX_ORDER_FOOD_ITEMS);
  await expect(page.locator('[data-sheet-dish] > image')).toHaveCount(MAX_ORDER_FOOD_ITEMS);
  await expect(page.locator('[data-sheet-page]')).toHaveCount(1);
  const details = page.locator('[data-sheet-details]');
  await expect(details).toContainText(order.customer.customerName);
  await expect(details).toContainText(order.customer.phoneNumber);
  await expect(details).toContainText(order.orderNumber);
  const printButton = button(page, TA.summary.printPreviewButton);
  await printButton.click();
  await expect(printButton).toBeDisabled();
  expect(await page.locator('html').getAttribute('data-print-ready')).toBeNull();
  releaseArtwork();
  await expect(page.locator('html')).toHaveAttribute('data-print-ready', 'true', { timeout: 35_000 });
  if (browserName === 'chromium') {
    const print = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    expect(print.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    const dimensions = print.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);
    expect(Math.abs(Number(dimensions?.[1]) - 595.28)).toBeLessThan(1);
    expect(Math.abs(Number(dimensions?.[2]) - 841.89)).toBeLessThan(1);
    expect(/\/Subtype\s*\/Image\s*\/Width\s+1086\s*\/Height\s+1448/.test(print)).toBe(true);
  }
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    button(page, TA.summary.downloadHtmlButton).click(),
  ]);
  const html = await readFile(await file.path(), 'utf8');
  const artwork = (await readFile('public/images/kotti-order-letterhead.png')).toString('base64');
  const letterheads = [...html.matchAll(/data-sheet-letterhead="" href="data:image\/png;base64,([^"]+)"/g)];
  expect(letterheads).toHaveLength(1);
  expect(letterheads.every(([, embedded]) => embedded === artwork)).toBeTruthy();
  if (browserName === 'chromium') {
    const proof = await page.context().browser()!.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 3 });
    try {
      await proof.setContent(html);
      await proof.emulateMedia({ media: 'print' });
      await proof.addStyleTag({ content: 'body { width: 210mm; min-height: 297mm; padding: 10mm 6mm; }' });
      const photos = proof.locator('[data-sheet-dish] > image');
      await expect(photos).toHaveCount(MAX_ORDER_FOOD_ITEMS);
      const photoBounds = await photos.evaluateAll((images) => images.map((image) => {
        const top = Number(image.getAttribute('y'));
        return { top, bottom: top + Number(image.getAttribute('height')) };
      }));
      expect(Math.min(...photoBounds.map(({ top }) => top))).toBeLessThan(600);
      expect(Math.max(...photoBounds.map(({ bottom }) => bottom))).toBeLessThanOrEqual(1288);
      await photos.evaluateAll(async (images) => {
        const sources = new Set(images.map((image) => image.getAttribute('href')!));
        await Promise.all([...sources].map(async (source) => {
          const image = new Image();
          image.src = source;
          await image.decode();
        }));
      });
      await proof.screenshot({ path: testInfo.outputPath('single-a4-order-sheet.png') });
    } finally {
      await proof.close();
    }
  }
  await page.evaluate(() => { document.documentElement.dataset.cancelShare = 'true'; });
  await button(page, TA.summary.shareListButton).click();
  await expect(page.locator('html')).toHaveAttribute('data-share-cancelled', 'true');
  await expect(button(page, TA.summary.shareListButton)).toBeEnabled();
  await expect(page.getByText(TA.summary.shareFailedToast)).toHaveCount(0);
  await page.evaluate(() => { delete document.documentElement.dataset.cancelShare; });
  await button(page, TA.summary.shareListButton).click();
  await expect(page.locator('html')).toHaveAttribute('data-shared-file', 'image/png');
  await expect(page.locator('html')).toHaveAttribute('data-shared-size', '2100 × 2970');
});
