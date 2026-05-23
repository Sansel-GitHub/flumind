import { test, expect } from '@playwright/test';

test.describe('资产库按钮可见性', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('资产库按钮存在于工具栏', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await expect(assetLibraryBtn).toBeVisible();
    await expect(assetLibraryBtn).toBeEnabled();
  });

  test('点击资产库按钮打开面板', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(300);

    const assetPanel = page.locator('.asset-panel');
    await expect(assetPanel).toBeVisible();
  });

  test('资产库面板包含提示词和工作流标签页', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(300);

    const promptsTab = page.locator('.asset-tab[data-tab="prompts"]');
    const workflowsTab = page.locator('.asset-tab[data-tab="workflows"]');
    
    await expect(promptsTab).toBeVisible();
    await expect(workflowsTab).toBeVisible();
  });
});

test.describe('收藏卡片按钮可见性', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('收藏卡片的操作按钮容器存在（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无收藏卡片数据，跳过测试');
      return;
    }

    const actionsContainer = page.locator('.asset-card-actions');
    await expect(actionsContainer.first()).toBeVisible();
  });

  test('收藏卡片的导入按钮可见（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无收藏卡片数据，跳过测试');
      return;
    }

    const importBtn = page.locator('.asset-import-btn');
    await expect(importBtn.first()).toBeVisible();
    await expect(importBtn.first()).toBeEnabled();
  });

  test('收藏卡片的编辑按钮可见（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无收藏卡片数据，跳过测试');
      return;
    }

    const editBtn = page.locator('.asset-edit-btn');
    await expect(editBtn.first()).toBeVisible();
    await expect(editBtn.first()).toBeEnabled();
  });

  test('收藏卡片的删除按钮可见（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无收藏卡片数据，跳过测试');
      return;
    }

    const deleteBtn = page.locator('.asset-delete-btn');
    await expect(deleteBtn.first()).toBeVisible();
    await expect(deleteBtn.first()).toBeEnabled();
  });

  test('收藏卡片按钮不被截断（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无收藏卡片数据，跳过测试');
      return;
    }

    const assetCard = page.locator('.asset-card').first();
    const cardBox = await assetCard.boundingBox();
    
    const actionsContainer = page.locator('.asset-card-actions').first();
    const actionsBox = await actionsContainer.boundingBox();

    if (cardBox && actionsBox) {
      expect(actionsBox.x + actionsBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 5);
    }
  });
});

test.describe('工作流卡片按钮可见性', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('切换到工作流标签页', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(300);

    const workflowsTab = page.locator('.asset-tab[data-tab="workflows"]');
    await workflowsTab.click();
    await page.waitForTimeout(300);

    await expect(workflowsTab).toHaveClass(/active/);
  });

  test('工作流卡片的导入按钮可见（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(300);

    const workflowsTab = page.locator('.asset-tab[data-tab="workflows"]');
    await workflowsTab.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无工作流数据，跳过测试');
      return;
    }

    const importBtn = page.locator('.workflow-import-btn');
    await expect(importBtn.first()).toBeVisible();
    await expect(importBtn.first()).toBeEnabled();
  });

  test('工作流卡片的查看按钮可见（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(300);

    const workflowsTab = page.locator('.asset-tab[data-tab="workflows"]');
    await workflowsTab.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无工作流数据，跳过测试');
      return;
    }

    const viewBtn = page.locator('.workflow-view-btn');
    await expect(viewBtn.first()).toBeVisible();
    await expect(viewBtn.first()).toBeEnabled();
  });

  test('工作流卡片按钮不被截断（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(300);

    const workflowsTab = page.locator('.asset-tab[data-tab="workflows"]');
    await workflowsTab.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无工作流数据，跳过测试');
      return;
    }

    const workflowCard = page.locator('.workflow-card').first();
    const cardBox = await workflowCard.boundingBox();
    
    const actionsContainer = page.locator('.asset-card-actions').first();
    const actionsBox = await actionsContainer.boundingBox();

    if (cardBox && actionsBox) {
      expect(actionsBox.x + actionsBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 5);
    }
  });
});

test.describe('按钮图标可见性', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('收藏卡片按钮包含正确的图标（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无收藏卡片数据，跳过测试');
      return;
    }

    const importBtn = page.locator('.asset-import-btn').first();
    const editBtn = page.locator('.asset-edit-btn').first();
    const deleteBtn = page.locator('.asset-delete-btn').first();

    await expect(importBtn.locator('i')).toHaveClass(/ri-download-line/);
    await expect(editBtn.locator('i')).toHaveClass(/ri-edit-line/);
    await expect(deleteBtn.locator('i')).toHaveClass(/ri-delete-bin-line/);
  });

  test('工作流卡片按钮包含正确的图标（有数据时）', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(300);

    const workflowsTab = page.locator('.asset-tab[data-tab="workflows"]');
    await workflowsTab.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const isEmpty = await emptyState.isVisible();
    
    if (isEmpty) {
      test.skip(true, '暂无工作流数据，跳过测试');
      return;
    }

    const importBtn = page.locator('.workflow-import-btn').first();
    const viewBtn = page.locator('.workflow-view-btn').first();

    await expect(importBtn.locator('i')).toHaveClass(/ri-download-line/);
    await expect(viewBtn.locator('i')).toHaveClass(/ri-eye-line/);
  });
});

test.describe('空状态显示', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(1000);
  });

  test('未登录时显示加载失败或空状态', async ({ page }) => {
    const assetLibraryBtn = page.locator('#assetLibraryBtn');
    await assetLibraryBtn.click();
    await page.waitForTimeout(500);

    const emptyState = page.locator('.asset-panel-empty');
    const hasEmpty = await emptyState.isVisible();
    
    expect(hasEmpty).toBeTruthy();
  });
});
