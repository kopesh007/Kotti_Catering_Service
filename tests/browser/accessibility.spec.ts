import { test, expect, type Page } from '@playwright/test';
import axe from 'axe-core';
import { TA } from '../../src/i18n/ta';
import { button, catalog, fillOrderDetails } from './fixtures';

async function audit(page: Page, screen: string) {
  const violations = await page.evaluate(async () => {
    const api = (window as Window & { axe?: typeof axe }).axe;
    if (!api) throw new Error('Accessibility scanner failed to load');
    const result = await api.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] });
    return result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
  });
  expect(violations, screen).toEqual([]);
}

test('checks the order and sign-in screens against WCAG A and AA rules', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Run the automated accessibility scan once.');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/**', (route) => route.fulfill({ json: catalog }));
  await page.addInitScript({ content: axe.source });
  await page.goto('/');

  await button(page, TA.welcome.lightTheme).waitFor();
  await audit(page, 'welcome, light theme');
  await button(page, TA.welcome.darkTheme).click();
  await audit(page, 'welcome, dark theme');
  await button(page, TA.welcome.lightTheme).click();
  await page.getByRole('button', { name: /^User/ }).click();
  await page.locator('#order-customer-name').waitFor();
  await audit(page, 'customer details');
  await fillOrderDetails(page);
  await page.locator('[data-service="contract"]').waitFor();
  await audit(page, 'service choice');
  await page.locator('[data-service="contract"]').click();
  await page.locator('#order-guest-count').fill('150');
  await audit(page, 'guest count');
  await button(page, TA.orderService.toMeals).click();
  const breakfast = page.getByRole('button', { name: /காலை உணவு.*Morning Breakfast/ });
  await breakfast.waitFor();
  await audit(page, 'meal categories');
  await breakfast.click();
  await page.getByRole('button', { name: /முக்கிய உணவு/ }).click();
  await page.getByRole('checkbox').first().waitFor();
  await audit(page, 'dish selection');

  await page.goto('/#/admin');
  await page.locator('#admin-login-email').waitFor();
  await audit(page, 'admin sign-in');
});
