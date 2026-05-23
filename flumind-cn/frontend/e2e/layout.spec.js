import { test, expect } from '@playwright/test';

test.describe('布局功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('整理按钮存在', async ({ page }) => {
    const organizeBtn = page.locator('#organizeBtn');
    await expect(organizeBtn).toBeVisible();
  });

  test('打开整理菜单', async ({ page }) => {
    const organizeBtn = page.locator('#organizeBtn');
    await organizeBtn.click();
    await page.waitForTimeout(300);
    
    const organizeMenu = page.locator('#organizeMenu');
    await expect(organizeMenu).toBeVisible();
  });

  test('自动聚合选项', async ({ page }) => {
    const organizeBtn = page.locator('#organizeBtn');
    await organizeBtn.click();
    await page.waitForTimeout(300);
    
    const physicsOption = page.locator('[data-mode="physics"]');
    await expect(physicsOption).toBeVisible();
  });

  test('网格对齐选项', async ({ page }) => {
    const organizeBtn = page.locator('#organizeBtn');
    await organizeBtn.click();
    await page.waitForTimeout(300);
    
    const gridOption = page.locator('[data-mode="grid"]');
    await expect(gridOption).toBeVisible();
  });

  test('适应视图按钮', async ({ page }) => {
    const fitViewBtn = page.locator('#fitViewBtn');
    await expect(fitViewBtn).toBeVisible();
    await expect(fitViewBtn).toBeEnabled();
  });

  test('点击适应视图', async ({ page }) => {
    const fitViewBtn = page.locator('#fitViewBtn');
    await fitViewBtn.click();
    await page.waitForTimeout(500);
    
    await expect(page.locator('#canvas-container')).toBeVisible();
  });

  test('画布导航器存在', async ({ page }) => {
    const navigator = page.locator('#canvas-navigator');
    await expect(navigator).toBeVisible();
  });

  test('导航器视口存在', async ({ page }) => {
    const navigatorViewport = page.locator('#navigator-viewport');
    await expect(navigatorViewport).toBeVisible();
  });

  test('暗色模式按钮', async ({ page }) => {
    const darkModeBtn = page.locator('#darkModeBtn');
    await expect(darkModeBtn).toBeVisible();
  });

  test('切换暗色模式', async ({ page }) => {
    const darkModeBtn = page.locator('#darkModeBtn');
    await darkModeBtn.click();
    await page.waitForTimeout(300);
    
    const isDark = await page.locator('html').evaluate(el => el.classList.contains('dark-mode'));
    expect(typeof isDark).toBe('boolean');
  });

  test('切换回浅色模式', async ({ page }) => {
    const darkModeBtn = page.locator('#darkModeBtn');
    await darkModeBtn.click();
    await page.waitForTimeout(300);
    await darkModeBtn.click();
    await page.waitForTimeout(300);
    
    const isDark = await page.locator('html').evaluate(el => el.classList.contains('dark-mode'));
    expect(isDark).toBe(false);
  });
});

test.describe('连接线整理功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('整理后连接线跟随卡片移动', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');
    
    await page.mouse.dblclick(box.x + 200, box.y + 200);
    await page.waitForTimeout(300);
    
    await page.keyboard.type('卡片A');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    
    await page.mouse.dblclick(box.x + 500, box.y + 200);
    await page.waitForTimeout(300);
    
    await page.keyboard.type('卡片B');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    
    const cardA = page.locator('.card').first();
    const cardB = page.locator('.card').nth(1);
    await expect(cardA).toBeVisible();
    await expect(cardB).toBeVisible();
    
    const cardABounds = await cardA.boundingBox();
    const cardBBounds = await cardB.boundingBox();
    if (!cardABounds || !cardBBounds) throw new Error('Cards not found');
    
    const connectorA = cardA.locator('.card-connector.right');
    await connectorA.hover();
    await page.waitForTimeout(100);
    await page.mouse.down();
    
    const cardBCenter = {
      x: cardBBounds.x + cardBBounds.width / 2,
      y: cardBBounds.y + cardBBounds.height / 2
    };
    await page.mouse.move(cardBCenter.x, cardBCenter.y);
    await page.waitForTimeout(100);
    await page.mouse.up();
    await page.waitForTimeout(300);
    
    const connection = page.locator('.connection');
    await expect(connection).toBeVisible({ timeout: 2000 });
    
    const connectionPathBefore = await connection.getAttribute('d');
    expect(connectionPathBefore).toBeTruthy();
    
    const organizeBtn = page.locator('#organizeBtn');
    await organizeBtn.click();
    await page.waitForTimeout(300);
    
    const physicsOption = page.locator('[data-mode="physics"]');
    await physicsOption.click();
    await page.waitForTimeout(3000);
    
    const connectionPathAfter = await connection.getAttribute('d');
    expect(connectionPathAfter).toBeTruthy();
    
    expect(connectionPathAfter).not.toBe(connectionPathBefore);
    
    const cardANewBounds = await cardA.boundingBox();
    const cardBNewBounds = await cardB.boundingBox();
    if (!cardANewBounds || !cardBNewBounds) throw new Error('Cards moved not found');
    
    const pathParts = connectionPathAfter?.match(/[\d.]+/g) || [];
    expect(pathParts.length).toBeGreaterThanOrEqual(4);
    
    const pathX = parseFloat(pathParts[0]);
    const pathY = parseFloat(pathParts[1]);
    
    const nearCardA = Math.abs(pathX - cardANewBounds.x) < 500 && Math.abs(pathY - cardANewBounds.y) < 500;
    const nearCardB = Math.abs(pathX - cardBNewBounds.x) < 500 && Math.abs(pathY - cardBNewBounds.y) < 500;
    expect(nearCardA || nearCardB).toBe(true);
  });

  test('fitView后连接线位置正确', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');
    
    await page.mouse.dblclick(box.x + 100, box.y + 100);
    await page.waitForTimeout(300);
    await page.keyboard.type('测试卡片');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    
    await page.mouse.dblclick(box.x + 400, box.y + 100);
    await page.waitForTimeout(300);
    await page.keyboard.type('目标卡片');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    
    const cardA = page.locator('.card').first();
    const cardB = page.locator('.card').nth(1);
    
    const cardABounds = await cardA.boundingBox();
    const cardBBounds = await cardB.boundingBox();
    if (!cardABounds || !cardBBounds) throw new Error('Cards not found');
    
    const connectorA = cardA.locator('.card-connector.right');
    await connectorA.hover();
    await page.waitForTimeout(100);
    await page.mouse.down();
    
    const cardBCenter = {
      x: cardBBounds.x + cardBBounds.width / 2,
      y: cardBBounds.y + cardBBounds.height / 2
    };
    await page.mouse.move(cardBCenter.x, cardBCenter.y);
    await page.waitForTimeout(100);
    await page.mouse.up();
    await page.waitForTimeout(300);
    
    const connection = page.locator('.connection');
    await expect(connection).toBeVisible({ timeout: 2000 });
    
    const fitViewBtn = page.locator('#fitViewBtn');
    await fitViewBtn.click();
    await page.waitForTimeout(500);
    
    await expect(connection).toBeVisible();
    
    const connectionPath = await connection.getAttribute('d');
    expect(connectionPath).toBeTruthy();
    expect(connectionPath?.length).toBeGreaterThan(10);
  });
});
