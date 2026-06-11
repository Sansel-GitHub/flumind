import { test, expect } from '@playwright/test';

test.describe('用户认证', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('页面加载完成', async ({ page }) => {
    await expect(page).toHaveTitle(/Flumind/);
  });

  test('显示登录入口', async ({ page }) => {
    const loginBtn = page.locator('#sidebarLoginBtn, #myBoardsBtn').first();
    await expect(loginBtn).toBeVisible({ timeout: 10000 });
  });

  test('打开登录模态框', async ({ page }) => {
    const myBoardsBtn = page.locator('#myBoardsBtn');
    await myBoardsBtn.click();
    await page.waitForTimeout(500);
    
    const sidebarLoginBtn = page.locator('#sidebarLoginBtn');
    if (await sidebarLoginBtn.isVisible()) {
      await sidebarLoginBtn.click();
      await page.waitForTimeout(500);
    }
    
    const authModal = page.locator('#auth-modal');
    await expect(authModal).toBeVisible({ timeout: 5000 });
  });

  test('登录表单存在', async ({ page }) => {
    const myBoardsBtn = page.locator('#myBoardsBtn');
    await myBoardsBtn.click();
    await page.waitForTimeout(500);
    
    const sidebarLoginBtn = page.locator('#sidebarLoginBtn');
    if (await sidebarLoginBtn.isVisible()) {
      await sidebarLoginBtn.click();
      await page.waitForTimeout(500);
    }
    
    const emailInput = page.locator('#authEmail');
    const passwordInput = page.locator('#authPassword');
    
    await expect(emailInput.or(passwordInput).first()).toBeVisible({ timeout: 5000 });
  });
});
