import { test, expect } from '@playwright/test';

test.describe('卡片操作', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('画布可交互', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await expect(canvas).toBeVisible();
    
    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
  });

  test('工具栏按钮可用', async ({ page }) => {
    const fitViewBtn = page.locator('#fitViewBtn');
    await expect(fitViewBtn).toBeVisible();
    await expect(fitViewBtn).toBeEnabled();
  });

  test('暗色模式切换', async ({ page }) => {
    const darkModeBtn = page.locator('#darkModeBtn');
    await expect(darkModeBtn).toBeVisible();
    
    const initialText = await darkModeBtn.textContent();
    expect(initialText).toBeTruthy();
    
    await darkModeBtn.click();
    await page.waitForTimeout(300);
  });

  test('导出按钮存在', async ({ page }) => {
    const exportBtn = page.locator('#exportBtn');
    await expect(exportBtn).toBeVisible();
  });
});
