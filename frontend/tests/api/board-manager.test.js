/**
 * BoardManager 模块单元测试
 */

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { BoardManager } from '../../api/board-manager.js';

describe('BoardManager', () => {
    let boardManager;
    let mockHttp;
    let showToastCallback;
    let boardChangeCallback;
    let boardsListUpdateCallback;
    let offlineModeCallback;
    let getAppStateCallback;
    let importDataCallback;
    let clearCanvasCallback;

    beforeEach(() => {
        mockHttp = {
            get: vi.fn(),
            post: vi.fn(),
            put: vi.fn(),
            delete: vi.fn()
        };
        
        showToastCallback = vi.fn();
        boardChangeCallback = vi.fn();
        boardsListUpdateCallback = vi.fn();
        offlineModeCallback = vi.fn();
        getAppStateCallback = vi.fn(() => ({
            cards: [],
            connections: [],
            cardGroups: []
        }));
        importDataCallback = vi.fn();
        clearCanvasCallback = vi.fn();
        
        boardManager = new BoardManager(mockHttp, {
            onShowToast: showToastCallback,
            onBoardChange: boardChangeCallback,
            onBoardsListUpdate: boardsListUpdateCallback,
            onOfflineModeChange: offlineModeCallback,
            getAppState: getAppStateCallback,
            importData: importDataCallback,
            clearCanvas: clearCanvasCallback
        });
        
        window.localStorage.store = {};
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('构造函数', () => {
        test('应该正确初始化', () => {
            expect(boardManager.currentBoardId).toBeNull();
            expect(boardManager.userBoards).toEqual([]);
            expect(boardManager.http).toBe(mockHttp);
        });

        test('应该正确设置回调函数', () => {
            expect(boardManager.onShowToast).toBe(showToastCallback);
            expect(boardManager.onBoardChange).toBe(boardChangeCallback);
            expect(boardManager.onBoardsListUpdate).toBe(boardsListUpdateCallback);
        });
    });

    describe('loadUserBoards', () => {
        test('应该正确加载白板列表', async () => {
            const mockBoards = [
                { id: '1', title: '白板1' },
                { id: '2', title: '白板2' }
            ];
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: { boards: mockBoards }
            });
            
            const result = await boardManager.loadUserBoards();
            
            expect(result).toEqual(mockBoards);
            expect(boardManager.userBoards).toEqual(mockBoards);
            expect(boardsListUpdateCallback).toHaveBeenCalledWith(mockBoards);
        });

        test('应该正确处理 data 直接包含数组的情况', async () => {
            const mockBoards = [{ id: '1', title: '白板1' }];
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: mockBoards
            });
            
            const result = await boardManager.loadUserBoards();
            
            expect(result).toEqual(mockBoards);
        });

        test('应该使用缓存的白板列表', async () => {
            boardManager.userBoards = [{ id: '1', title: '缓存白板' }];
            boardManager.boardsLastLoaded = Date.now();
            
            const result = await boardManager.loadUserBoards();
            
            expect(result).toEqual([{ id: '1', title: '缓存白板' }]);
            expect(mockHttp.get).not.toHaveBeenCalled();
        });

        test('加载失败时应该显示错误提示', async () => {
            mockHttp.get.mockRejectedValueOnce(new Error('Network error'));
            
            await boardManager.loadUserBoards();
            
            expect(showToastCallback).toHaveBeenCalledWith('❌ 加载白板列表失败');
        });
    });

    describe('createBoard', () => {
        test('应该正确创建白板', async () => {
            const mockBoard = { id: 'new-board', title: '未命名白板' };
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: { board: mockBoard }
            });
            
            const result = await boardManager.createBoard();
            
            expect(result).toEqual(mockBoard);
            expect(boardManager.currentBoardId).toBe('new-board');
            expect(showToastCallback).toHaveBeenCalledWith('✅ 新白板已创建');
        });

        test('应该正确创建 AI 画板', async () => {
            const mockBoard = { id: 'ai-board', title: 'AI 画板' };
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: { board: mockBoard }
            });
            
            const result = await boardManager.createBoard({ isAIBoard: true });
            
            expect(mockHttp.post).toHaveBeenCalledWith('/boards', expect.objectContaining({
                isAIBoard: true
            }));
            expect(showToastCallback).toHaveBeenCalledWith('✅ AI 画板已创建');
        });

        test('应该正确使用当前内容创建白板', async () => {
            const mockBoard = { id: 'saved-board', title: '未命名白板' };
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: { board: mockBoard }
            });
            
            const result = await boardManager.createBoard({ useCurrentContent: true });
            
            expect(getAppStateCallback).toHaveBeenCalled();
            expect(showToastCallback).toHaveBeenCalledWith('✅ 已保存到新白板');
        });

        test('创建失败时应该显示错误提示', async () => {
            mockHttp.post.mockRejectedValueOnce(new Error('Server error'));
            
            const result = await boardManager.createBoard();
            
            expect(result).toBeNull();
            expect(showToastCallback).toHaveBeenCalledWith('❌ 创建白板失败');
        });
    });

    describe('saveCurrentBoard', () => {
        test('无当前白板时应该返回 false', async () => {
            const result = await boardManager.saveCurrentBoard();
            
            expect(result).toBe(false);
        });

        test('应该正确保存白板', async () => {
            boardManager.currentBoardId = 'board-1';
            mockHttp.put.mockResolvedValueOnce({ success: true });
            
            const result = await boardManager.saveCurrentBoard();
            
            expect(result).toBe(true);
            expect(mockHttp.put).toHaveBeenCalledWith('/boards/board-1', expect.any(Object));
        });

        test('正在保存时应该跳过', async () => {
            boardManager.currentBoardId = 'board-1';
            boardManager.isSaving = true;
            
            const result = await boardManager.saveCurrentBoard();
            
            expect(result).toBe(false);
            expect(mockHttp.put).not.toHaveBeenCalled();
        });

        test('白板不存在时应该清除当前白板状态', async () => {
            boardManager.currentBoardId = 'deleted-board';
            mockHttp.put.mockRejectedValueOnce(new Error('白板不存在'));
            
            const result = await boardManager.saveCurrentBoard();
            
            expect(result).toBe(false);
            expect(boardManager.currentBoardId).toBeNull();
        });

        test('保存失败时应该增加失败计数', async () => {
            boardManager.currentBoardId = 'board-1';
            mockHttp.put.mockRejectedValueOnce(new Error('Network error'));
            
            await boardManager.saveCurrentBoard();
            
            expect(boardManager.saveFailCount).toBe(1);
        });

        test('连续失败应该触发离线模式', async () => {
            boardManager.currentBoardId = 'board-1';
            boardManager.saveFailCount = 1;
            mockHttp.put.mockRejectedValueOnce(new Error('Network error'));
            
            await boardManager.saveCurrentBoard();
            
            expect(boardManager.isOfflineMode).toBe(true);
            expect(offlineModeCallback).toHaveBeenCalledWith(true);
        });

        test('保存成功后应该重置离线状态', async () => {
            boardManager.currentBoardId = 'board-1';
            boardManager.isOfflineMode = true;
            mockHttp.put.mockResolvedValueOnce({ success: true });
            
            await boardManager.saveCurrentBoard();
            
            expect(boardManager.isOfflineMode).toBe(false);
            expect(offlineModeCallback).toHaveBeenCalledWith(false);
        });
    });

    describe('loadBoard', () => {
        test('应该正确加载白板', async () => {
            const mockBoard = {
                id: 'board-1',
                title: '测试白板',
                data: { cards: [], connections: [], groups: [] }
            };
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: { board: mockBoard }
            });
            
            const result = await boardManager.loadBoard('board-1');
            
            expect(result).toBe(true);
            expect(boardManager.currentBoardId).toBe('board-1');
            expect(importDataCallback).toHaveBeenCalled();
            expect(showToastCallback).toHaveBeenCalledWith('✅ 已加载: 测试白板');
        });

        test('静默加载时不显示提示', async () => {
            const mockBoard = {
                id: 'board-1',
                title: '测试白板',
                data: { cards: [], connections: [], groups: [] }
            };
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: { board: mockBoard }
            });
            
            await boardManager.loadBoard('board-1', { silent: true });
            
            expect(showToastCallback).not.toHaveBeenCalled();
        });

        test('加载失败时应该显示错误提示', async () => {
            mockHttp.get.mockRejectedValueOnce(new Error('Not found'));
            
            const result = await boardManager.loadBoard('invalid-id');
            
            expect(result).toBe(false);
            expect(showToastCallback).toHaveBeenCalledWith('❌ 加载白板失败');
        });
    });

    describe('deleteBoard', () => {
        test('应该正确删除白板', async () => {
            mockHttp.delete.mockResolvedValueOnce({ success: true });
            mockHttp.get.mockResolvedValueOnce({ success: true, data: { boards: [] } });
            
            const result = await boardManager.deleteBoard('board-1', '测试白板');
            
            expect(result).toBe(true);
            expect(showToastCallback).toHaveBeenCalledWith('✅ 白板已删除');
        });

        test('删除当前白板时应该清除状态', async () => {
            boardManager.currentBoardId = 'board-1';
            mockHttp.delete.mockResolvedValueOnce({ success: true });
            mockHttp.get.mockResolvedValueOnce({ success: true, data: { boards: [] } });
            
            await boardManager.deleteBoard('board-1', '测试白板');
            
            expect(boardManager.currentBoardId).toBeNull();
            expect(clearCanvasCallback).toHaveBeenCalled();
        });

        test('删除失败时应该恢复 currentBoardId', async () => {
            boardManager.currentBoardId = 'board-1';
            mockHttp.delete.mockRejectedValueOnce(new Error('Server error'));
            
            await boardManager.deleteBoard('board-1', '测试白板');
            
            expect(boardManager.currentBoardId).toBe('board-1');
        });
    });

    describe('renameBoard', () => {
        test('应该正确重命名白板', async () => {
            mockHttp.put.mockResolvedValueOnce({ success: true });
            mockHttp.get.mockResolvedValueOnce({ success: true, data: { boards: [] } });
            
            const result = await boardManager.renameBoard('board-1', '新名称');
            
            expect(result).toBe(true);
            expect(showToastCallback).toHaveBeenCalledWith('✅ 重命名成功');
        });

        test('重命名失败时应该显示错误提示', async () => {
            mockHttp.put.mockRejectedValueOnce(new Error('Server error'));
            
            const result = await boardManager.renameBoard('board-1', '新名称');
            
            expect(result).toBe(false);
            expect(showToastCallback).toHaveBeenCalledWith('❌ 重命名失败');
        });
    });

    describe('duplicateBoard', () => {
        test('应该正确复制白板', async () => {
            const originalBoard = {
                id: 'board-1',
                title: '原白板',
                data: { cards: [] }
            };
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: { board: originalBoard }
            });
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: { id: 'board-2' }
            });
            mockHttp.get.mockResolvedValueOnce({ success: true, data: { boards: [] } });
            
            const result = await boardManager.duplicateBoard('board-1');
            
            expect(result).toEqual({ id: 'board-2' });
            expect(mockHttp.post).toHaveBeenCalledWith('/boards', expect.objectContaining({
                title: '原白板 (副本)'
            }));
        });

        test('复制失败时应该返回 null', async () => {
            mockHttp.get.mockRejectedValueOnce(new Error('Not found'));
            
            const result = await boardManager.duplicateBoard('invalid-id');
            
            expect(result).toBeNull();
            expect(showToastCallback).toHaveBeenCalledWith('❌ 复制失败');
        });
    });

    describe('自动保存', () => {
        test('triggerAutoSave 应该设置定时器', () => {
            boardManager.currentBoardId = 'board-1';
            vi.useFakeTimers();
            
            boardManager.triggerAutoSave();
            
            expect(boardManager.autoSaveTimer).not.toBeNull();
            
            vi.useRealTimers();
        });

        test('无当前白板时不应该触发自动保存', () => {
            boardManager.triggerAutoSave();
            
            expect(boardManager.autoSaveTimer).toBeNull();
        });
    });

    describe('immediateSave', () => {
        test('无当前白板时应该创建新白板', async () => {
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: { board: { id: 'new-board' } }
            });
            
            await boardManager.immediateSave();
            
            expect(mockHttp.post).toHaveBeenCalled();
        });

        test('有当前白板时应该保存', async () => {
            boardManager.currentBoardId = 'board-1';
            mockHttp.put.mockResolvedValueOnce({ success: true });
            
            await boardManager.immediateSave();
            
            expect(mockHttp.put).toHaveBeenCalled();
        });
    });

    describe('本地存储', () => {
        test('应该正确保存和获取最后打开的白板 ID', () => {
            boardManager.saveLastOpenedBoardId('board-1');
            
            expect(boardManager.getLastOpenedBoardId()).toBe('board-1');
        });

        test('应该正确清除最后打开的白板 ID', () => {
            boardManager.saveLastOpenedBoardId('board-1');
            boardManager.clearLastOpenedBoardId();
            
            expect(boardManager.getLastOpenedBoardId()).toBeNull();
        });
    });

    describe('getter 方法', () => {
        test('getCurrentBoardId 应该返回当前白板 ID', () => {
            boardManager.currentBoardId = 'board-1';
            expect(boardManager.getCurrentBoardId()).toBe('board-1');
        });

        test('getUserBoards 应该返回用户白板列表', () => {
            boardManager.userBoards = [{ id: '1' }];
            expect(boardManager.getUserBoards()).toEqual([{ id: '1' }]);
        });
    });
});
