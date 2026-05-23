/**
 * 模块名称：BoardService
 * 职责：白板管理服务 - 创建、加载、保存、删除、自动保存
 * 
 * 使用方式：
 * import { BoardService } from './services/board.service.js';
 * 
 * const boardService = new BoardService({ http, eventBus });
 * await boardService.create({ title: '新白板' });
 * await boardService.save(id, data);
 */

import { CRUDService } from './interfaces.js';
import { Events } from '../core/event-bus.js';

export class BoardService extends CRUDService {
    constructor(deps = {}) {
        super(deps);
        this.currentBoardId = null;
        this.userBoards = [];
        this.boardsLastLoaded = null;
        
        this.BOARDS_CACHE_DURATION = deps.boardsCacheDuration || 5 * 60 * 1000;
        this.AUTO_SAVE_DELAY = deps.autoSaveDelay || 15000;
        this.MAX_SAVE_FAIL_BEFORE_SILENT = deps.maxSaveFailBeforeSilent || 2;
        
        this.autoSaveTimer = null;
        this.isSaving = false;
        this.saveFailCount = 0;
        this.isOfflineMode = false;
        this._offlineRetryCount = 0;
        
        this._getData = deps.getData || null;
        this._setData = deps.setData || null;
    }

    async create(data = {}) {
        const { title = '未命名白板', boardData = null } = data;
        
        try {
            const payload = { title, data: boardData || this._getDefaultData() };
            
            const result = await this.http.post('/boards', payload);
            
            if (result.success && result.data) {
                const board = result.data.board || result.data;
                this.currentBoardId = board.id;
                this._saveLastOpenedBoardId(board.id);
                
                this.boardsLastLoaded = null;
                
                this._emitBoardCreated(board);
                
                return { success: true, board };
            }
            return { success: false, error: '创建失败' };
        } catch (error) {
            console.error('[BoardService] 创建白板失败:', error);
            return { success: false, error: error.message };
        }
    }

    async read(id) {
        return this.load(id);
    }

    async update(id, data) {
        return this.save(id, data);
    }

    async delete(id) {
        const isDeletingCurrent = (this.currentBoardId === id);
        
        if (isDeletingCurrent) {
            this._stopAutoSave();
            this.currentBoardId = null;
            this._clearLastOpenedBoardId();
        }

        try {
            const result = await this.http.delete(`/boards/${id}`);
            
            if (result.success) {
                this.boardsLastLoaded = null;
                this._emitBoardDeleted(id);
                return { success: true };
            }
            return { success: false, error: '删除失败' };
        } catch (error) {
            console.error('[BoardService] 删除白板失败:', error);
            return { success: false, error: error.message };
        }
    }

    async list(options = {}) {
        if (this.boardsLastLoaded && (Date.now() - this.boardsLastLoaded < this.BOARDS_CACHE_DURATION)) {
            return { success: true, boards: this.userBoards };
        }

        try {
            const result = await this.http.get('/boards');
            
            if (result.success && result.data) {
                this.userBoards = result.data.boards || result.data;
                this.boardsLastLoaded = Date.now();
                this._emitBoardsListUpdated(this.userBoards);
                return { success: true, boards: this.userBoards };
            }
        } catch (error) {
            console.error('[BoardService] 加载白板列表失败:', error);
            return { success: false, error: error.message };
        }
        return { success: false, boards: [] };
    }

    async load(boardId, options = {}) {
        try {
            const result = await this.http.get(`/boards/${boardId}`);
            
            if (result.success && result.data) {
                const board = result.data.board || result.data;
                
                this.currentBoardId = boardId;
                this._saveLastOpenedBoardId(boardId);
                
                this._emitBoardLoaded(board);
                
                return { success: true, board };
            }
        } catch (error) {
            console.error('[BoardService] 加载白板失败:', error);
            return { success: false, error: error.message };
        }
        return { success: false };
    }

