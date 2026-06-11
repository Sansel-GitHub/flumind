/**
 * BoardService 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BoardService } from '../../services/board.service.js';
import { Events } from '../../core/event-bus.js';
import { EventBus } from '../../core/event-bus.js';

describe('BoardService', () => {
    let boardService;
    let mockHttp;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        
        mockHttp = {
            get: vi.fn(),
            post: vi.fn(),
            put: vi.fn(),
            delete: vi.fn()
        };
        
        localStorage.clear();
        
        boardService = new BoardService({
            http: mockHttp,
            eventBus,
            getData: () => ({ cards: [], connections: [] })
        });
    });

    afterEach(async () => {
        await boardService.destroy();
    });

    describe('基本功能', () => {
        it('应该正确创建实例', () => {
            expect(boardService).toBeInstanceOf(BoardService);
            expect(boardService.currentBoardId).toBeNull();
        });

        it('getCurrentBoardId 应该返回当前白板 ID', () => {
            expect(boardService.getCurrentBoardId()).toBeNull();
            
            boardService.currentBoardId = 'board-1';
            expect(boardService.getCurrentBoardId()).toBe('board-1');
        });

        it('getUserBoards 应该返回用户白板列表', () => {
            expect(boardService.getUserBoards()).toEqual([]);
            
            boardService.userBoards = [{ id: '1', title: 'Test' }];
            expect(boardService.getUserBoards()).toHaveLength(1);
        });
    });

    describe('创建白板', () => {
        it('create 应该成功创建白板', async () => {
            mockHttp.post.mockResolvedValue({
                success: true,
                data: { board: { id: 'board-1', title: '新白板' } }
            });
            
            const result = await boardService.create({ title: '新白板' });
            
            expect(result.success).toBe(true);
            expect(result.board.title).toBe('新白板');
            expect(boardService.currentBoardId).toBe('board-1');
        });

        it('create 应该发布 BOARD_CREATED 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.BOARD_CREATED, callback);
            
            mockHttp.post.mockResolvedValue({
                success: true,
                data: { board: { id: 'board-1', title: '新白板' } }
            });
            
            await boardService.create({ title: '新白板' });
            
            expect(callback).toHaveBeenCalledWith({
                board: expect.objectContaining({ id: 'board-1' })
            });
        });

        it('create 应该保存最后打开的白板 ID', async () => {
            mockHttp.post.mockResolvedValue({
                success: true,
                data: { board: { id: 'board-1', title: '新白板' } }
            });
            
            await boardService.create({ title: '新白板' });
            
            expect(localStorage.getItem('lastOpenedBoardId')).toBe('board-1');
        });
    });

    describe('加载白板', () => {
        it('load 应该成功加载白板', async () => {
            mockHttp.get.mockResolvedValue({
                success: true,
                data: { board: { id: 'board-1', title: '测试白板', data: {} } }
            });
            
            const result = await boardService.load('board-1');
            
            expect(result.success).toBe(true);
            expect(result.board.title).toBe('测试白板');
            expect(boardService.currentBoardId).toBe('board-1');
        });

        it('load 应该发布 BOARD_LOADED 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.BOARD_LOADED, callback);
            
            mockHttp.get.mockResolvedValue({
                success: true,
                data: { board: { id: 'board-1', title: '测试白板' } }
            });
            
            await boardService.load('board-1');
            
            expect(callback).toHaveBeenCalled();
        });

        it('load 应该处理加载失败', async () => {
            mockHttp.get.mockRejectedValue(new Error('网络错误'));
            
            const result = await boardService.load('board-1');
            
            expect(result.success).toBe(false);
        });
    });

    describe('保存白板', () => {
        it('save 应该成功保存白板', async () => {
            boardService.currentBoardId = 'board-1';
            mockHttp.put.mockResolvedValue({ success: true });
            
            const result = await boardService.save('board-1', { cards: [] });
            
            expect(result.success).toBe(true);
        });

        it('save 应该发布 BOARD_SAVED 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.BOARD_SAVED, callback);
            
            boardService.currentBoardId = 'board-1';
            mockHttp.put.mockResolvedValue({ success: true });
            
            await boardService.save('board-1', { cards: [] });
            
            expect(callback).toHaveBeenCalled();
        });

        it('save 无当前白板时应该失败', async () => {
            boardService.currentBoardId = null;
            
            const result = await boardService.save();
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('无当前白板');
        });

        it('save 正在保存时应该跳过', async () => {
            boardService.currentBoardId = 'board-1';
            boardService.isSaving = true;
            
            const result = await boardService.save('board-1', { cards: [] });
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('正在保存中');
        });
    });

    describe('删除白板', () => {
        it('delete 应该成功删除白板', async () => {
            boardService.currentBoardId = 'board-1';
            mockHttp.delete.mockResolvedValue({ success: true });
            
            const result = await boardService.delete('board-1');
            
            expect(result.success).toBe(true);
            expect(boardService.currentBoardId).toBeNull();
        });

        it('delete 应该发布 BOARD_DELETED 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.BOARD_DELETED, callback);
            
            mockHttp.delete.mockResolvedValue({ success: true });
            
            await boardService.delete('board-1');
            
            expect(callback).toHaveBeenCalledWith({ boardId: 'board-1' });
        });

        it('delete 应该清除最后打开的白板 ID', async () => {
            boardService.currentBoardId = 'board-1';
            localStorage.setItem('lastOpenedBoardId', 'board-1');
            
            mockHttp.delete.mockResolvedValue({ success: true });
            
            await boardService.delete('board-1');
            
            expect(localStorage.getItem('lastOpenedBoardId')).toBeNull();
        });
    });

    describe('白板列表', () => {
        it('list 应该返回白板列表', async () => {
            mockHttp.get.mockResolvedValue({
                success: true,
                data: { boards: [{ id: '1' }, { id: '2' }] }
            });
            
            const result = await boardService.list();
            
            expect(result.success).toBe(true);
            expect(result.boards).toHaveLength(2);
        });

        it('list 应该使用缓存', async () => {
            mockHttp.get.mockResolvedValue({
                success: true,
                data: { boards: [{ id: '1' }] }
            });
            
            await boardService.list();
            await boardService.list();
            
            expect(mockHttp.get).toHaveBeenCalledTimes(1);
        });
    });

    describe('重命名', () => {
        it('rename 应该成功重命名', async () => {
            mockHttp.put.mockResolvedValue({ success: true });
            
            const result = await boardService.rename('board-1', '新标题');
            
            expect(result.success).toBe(true);
        });
    });

    describe('复制白板', () => {
        it('duplicate 应该成功复制白板', async () => {
            mockHttp.get.mockResolvedValue({
                success: true,
                data: { board: { id: 'board-1', title: '原白板', data: {} } }
            });
            
            mockHttp.post.mockResolvedValue({
                success: true,
                data: { id: 'board-2', title: '原白板 (副本)' }
            });
            
            const result = await boardService.duplicate('board-1');
            
            expect(result.success).toBe(true);
        });
    });

    describe('自动保存', () => {
        it('triggerAutoSave 应该设置定时器', () => {
            boardService.currentBoardId = 'board-1';
            
            boardService.triggerAutoSave();
            
            expect(boardService.autoSaveTimer).not.toBeNull();
        });

        it('immediateSave 应该立即保存', async () => {
            boardService.currentBoardId = 'board-1';
            mockHttp.put.mockResolvedValue({ success: true });
            
            const result = await boardService.immediateSave();
            
            expect(result.success).toBe(true);
        });

        it('immediateSave 应该清除自动保存定时器', async () => {
            boardService.currentBoardId = 'board-1';
            boardService.autoSaveTimer = setTimeout(() => {}, 1000);
            mockHttp.put.mockResolvedValue({ success: true });
            
            await boardService.immediateSave();
            
            expect(boardService.autoSaveTimer).toBeNull();
        });
    });

    describe('离线模式', () => {
        it('多次保存失败应该进入离线模式', async () => {
            boardService.currentBoardId = 'board-1';
            mockHttp.put.mockRejectedValue(new Error('网络错误'));
            
            await boardService.save('board-1', {});
            await boardService.save('board-1', {});
            
            expect(boardService.isOfflineMode).toBe(true);
        });

        it('离线模式恢复后应该发布事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.OFFLINE_MODE_CHANGED, callback);
            
            boardService.currentBoardId = 'board-1';
            boardService.isOfflineMode = true;
            mockHttp.put.mockResolvedValue({ success: true });
            
            await boardService.save('board-1', {});
            
            expect(callback).toHaveBeenCalledWith({ isOffline: false });
        });
    });

    describe('销毁', () => {
        it('destroy 应该清理资源', async () => {
            boardService.currentBoardId = 'board-1';
            boardService.userBoards = [{ id: '1' }];
            boardService.autoSaveTimer = setTimeout(() => {}, 1000);
            
            await boardService.destroy();
            
            expect(boardService.currentBoardId).toBeNull();
            expect(boardService.userBoards).toEqual([]);
            expect(boardService.autoSaveTimer).toBeNull();
        });
    });
});
