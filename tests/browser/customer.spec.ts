import { test, expect } from '@playwright/test';
import { TA } from '../../src/i18n/ta';
import type { CateringOrder } from '../../src/models/order';
import { button, catalog, customer, expectFitsViewport, fillOrderDetails, makeOrder } from './fixtures';

for (const service of ['contract', 'labour'] as const) {
  test(`${service} order survives interruption and exports the letterhead`, async ({ page }, testInfo) => {
    const blockedStorage = testInfo.project.name === 'compact-android' || testInfo.project.name === 'ipad-landscape';
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.addInitScript((blockStorage) => {
      if (blockStorage) {
        for (const name of ['indexedDB', 'localStorage', 'sessionStorage']) {
          Object.defineProperty(window, name, {
            get() { throw new DOMException('Storage is disabled for this browser test', 'SecurityError'); },
          });
        }
      }
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    }, blockedStorage);

    let catalogRequests = 0;
    let saved: CateringOrder | undefined;
    let firstAttempt: { owner: string; id: string } | undefined;
    let attempts = 0;
    await page.route('**/api/**', async (route) => {
      const action = new URL(route.request().url()).searchParams.get('action');
      if (action === 'catalog') {
        catalogRequests += 1;
        if (catalogRequests === 1) return route.fulfill({ status: 503 });
        return route.fulfill({ json: catalog });
      }
      if (action === 'order') {
        const { owner, order } = route.request().postDataJSON();
        attempts += 1;
        if (!firstAttempt) {
          firstAttempt = { owner, id: order.id };
          saved = { ...makeOrder(order), ...order };
          return route.abort('failed'); // The response was lost after the server saved the order.
        }
        expect({ owner, id: order.id }).toEqual(firstAttempt);
        return route.fulfill({ json: { ok: true, data: saved } });
      }
      if (action === 'order-detail') {
        expect(route.request().postDataJSON()).toEqual(firstAttempt);
        return route.fulfill({ json: { ok: true, data: saved } });
      }
      throw new Error(`Unexpected API request in the customer browser test: ${action}`);
    });

    await page.goto('/');
    await expect(button(page, TA.summary.goHomeButton)).toHaveCount(0);
    await expectFitsViewport(page);
    await button(page, TA.welcome.darkTheme).click();
    await expect(button(page, TA.welcome.darkTheme)).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /^User/ }).click();
    await expect(page.getByRole('heading', { name: TA.orderForm.pageTitleNew })).toBeVisible();
    await expectFitsViewport(page);
    await page.getByRole('navigation', { name: TA.nav.primaryNavAria }).getByRole('button', { name: TA.nav.home }).click();
    await expect(page.locator('#order-customer-name')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('.meal-picker-grid')).toHaveCount(0);
    await fillOrderDetails(page);

    expect(catalogRequests).toBe(0);
    await expectFitsViewport(page);
    await page.locator(`[data-service="${service}"]`).click();
    if (service === 'contract') {
      await expectFitsViewport(page);
      const guestCount = page.locator('#order-guest-count');
      await guestCount.fill('2.5');
      await button(page, TA.orderService.toMeals).click();
      await expect(page.getByText(TA.orderService.guestError)).toBeVisible();
      await guestCount.fill('௧௫௦');
      await button(page, TA.orderService.toMeals).click();
    }
    await expect(page.getByText(TA.cloud.serviceUnavailable, { exact: true })).toBeInViewport();
    await expect(button(page, TA.orderService.editService)).toBeVisible();
    await button(page, TA.home.retryStorage).click();
    await expect(page.locator('.meal-picker-grid .customer-category-english')).toHaveText([
      '(Evening Snacks)', '(Night Dinner)', '(Morning Breakfast)', '(Afternoon Lunch)',
    ]);
    await page.getByRole('button', { name: /காலை உணவு.*Morning Breakfast/ }).click();
    await page.getByRole('button', { name: /முக்கிய உணவு/ }).click();

    const dishes = page.getByRole('checkbox');
    await expect(dishes.first()).toBeVisible();
    await expectFitsViewport(page);
    const save = button(page, TA.orderForm.saveAndViewSummary);
    for (let index = 0; index < 2; index += 1) await dishes.nth(index).click();
    await expect(save).toBeDisabled();
    await dishes.nth(2).click();
    if (!blockedStorage) {
      await page.reload();
      await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(3);
    }

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
      window.dispatchEvent(new Event('offline'));
    });
    await expect(page.getByRole('heading', { name: TA.cloud.networkTitle })).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      window.dispatchEvent(new Event('online'));
    });
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(3);
    await save.click();
    await expect(page.getByText(TA.cloud.serviceUnavailable, { exact: true })).toBeInViewport();
    await save.click();

    await expect(page.locator('[data-sheet-page]')).toHaveCount(1);
    await expect(page.locator('[data-sheet-dish]')).toHaveCount(3);
    await expect(page.locator('[data-sheet-service]')).toHaveAttribute('data-sheet-service', service);
    expect(attempts).toBe(2);
    expect(saved?.customer).toMatchObject(customer);
    if (service === 'contract') expect(saved?.customer.service).toEqual({ type: 'contract', guestCount: 150 });
    await expectFitsViewport(page);

    for (const [label, extension] of [
      [TA.summary.downloadHtmlButton, /\.html$/],
      [TA.summary.shareListButton, /\.png$/],
    ] as const) {
      const [download] = await Promise.all([page.waitForEvent('download'), button(page, label).click()]);
      expect(download.suggestedFilename()).toMatch(extension);
      expect(await download.failure()).toBeNull();
    }
    if (!blockedStorage) {
      await page.reload();
      await expect(page.locator('[data-sheet-dish]')).toHaveCount(3);
    }
    await button(page, TA.summary.goHomeButton).click();
    await expect(page.locator('#order-customer-name')).toHaveValue('');
    await expect(page.locator('.meal-picker-grid')).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });
}
