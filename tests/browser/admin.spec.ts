import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { TA } from '../../src/i18n/ta';
import type { FoodCategory } from '../../src/models/category';
import type { FoodItem } from '../../src/models/foodItem';
import { button, catalog, customer, expectFitsViewport, makeOrder } from './fixtures';

test('admin recovers service failures, uploads catalog photos and signs out', async ({ page, browserName }) => {
  await page.addInitScript(() => {
    window.print = () => { document.documentElement.dataset.printReady = 'true'; };
  });
  if (browserName === 'webkit') {
    // Playwright's WebKit interception omits the file bytes in native multipart requests.
    // Let the browser serialize the same FormData into bytes before interception.
    await page.addInitScript(() => {
      const send = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        if (!(init?.body instanceof FormData)) return send(input, init);
        const request = new Request(input, init);
        return send(input, { ...init, headers: request.headers, body: await request.arrayBuffer() });
      };
    });
  }
  const getTab = (name: string) => page.getByRole('tab', { name: new RegExp(name) });
  const displayedPhoto = './images/food/idli.jpg';
  const photo = { name: 'test-dish.jpg', mimeType: 'image/jpeg', buffer: await readFile('public/images/food/idli.jpg') };
  const largePhoto = { ...photo, buffer: Buffer.concat([photo.buffer, Buffer.alloc(3_100_000)]) };
  const categories: FoodCategory[] = [...catalog.categories];
  const items: FoodItem[] = [...catalog.items];
  const order = makeOrder({
    customer: { ...customer, service: { type: 'labour' } },
    selectedFoodIds: items.slice(0, 3).map(({ id }) => id),
  });
  let version = 1;
  let signedIn = false;
  let orderDeleted = false;
  let orderServiceReady = false;
  let catalogServiceReady = false;
  let logoutServiceReady = false;
  const uploaded: string[] = [];
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const action = new URL(request.url()).searchParams.get('action');
    if (action === 'login') {
      const { password } = request.postDataJSON();
      signedIn = password === 'fixture-password';
      return route.fulfill({ status: signedIn ? 200 : 401 });
    }
    if (action === 'catalog') return route.fulfill({ json: { categories, items, isSampleOnly: false } });
    if (!signedIn) return route.fulfill({ status: 401 });
    if (action === 'admin-orders') {
      if (!orderServiceReady) return route.fulfill({ status: 503 });
      if (request.method() === 'DELETE') {
        expect(new URL(request.url()).searchParams.get('id')).toBe(order.id);
        orderDeleted = true;
        return route.fulfill({ status: 200 });
      }
      return route.fulfill({ json: { orders: orderDeleted ? [] : [order], next: null } });
    }
    if (action === 'logout') {
      if (logoutServiceReady) signedIn = false;
      return route.fulfill({ status: signedIn ? 503 : 200 });
    }
    if (action === 'admin-catalog' && request.method() === 'GET') {
      return catalogServiceReady ? route.fulfill({ json: { categories, items, version, isSampleOnly: false } })
        : route.fulfill({ status: 503 });
    }
    if (action !== 'admin-catalog') throw new Error(`Unexpected admin API action: ${action}`);
    const form = await new Response(new Uint8Array(request.postDataBuffer()!), {
      headers: { 'content-type': request.headers()['content-type'] },
    }).formData();
    const { operation, input, expectedVersion } = JSON.parse(String(form.get('command')));
    const image = form.get('photo');
    expect(image).toBeInstanceOf(File);
    if (operation === 'createFoodItem') {
      expect((image as File).type).toBe('image/jpeg');
      expect((image as File).size).toBeLessThan(3_000_000);
      const data = new Uint8Array(await (image as File).arrayBuffer());
      expect([...data.subarray(0, 2)]).toEqual([0xff, 0xd8]);
    } else {
      expect((image as File).size).toBe(photo.buffer.length);
    }
    uploaded.push(operation);
    if (operation === 'createCategory') {
      categories.push({
        ...catalog.categories[0], ...input, id: 'qa-meal', coverImageRef: displayedPhoto, dishGroups: [], sortOrder: 999,
      });
    } else if (operation === 'updateCategory') {
      expect(expectedVersion).toBe(version);
      const index = categories.findIndex(({ id }) => id === input.id);
      categories[index] = {
        ...categories[index],
        dishGroups: input.dishGroups.map((group: { id: string }) =>
          group.id === input.photoGroupId ? { ...group, imageRef: displayedPhoto } : group),
      };
    } else if (operation === 'createFoodItem') {
      expect(input.mealAssignments).toHaveLength(2);
      items.push({ ...catalog.items[0], ...input, id: 'qa-menu-item', imageRef: displayedPhoto });
    } else {
      throw new Error(`Unexpected catalog command: ${operation}`);
    }
    version += 1;
    return route.fulfill({ json: { ok: true } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /^Admin/ }).click();
  await expect(page.getByRole('heading', { name: TA.admin.loginTitle })).toBeVisible();
  await expectFitsViewport(page);
  await page.locator('#admin-login-email').fill('admin@Kotti');
  await page.locator('#admin-login-password').fill('fixture-invalid');
  await button(page, TA.admin.loginSubmitButton).click();
  await expect(page.getByText(TA.admin.errors.invalidCredentials)).toBeVisible();
  await page.locator('#admin-login-password').fill('fixture-password');
  await button(page, TA.admin.loginSubmitButton).click();
  await expect(page.getByText(TA.cloud.adminOrdersUnavailable)).toBeVisible();
  await expect(page.getByText(TA.cloud.adminCatalogUnavailable)).toBeVisible();
  orderServiceReady = true;
  await page.getByRole('tabpanel').getByRole('button', { name: TA.home.retryStorage }).click();
  await button(page, TA.admin.ordersManager.viewFullListButton).click();
  await expect(page.locator('[data-sheet-dish]')).toHaveCount(3);
  await button(page, TA.summary.printPreviewButton).click();
  await expect(page.locator('html')).toHaveAttribute('data-print-ready', 'true', { timeout: 35_000 });
  if (browserName === 'chromium') {
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect(/\/Subtype\s*\/Image\s*\/Width\s+1086\s*\/Height\s+1448/.test(pdf.toString('latin1'))).toBe(true);
  }
  await expectFitsViewport(page);
  await page.getByRole('button', { name: new RegExp(TA.admin.ordersManager.deleteOrderButton) }).click();
  await button(page, TA.admin.ordersManager.confirmDeleteYes).click();
  await expect(page.getByText(TA.admin.ordersManager.emptyTitle)).toBeVisible();

  await getTab(TA.admin.categoriesTab).click();
  await expect(page.locator('#admin-cat-name')).toHaveCount(0);
  catalogServiceReady = true;
  await button(page, TA.home.retryStorage).click();
  await page.locator('#admin-cat-name').fill('சோதனை மாலை உணவு');
  await page.locator('#admin-cat-name-en').fill('Test Meal');
  await page.locator('input[type="file"][aria-labelledby~="admin-meal-photo-label"]').setInputFiles(photo);
  await button(page, TA.admin.categoryManager.addButton).click();
  await expect(page.getByText('சோதனை மாலை உணவு', { exact: true })).toBeVisible();
  await expectFitsViewport(page);

  await getTab(TA.admin.catalog.groupsTab).click();
  await page.locator('select').selectOption('qa-meal');
  await page.locator('#admin-dish-group-name').fill('சோதனைப் பிரிவு');
  await page.locator('#admin-dish-group-name-en').fill('Test Group');
  await page.locator('input[type="file"][aria-labelledby~="admin-dish-group-photo-label"]').setInputFiles(photo);
  await button(page, TA.admin.catalog.addGroup).click();
  await expect(page.getByText('சோதனைப் பிரிவு', { exact: true })).toBeVisible();

  await getTab(TA.admin.itemsTab).click();
  await page.locator('#admin-item-name').fill('சோதனை உணவு');
  await page.getByRole('checkbox', { name: 'சோதனை மாலை உணவு' }).check();
  await page.getByRole('checkbox', { name: catalog.categories[0].nameTa, exact: true }).check();
  await button(page, TA.admin.itemManager.addButton).click();
  await expect(page.getByText(TA.admin.itemManager.photoRequiredError)).toBeVisible();
  await page.locator('#admin-item-photo-upload').setInputFiles(largePhoto);
  await button(page, TA.admin.itemManager.addButton).click();
  await expect(page.getByText('சோதனை உணவு', { exact: true })).toBeVisible();
  await expectFitsViewport(page);
  expect(uploaded).toEqual(['createCategory', 'updateCategory', 'createFoodItem']);

  await button(page, TA.admin.logoutButton).click();
  await expect(page.getByText(TA.cloud.adminLogoutFailed)).toBeVisible();
  logoutServiceReady = true;
  await button(page, TA.admin.logoutButton).click();
  await expect(page.getByRole('heading', { name: TA.admin.loginTitle })).toBeVisible();
  await expect(page.getByRole('tablist')).toHaveCount(0);
});
