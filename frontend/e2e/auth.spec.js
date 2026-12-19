import { test, expect } from './fixtures.js';

test.describe('用户认证', () => {
  test('页面加载完成', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Flumind/);
  });

  test('显示我的白板入口', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#myBoardsBtn')).toBeVisible();
  });

  test('自动登录后使用当前会话请求白板列表', async ({ page }) => {
    const request = page.waitForRequest('**/api/boards', { timeout: 5000 });
    await page.goto('/');
    const boards = await request;
    expect(boards.headers().authorization).toBe('Bearer e2e-session');
  });

  test('打开我的白板后可直接新建白板', async ({ page }) => {
    await page.goto('/');
    await page.locator('#myBoardsBtn').click();
    await expect(page.locator('#boards-sidebar')).toBeVisible();
    await expect(page.locator('#boardsList')).toContainText('还没有白板');
    await expect(page.locator('#newBoardBtn')).toBeEnabled();
  });
});
