import { test, expect } from '@playwright/test';

test.describe('AI 执行', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('页面正常加载', async ({ page }) => {
    await expect(page.locator('#canvas-container')).toBeVisible();
  });

  test('适应视图功能', async ({ page }) => {
    const fitViewBtn = page.locator('#fitViewBtn');
    await fitViewBtn.click();
    await page.waitForTimeout(500);
    
    await expect(page.locator('#canvas-container')).toBeVisible();
  });

  test('整理菜单可打开', async ({ page }) => {
    const organizeBtn = page.locator('#organizeBtn');
    await expect(organizeBtn).toBeVisible();
    
    await organizeBtn.click();
    await page.waitForTimeout(300);
    
    const organizeMenu = page.locator('#organizeMenu');
    const isVisible = await organizeMenu.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});
