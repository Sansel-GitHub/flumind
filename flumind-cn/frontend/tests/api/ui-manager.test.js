/**
 * UIManager 模块单元测试
 */

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { UIManager } from '../../api/ui-manager.js';

describe('UIManager', () => {
    let uiManager;
    let showToastCallback;
    let renameBoardCallback;
    let getStorageStatsCallback;

    beforeEach(() => {
        showToastCallback = vi.fn();
        renameBoardCallback = vi.fn();
        getStorageStatsCallback = vi.fn();
        
        uiManager = new UIManager({
            onShowToast: showToastCallback,
            onRenameBoard: renameBoardCallback,
            onGetStorageStats: getStorageStatsCallback
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('构造函数', () => {
        test('应该正确初始化', () => {
            expect(uiManager.currentUser).toBeNull();
            expect(uiManager.onShowToast).toBe(showToastCallback);
        });
    });

    describe('isAdmin', () => {
        test('isAdmin always returns false', () => {
            const result = uiManager.isAdmin({ email: 'admin@example.com' });
            expect(result).toBe(false);
        });

        test('非管理员邮箱应该返回 false', () => {
            const result = uiManager.isAdmin({ email: 'user@example.com' });
            expect(result).toBe(false);
        });

        test('无用户时应该返回 false', () => {
            expect(uiManager.isAdmin(null)).toBe(false);
            expect(uiManager.isAdmin({})).toBe(false);
        });
    });

    describe('escapeHtml', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.escapeHtml('<script>')).not.toThrow();
        });
    });

    describe('formatDate', () => {
        test('刚刚', () => {
            const date = new Date().toISOString();
            expect(uiManager.formatDate(date)).toBe('刚刚');
        });

        test('分钟前', () => {
            const date = new Date(Date.now() - 5 * 60 * 1000).toISOString();
            expect(uiManager.formatDate(date)).toBe('5 分钟前');
        });

        test('小时前', () => {
            const date = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
            expect(uiManager.formatDate(date)).toBe('2 小时前');
        });

        test('天前', () => {
            const date = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
            expect(uiManager.formatDate(date)).toBe('3 天前');
        });
    });

    describe('maskEmail', () => {
        test('应该正确脱敏邮箱', () => {
            expect(uiManager.maskEmail('test@example.com')).toBe('te***@example.com');
            expect(uiManager.maskEmail('ab@example.com')).toBe('a***@example.com');
            expect(uiManager.maskEmail(null)).toBe('***');
        });
    });

    describe('updateUIForLoggedInUser', () => {
        test('应该正确设置当前用户', () => {
            const user = { email: 'test@example.com' };
            uiManager.updateUIForLoggedInUser(user);
            expect(uiManager.currentUser).toEqual(user);
        });
    });

    describe('updateUIForLoggedOutUser', () => {
        test('应该清除当前用户', () => {
            uiManager.currentUser = { email: 'test@example.com' };
            uiManager.updateUIForLoggedOutUser();
            expect(uiManager.currentUser).toBeNull();
        });
    });

    describe('updateMembershipUI', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.updateMembershipUI()).not.toThrow();
        });
    });

    describe('updateCreditsUI', () => {
        test('应该正确调用', async () => {
            await expect(uiManager.updateCreditsUI()).resolves.not.toThrow();
        });
    });

    describe('showUpgradeModal', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.showUpgradeModal(5, 10)).not.toThrow();
        });
    });

    describe('showFeedbackModal', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.showFeedbackModal()).not.toThrow();
        });
    });

    describe('hideFeedbackModal', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.hideFeedbackModal()).not.toThrow();
        });
    });

    describe('showReferralModal', () => {
        test('未登录时应该调用 toast', () => {
            uiManager.showReferralModal();
            expect(showToastCallback).toHaveBeenCalledWith('请先登录');
        });
    });

    describe('hideReferralModal', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.hideReferralModal()).not.toThrow();
        });
    });

    describe('showDonationModal', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.showDonationModal()).not.toThrow();
        });
    });

    describe('hideDonationModal', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.hideDonationModal()).not.toThrow();
        });
    });

    describe('renderReferralHistory', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.renderReferralHistory([])).not.toThrow();
        });

        test('应该处理记录', () => {
            const records = [
                { inviteeEmail: 'user@example.com', createdAt: new Date().toISOString(), rewardDays: 7 }
            ];
            expect(() => uiManager.renderReferralHistory(records)).not.toThrow();
        });
    });

    describe('showOfflineIndicator', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.showOfflineIndicator(() => {})).not.toThrow();
        });
    });

    describe('hideOfflineIndicator', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.hideOfflineIndicator()).not.toThrow();
        });
    });

    describe('renderBoardsList', () => {
        test('空数组应该正确处理', () => {
            expect(() => uiManager.renderBoardsList([], null)).not.toThrow();
        });

        test('非数组应该正确处理', () => {
            expect(() => uiManager.renderBoardsList(null, null)).not.toThrow();
        });

        test('应该处理白板列表', () => {
            const boards = [
                { id: 'board-1', title: '白板 1', updatedAt: new Date().toISOString() }
            ];
            expect(() => uiManager.renderBoardsList(boards, 'board-1')).not.toThrow();
        });
    });

    describe('openBoardsSidebar', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.openBoardsSidebar()).not.toThrow();
        });
    });

    describe('closeBoardsSidebar', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.closeBoardsSidebar()).not.toThrow();
        });
    });

    describe('toggleBoardsSidebar', () => {
        test('应该正确调用', () => {
            expect(() => uiManager.toggleBoardsSidebar()).not.toThrow();
        });
    });

    describe('updateStorageUsageUI', () => {
        test('未登录时应该正确处理', async () => {
            await expect(uiManager.updateStorageUsageUI()).resolves.not.toThrow();
        });

        test('登录时应该正确处理', async () => {
            uiManager.currentUser = { email: 'test@example.com' };
            getStorageStatsCallback.mockResolvedValue({
                usedFormatted: '10 MB',
                quotaFormatted: '100 MB',
                percentage: 10
            });
            
            await expect(uiManager.updateStorageUsageUI()).resolves.not.toThrow();
        });
    });
});
