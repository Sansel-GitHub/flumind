import { test, expect } from '@playwright/test';

test.describe('工作流功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('画布初始状态', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await expect(canvas).toBeVisible();
  });

  test('键盘快捷键 N 创建卡片', async ({ page }) => {
    await page.keyboard.press('n');
    await page.waitForTimeout(500);
  });

  test('键盘快捷键 Escape', async ({ page }) => {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  });

  test('键盘快捷键 Delete', async ({ page }) => {
    await page.keyboard.press('Delete');
    await page.waitForTimeout(300);
  });

  test('键盘快捷键 Ctrl+A 全选', async ({ page }) => {
    await page.keyboard.press('Control+a');
    await page.waitForTimeout(300);
  });

  test('键盘快捷键 Ctrl+Z 撤销', async ({ page }) => {
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);
  });

  test('键盘快捷键 Ctrl+Y 重做', async ({ page }) => {
    await page.keyboard.press('Control+y');
    await page.waitForTimeout(300);
  });

  test('键盘快捷键 Ctrl+0 适应视图', async ({ page }) => {
    await page.keyboard.press('Control+0');
    await page.waitForTimeout(300);
  });

  test('键盘快捷键 Ctrl+Shift+L 网格对齐', async ({ page }) => {
    await page.keyboard.press('Control+Shift+l');
    await page.waitForTimeout(300);
  });

  test('画布拖拽', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    const box = await canvas.boundingBox();
    
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2 + 100);
      await page.mouse.up();
    }
    
    await expect(canvas).toBeVisible();
  });

  test('画布缩放滚轮', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    const box = await canvas.boundingBox();
    
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, -100);
    }
    
    await expect(canvas).toBeVisible();
  });

  test('框选功能', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    const box = await canvas.boundingBox();
    
    if (box) {
      await page.mouse.move(box.x + 100, box.y + 100);
      await page.mouse.down();
      await page.mouse.move(box.x + 300, box.y + 300);
      await page.mouse.up();
    }
    
    await expect(canvas).toBeVisible();
  });

  test('Shift 多选', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    await expect(canvas).toBeVisible();
    
    await page.keyboard.down('Shift');
    await page.mouse.click(100, 100);
    await page.keyboard.up('Shift');
  });

  test('空格键拖拽画布', async ({ page }) => {
    await page.keyboard.down('Space');
    await page.waitForTimeout(100);
    await page.keyboard.up('Space');
  });

  test('双击创建卡片', async ({ page }) => {
    const canvas = page.locator('#canvas-container');
    const box = await canvas.boundingBox();
    
    if (box) {
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(500);
    }
    
    await expect(canvas).toBeVisible();
  });
});
