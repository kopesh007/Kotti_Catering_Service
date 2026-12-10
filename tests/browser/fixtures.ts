import { expect, type Page } from '@playwright/test';
import { SAMPLE_FOOD_CATEGORIES, SAMPLE_FOOD_ITEMS } from '../../src/data/sampleCatalog';
import { TA } from '../../src/i18n/ta';
import type { CateringOrder } from '../../src/models/order';
import { createOrUpdateOrder } from '../../src/services/orderService';
import { getTodayOrderDateString } from '../../src/services/orderValidation';

export const customer = {
  customerName: 'சோதனை வாடிக்கையாளர்',
  phoneNumber: '9876543210',
  ceremonyType: 'திருமணம்',
  eventDate: getTodayOrderDateString(new Date(Date.now() + 24 * 60 * 60 * 1_000)),
  eventLocation: 'தஞ்சாவூர்',
  additionalNotes: 'வாழை இலையில் பரிமாறவும்.',
};

export const catalog = {
  categories: SAMPLE_FOOD_CATEGORIES,
  items: SAMPLE_FOOD_ITEMS,
  isSampleOnly: false,
};

export function makeOrder(order: Pick<CateringOrder, 'customer' | 'selectedFoodIds'>): CateringOrder {
  return createOrUpdateOrder({ ...catalog, ...order, usesSampleCatalog: false, existingOrderCount: 0 });
}

export function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

export async function fillOrderDetails(page: Page) {
  await page.locator('#order-customer-name').fill(customer.customerName);
  await page.locator('#order-phone').fill(customer.phoneNumber);
  await page.locator('#order-ceremony').fill(customer.ceremonyType);
  await page.locator('#order-event-date').fill(customer.eventDate);
  await page.locator('#order-location').fill(customer.eventLocation);
  await page.locator('#order-notes').fill(customer.additionalNotes);
  await button(page, TA.orderService.toService).click();
}

export async function expectFitsViewport(page: Page) {
  const size = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(size.document).toBeLessThanOrEqual(size.viewport + 1);
}
