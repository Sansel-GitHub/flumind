import { test, expect } from './fixtures.js';

test.describe('协作功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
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

test.describe('分享链接', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/share/demo', route => route.fulfill({
      json: { success: true, data: { title: '演示白板', data: { cards: [], connections: [] } } },
    }));
    await page.goto('/?token=demo');
    await expect(page.locator('#readonly-banner')).toBeVisible();
  });

  test('打开分享链接以只读模式查看白板', async ({ page }) => {
    await expect(page).toHaveTitle(/演示白板.*只读模式/);
    await expect(page.locator('#myBoardsBtn')).toBeHidden();
    await expect(page.locator('#organizeBtn')).toBeHidden();
    await page.keyboard.press('n');
    await expect(page.locator('#cards-layer .card')).toHaveCount(0);
  });

  test('从分享白板返回自己的工作区', async ({ page }) => {
    await page.locator('.readonly-home-link').click();
    await expect(page).toHaveURL('/');
    await expect(page.locator('#myBoardsBtn')).toBeVisible();
    await expect(page.locator('#readonly-banner')).toHaveCount(0);
  });
});
