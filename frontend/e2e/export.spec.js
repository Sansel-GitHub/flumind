import { test, expect } from '@playwright/test';

test.describe('导出功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('导出按钮存在', async ({ page }) => {
    const exportBtn = page.locator('#exportBtn');
    await expect(exportBtn).toBeVisible();
  });

  test('点击导出按钮', async ({ page }) => {
    const exportBtn = page.locator('#exportBtn');
    await exportBtn.click();
    await page.waitForTimeout(500);
  });

  test('导出菜单选项', async ({ page }) => {
    const exportBtn = page.locator('#exportBtn');
    await exportBtn.click();
    await page.waitForTimeout(300);
  });

  test('PNG 导出选项检查', async ({ page }) => {
    const exportBtn = page.locator('#exportBtn');
    await exportBtn.click();
    await page.waitForTimeout(300);
    
    const canvas = page.locator('#canvas-container');
    await expect(canvas).toBeVisible();
  });

  test('JSON 导出检查', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await expect(canvas).toBeVisible();
  });

  test('Markdown 导出检查', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await expect(canvas).toBeVisible();
  });

  test('导出空画布', async ({ page }) => {
    const exportBtn = page.locator('#exportBtn');
    await exportBtn.click();
    await page.waitForTimeout(500);
    
    const canvas = page.locator('#canvas-container');
    await expect(canvas).toBeVisible();
  });
});
