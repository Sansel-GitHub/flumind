/**
 * APIManager 统一入口单元测试
 */

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { APIManager } from '../../api/index.js';

describe('APIManager', () => {
    let apiManager;

    beforeEach(() => {
        vi.clearAllMocks();
        apiManager = new APIManager();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('构造函数', () => {
        test('应该正确初始化所有模块', () => {
            expect(apiManager.http).toBeDefined();
            expect(apiManager.auth).toBeDefined();
            expect(apiManager.boards).toBeDefined();
            expect(apiManager.share).toBeDefined();
            expect(apiManager.ui).toBeDefined();
        });
    });

    describe('showToast', () => {
        test('应该正确调用', () => {
            expect(() => apiManager.showToast('测试消息')).not.toThrow();
        });
    });

    describe('currentUser', () => {
        test('应该返回 auth 模块的 currentUser', () => {
            const user = apiManager.currentUser;
            expect(user).toBeDefined();
        });
    });

    describe('currentBoardId', () => {
        test('应该返回 boards 模块的 currentBoardId', () => {
            const boardId = apiManager.currentBoardId;
            expect(boardId).toBeDefined();
        });
    });

    describe('isShareMode', () => {
        test('应该返回 share 模块的 isShareMode', () => {
            const isShareMode = apiManager.isShareMode;
            expect(typeof isShareMode).toBe('boolean');
        });
    });

    describe('模块间通信', () => {
        test('http 模块应该被正确创建', () => {
            expect(apiManager.http).toBeDefined();
            expect(typeof apiManager.http.get).toBe('function');
            expect(typeof apiManager.http.post).toBe('function');
        });

        test('auth 模块应该被正确创建', () => {
            expect(apiManager.auth).toBeDefined();
            expect(typeof apiManager.auth.signIn).toBe('function');
            expect(typeof apiManager.auth.signOut).toBe('function');
        });

        test('boards 模块应该被正确创建', () => {
            expect(apiManager.boards).toBeDefined();
            expect(typeof apiManager.boards.loadUserBoards).toBe('function');
        });

        test('share 模块应该被正确创建', () => {
            expect(apiManager.share).toBeDefined();
            expect(typeof apiManager.share.createShareLink).toBe('function');
        });

        test('ui 模块应该被正确创建', () => {
            expect(apiManager.ui).toBeDefined();
            expect(typeof apiManager.ui.showAuthModal).toBe('function');
        });
    });
});
