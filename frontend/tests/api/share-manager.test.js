/**
 * ShareManager 模块单元测试
 */

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { ShareManager } from '../../api/share-manager.js';

describe('ShareManager', () => {
    let shareManager;
    let mockHttp;
    let showToastCallback;
    let loadSharedBoardCallback;

    beforeEach(() => {
        mockHttp = {
            get: vi.fn(),
            post: vi.fn(),
            delete: vi.fn()
        };
        
        showToastCallback = vi.fn();
        loadSharedBoardCallback = vi.fn();
        
        shareManager = new ShareManager(mockHttp, {
            onShowToast: showToastCallback,
            onLoadSharedBoard: loadSharedBoardCallback
        });
        
        window.localStorage.store = {};
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('构造函数', () => {
        test('应该正确初始化', () => {
            expect(shareManager.isShareMode).toBe(false);
            expect(shareManager.http).toBe(mockHttp);
        });

        test('应该正确设置回调函数', () => {
            expect(shareManager.onShowToast).toBe(showToastCallback);
            expect(shareManager.onLoadSharedBoard).toBe(loadSharedBoardCallback);
        });
    });

    describe('createShareLink', () => {
        test('应该正确创建分享链接', async () => {
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: { token: 'share-token-123' }
            });
            
            const result = await shareManager.createShareLink('board-1');
            
            expect(result.success).toBe(true);
            expect(result.token).toBe('share-token-123');
            expect(result.url).toContain('share-token-123');
        });

        test('创建失败时应该返回错误', async () => {
            mockHttp.post.mockRejectedValueOnce(new Error('Network error'));
            
            const result = await shareManager.createShareLink('board-1');
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Network error');
        });
    });

    describe('revokeShareLink', () => {
        test('应该正确撤销分享链接', async () => {
            mockHttp.delete.mockResolvedValueOnce({ success: true });
            
            const result = await shareManager.revokeShareLink('board-1');
            
            expect(result).toBe(true);
            expect(mockHttp.delete).toHaveBeenCalledWith('/share/board-1');
        });

        test('撤销失败时应该返回 false', async () => {
            mockHttp.delete.mockRejectedValueOnce(new Error('Not found'));
            
            const result = await shareManager.revokeShareLink('board-1');
            
            expect(result).toBe(false);
        });
    });

    describe('getShareInfo', () => {
        test('应该正确获取分享信息', async () => {
            const mockInfo = {
                isShared: true,
                shareToken: { token: 'token-123', expiresAt: '2025-12-31' }
            };
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: mockInfo
            });
            
            const result = await shareManager.getShareInfo('board-1');
            
            expect(result).toEqual(mockInfo);
        });

        test('获取失败时应该返回 null', async () => {
            mockHttp.get.mockRejectedValueOnce(new Error('Not found'));
            
            const result = await shareManager.getShareInfo('board-1');
            
            expect(result).toBeNull();
        });
    });

    describe('loadSharedBoard', () => {
        test('应该正确加载分享白板', async () => {
            const mockBoard = {
                id: 'shared-board',
                title: '分享的白板',
                data: {
                    cards: [{ id: 'card-1' }],
                    connections: [],
                    groups: []
                }
            };
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: { board: mockBoard }
            });
            
            const result = await shareManager.loadSharedBoard('share-token');
            
            expect(result.success).toBe(true);
            expect(result.board).toEqual(mockBoard);
            expect(shareManager.isShareMode).toBe(true);
            expect(loadSharedBoardCallback).toHaveBeenCalled();
        });

        test('应该正确转换数据格式', async () => {
            const mockBoard = {
                id: 'shared-board',
                title: '分享的白板',
                data: {
                    cards: [],
                    groups: [{ id: 'group-1' }],
                    viewport: { x: 100, y: 200, zoom: 1.5 }
                }
            };
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: { board: mockBoard }
            });
            
            await shareManager.loadSharedBoard('share-token');
            
            const importData = loadSharedBoardCallback.mock.calls[0][0];
            expect(importData.cardGroups).toEqual([{ id: 'group-1' }]);
            expect(importData.canvas).toEqual({ x: 100, y: 200, zoom: 1.5 });
        });

        test('加载失败时应该返回错误', async () => {
            mockHttp.get.mockRejectedValueOnce(new Error('Invalid token'));
            
            const result = await shareManager.loadSharedBoard('invalid-token');
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Invalid token');
        });
    });

    describe('checkShareToken', () => {
        test('应该从 URL 查询参数获取 token', () => {
            const originalSearch = window.location.search;
            Object.defineProperty(window, 'location', {
                value: { search: '?token=query-token', pathname: '/' },
                writable: true,
                configurable: true
            });
            
            const token = shareManager.checkShareToken();
            
            expect(token).toBe('query-token');
        });

        test('应该从 URL 路径获取 token', () => {
            Object.defineProperty(window, 'location', {
                value: { search: '', pathname: '/share/path-token' },
                writable: true,
                configurable: true
            });
            
            const token = shareManager.checkShareToken();
            
            expect(token).toBe('path-token');
        });

        test('无 token 时应该返回 null', () => {
            Object.defineProperty(window, 'location', {
                value: { search: '', pathname: '/' },
                writable: true,
                configurable: true
            });
            
            const token = shareManager.checkShareToken();
            
            expect(token).toBeNull();
        });
    });

    describe('copyToClipboard', () => {
        test('应该使用 Clipboard API 复制', async () => {
            const mockWriteText = vi.fn(() => Promise.resolve());
            Object.defineProperty(navigator, 'clipboard', {
                value: { writeText: mockWriteText },
                writable: true,
                configurable: true
            });
            
            const result = await shareManager.copyToClipboard('test text');
            
            expect(result).toBe(true);
            expect(mockWriteText).toHaveBeenCalledWith('test text');
        });

        test('Clipboard API 失败时应该使用降级方案', async () => {
            const mockWriteText = vi.fn(() => Promise.reject(new Error('Not allowed')));
            Object.defineProperty(navigator, 'clipboard', {
                value: { writeText: mockWriteText },
                writable: true,
                configurable: true
            });
            
            const mockSelect = vi.fn();
            const mockExecCommand = vi.fn(() => true);
            document.execCommand = mockExecCommand;
            
            const originalCreateElement = document.createElement.bind(document);
            vi.spyOn(document, 'createElement').mockImplementation((tagName) => {
                if (tagName === 'textarea') {
                    return {
                        value: '',
                        select: mockSelect,
                        style: {}
                    };
                }
                return originalCreateElement(tagName);
            });
            
            vi.spyOn(document.body, 'appendChild').mockImplementation(() => {});
            vi.spyOn(document.body, 'removeChild').mockImplementation(() => {});
            
            const result = await shareManager.copyToClipboard('test text');
            
            expect(result).toBe(true);
            expect(mockSelect).toHaveBeenCalled();
        });
    });

    describe('_buildShareUrl', () => {
        test('应该正确构建分享 URL', () => {
            Object.defineProperty(window, 'location', {
                value: { origin: 'http://localhost:8080' },
                writable: true,
                configurable: true
            });
            
            const url = shareManager._buildShareUrl('token-123');
            
            expect(url).toBe('http://localhost:8080?token=token-123');
        });
    });
});