    async save(boardId, data) {
        if (!boardId) {
            boardId = this.currentBoardId;
        }
        
        if (!boardId) {
            return { success: false, error: '无当前白板' };
        }

        if (this.isSaving) {
            return { success: false, error: '正在保存中' };
        }

        this.isSaving = true;

        try {
            const boardData = data || (this._getData ? this._getData() : null);
            
            if (!boardData) {
                this.isSaving = false;
                return { success: false, error: '无数据' };
            }

            const result = await this.http.put(`/boards/${boardId}`, {
                data: boardData
            });

            if (result.success) {
                this.saveFailCount = 0;
                
                if (this.isOfflineMode) {
                    this.isOfflineMode = false;
                    this._emitOfflineModeChanged(false);
                }
                
                this._emitBoardSaved(boardId, boardData);
                
                this.isSaving = false;
                return { success: true };
            }
        } catch (error) {
            console.error('[BoardService] 保存白板失败:', error);

            if (error.message && error.message.includes('不存在')) {
                this.currentBoardId = null;
                this._stopAutoSave();
                this.isSaving = false;
                return { success: false, error: '白板不存在' };
            }

            this.saveFailCount++;

            if (this.saveFailCount >= this.MAX_SAVE_FAIL_BEFORE_SILENT) {
                if (!this.isOfflineMode) {
                    this.isOfflineMode = true;
                    this._emitOfflineModeChanged(true);
                }
            }

            this.isSaving = false;
            return { success: false, error: error.message };
        }
        
        this.isSaving = false;
        return { success: false, error: '保存失败' };
    }

    async rename(boardId, newTitle) {
        try {
            const result = await this.http.put(`/boards/${boardId}`, { title: newTitle });
            
            if (result.success) {
                this.boardsLastLoaded = null;
                return { success: true };
            }
        } catch (error) {
            console.error('[BoardService] 重命名失败:', error);
            return { success: false, error: error.message };
        }
        return { success: false };
    }

    async duplicate(boardId) {
        try {
            const result = await this.http.get(`/boards/${boardId}`);
            
            if (result.success && result.data && result.data.board) {
                const originalBoard = result.data.board;
                
                const copyResult = await this.http.post('/boards', {
                    title: `${originalBoard.title} (副本)`,
                    data: originalBoard.data
                });

                if (copyResult.success) {
                    this.boardsLastLoaded = null;
                    return { success: true, board: copyResult.data };
                }
            }
        } catch (error) {
            console.error('[BoardService] 复制白板失败:', error);
            return { success: false, error: error.message };
        }
        return { success: false };
    }

    triggerAutoSave() {
        if (!this.currentBoardId) return;

        this._stopAutoSave();

        this.autoSaveTimer = setTimeout(() => {
            this._performAutoSave();
        }, this.AUTO_SAVE_DELAY);
    }

    async _performAutoSave() {
        if (!this.currentBoardId || this.isSaving) return;
        
        if (this.isOfflineMode) {
            this._offlineRetryCount++;
            if (this._offlineRetryCount % 5 !== 0) return;
        }

        const result = await this.save(this.currentBoardId);
        
        if (result.success) {
            this._offlineRetryCount = 0;
        }
    }

    async immediateSave() {
        this._stopAutoSave();
        return await this.save(this.currentBoardId);
    }

    getCurrentBoardId() {
        return this.currentBoardId;
    }

    getUserBoards() {
        return this.userBoards;
    }

    getLastOpenedBoardId() {
        if (typeof localStorage === 'undefined') return null;
        return localStorage.getItem('lastOpenedBoardId');
    }

    _saveLastOpenedBoardId(boardId) {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem('lastOpenedBoardId', boardId);
    }

    _clearLastOpenedBoardId() {
        if (typeof localStorage === 'undefined') return;
        localStorage.removeItem('lastOpenedBoardId');
    }

    _stopAutoSave() {
        if (this.autoSaveTimer) {
            clearTimeout(this.autoSaveTimer);
            this.autoSaveTimer = null;
        }
    }

    _getDefaultData() {
        return {
            cards: [],
            connections: [],
            groups: [],
            viewport: { x: 0, y: 0, zoom: 1 }
        };
    }

    _emitBoardCreated(board) {
        if (this.eventBus) {
            this.eventBus.emit(Events.BOARD_CREATED, { board });
        }
    }

    _emitBoardLoaded(board) {
        if (this.eventBus) {
            this.eventBus.emit(Events.BOARD_LOADED, { board });
        }
    }

    _emitBoardSaved(boardId, data) {
        if (this.eventBus) {
            this.eventBus.emit(Events.BOARD_SAVED, { boardId, data });
        }
    }

    _emitBoardDeleted(boardId) {
        if (this.eventBus) {
            this.eventBus.emit(Events.BOARD_DELETED, { boardId });
        }
    }

    _emitBoardsListUpdated(boards) {
        if (this.eventBus) {
            this.eventBus.emit('boards:listUpdated', { boards });
        }
    }

    _emitOfflineModeChanged(isOffline) {
        if (this.eventBus) {
            this.eventBus.emit(Events.OFFLINE_MODE_CHANGED, { isOffline });
        }
    }

    async destroy() {
        await super.destroy();
        this._stopAutoSave();
        this.userBoards = [];
        this.currentBoardId = null;
    }
}

export default BoardService;

console.log('[BoardService] 模块已加载');
