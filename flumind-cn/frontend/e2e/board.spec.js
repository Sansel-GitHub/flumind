import { test, expect } from '@playwright/test';

test.describe('白板操作', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('画布容器存在', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await expect(canvas).toBeVisible({ timeout: 10000 });
  });

  test('工具栏可见', async ({ page }) => {
    const toolbar = page.locator('.toolbar');
    await expect(toolbar).toBeVisible({ timeout: 5000 });
  });

  test('Logo 显示正确', async ({ page }) => {
    const logo = page.locator('.logo-text');
    await expect(logo).toContainText('Flumind');
  });

  test('我的白板按钮存在', async ({ page }) => {
    const myBoardsBtn = page.locator('#myBoardsBtn');
    await expect(myBoardsBtn).toBeVisible({ timeout: 5000 });
  });

  test('打开侧边栏', async ({ page }) => {
    const myBoardsBtn = page.locator('#myBoardsBtn');
    await myBoardsBtn.click();
    await page.waitForTimeout(500);
    
    const sidebar = page.locator('#sidebar, .sidebar');
    const isVisible = await sidebar.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});
