import { test as base, expect } from '@playwright/test';

// Keep the browser tests independent of any local backend and real boards.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.routeWebSocket(/\/ws\?token=/, () => {});
    await page.route('**/api/**', route => route.abort());
    await page.route('**/api/auth/register', route => route.fulfill({
      json: { success: true, data: { user: { id: 1 }, accessToken: 'e2e-session' } },
    }));
    await page.route('**/api/boards', route => route.fulfill({
      json: { success: true, data: { boards: [] } },
    }));
    await use(page);
  },
});

export { expect };
