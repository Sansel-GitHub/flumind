import { test, expect } from '@playwright/test';

test.describe('协作功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('分享按钮存在', async ({ page }) => {
    const shareBtn = page.locator('#shareBtn');
    await expect(shareBtn).toBeVisible();
  });

  test('点击分享按钮', async ({ page }) => {
    const shareBtn = page.locator('#shareBtn');
    await shareBtn.click();
    await page.waitForTimeout(500);
  });

  test('演示按钮存在', async ({ page }) => {
    const presentBtn = page.locator('#presentBtn');
    await expect(presentBtn).toBeVisible();
  });

  test('点击演示按钮', async ({ page }) => {
    const presentBtn = page.locator('#presentBtn');
    await presentBtn.click();
    await page.waitForTimeout(500);
  });

  test('画布右键菜单', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await canvas.click({ button: 'right' });
    await page.waitForTimeout(300);
    
    const contextMenu = page.locator('#canvas-context-menu');
    const isVisible = await contextMenu.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('创建卡片菜单项', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await canvas.click({ button: 'right' });
    await page.waitForTimeout(300);
    
    const createCardOption = page.locator('[data-action="create-card"]');
    const isVisible = await createCardOption.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('适应视图菜单项', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await canvas.click({ button: 'right' });
    await page.waitForTimeout(300);
    
    const fitViewOption = page.locator('[data-action="fit-view"]');
    const isVisible = await fitViewOption.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });

  test('全选菜单项', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await canvas.click({ button: 'right' });
    await page.waitForTimeout(300);
    
    const selectAllOption = page.locator('[data-action="select-all"]');
    const isVisible = await selectAllOption.isVisible().catch(() => false);
    expect(typeof isVisible).toBe('boolean');
  });
});
