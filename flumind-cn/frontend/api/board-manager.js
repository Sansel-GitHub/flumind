/**
 * 模块名称：BoardManager
 * 职责：白板管理（创建、加载、保存、删除、自动保存）
 * 依赖：HttpClient
 * 
 * 使用方式：
 * const boardManager = new BoardManager(httpClient, options);
 * await boardManager.createBoard(data);
 */

class BoardManager {
    constructor(httpClient, options = {}) {
        this.http = httpClient;
        this.currentBoardId = null;
        this.userBoards = [];
        this.boardsLastLoaded = null;
        
        this.BOARDS_CACHE_DURATION = 5 * 60 * 1000;
        this.AUTO_SAVE_DELAY = 15000;
        this.MAX_SAVE_FAIL_BEFORE_SILENT = 2;
        
        this.autoSaveTimer = null;
        this.isSaving = false;
        this.saveFailCount = 0;
        this.isOfflineMode = false;
        this._offlineRetryCount = 0;
        
        this.onShowToast = options.onShowToast || null;
        this.onBoardChange = options.onBoardChange || null;
        this.onBoardsListUpdate = options.onBoardsListUpdate || null;
        this.onOfflineModeChange = options.onOfflineModeChange || null;
        this.getAppState = options.getAppState || null;
        this.importData = options.importData || null;
        this.clearCanvas = options.clearCanvas || null;
    }

    async loadUserBoards() {
        if (this.boardsLastLoaded && (Date.now() - this.boardsLastLoaded < this.BOARDS_CACHE_DURATION)) {
            console.log('[BoardManager] 使用缓存的白板列表');
            return this.userBoards || [];
        }

        try {
            const result = await this.http.get('/boards');
            
            if (result.success && result.data) {
                this.userBoards = result.data.boards || result.data;
                this.boardsLastLoaded = Date.now();
                if (this.onBoardsListUpdate) {
                    this.onBoardsListUpdate(this.userBoards);
                }
                return this.userBoards || [];
            }
        } catch (error) {
            console.error('[BoardManager] 加载白板列表失败:', error);
            this._showToast('❌ 加载白板列表失败');
        }
        return [];
    }

    async createBoard(options = {}) {
        const { title = '未命名白板', data = null, isAIBoard = false, useCurrentContent = false } = options;
        
        let boardData;
        if (useCurrentContent && this.getAppState) {
            this._showToast('⏳ 正在保存到新白板...');
            const exportedData = this.getAppState();
            if (exportedData) {
                const rawData = exportedData.data || exportedData;
                boardData = {
                    cards: rawData.cards || [],
                    connections: rawData.connections || [],
                    groups: rawData.cardGroups || rawData.groups || [],
                    viewport: rawData.canvas || rawData.viewport || { x: 0, y: 0, zoom: 1 },
                    cardIdCounter: rawData.cardIdCounter,
                    connIdCounter: rawData.connIdCounter,
                    groupIdCounter: rawData.groupIdCounter
                };
            }
        } else {
            if (this.clearCanvas) {
                this.clearCanvas();
            }
            boardData = data || {
                cards: [],
                connections: [],
                groups: [],
                viewport: { x: 0, y: 0, zoom: 1 }
            };
        }

        if (!useCurrentContent) {
            this._showToast('⏳ 正在创建白板...');
        }

        try {
            const payload = { title, data: boardData };
            if (isAIBoard) {
                payload.isAIBoard = true;
            }
            
            const result = await this.http.post('/boards', payload);

            if (result.success && result.data) {
                const board = result.data.board || result.data;
                this.currentBoardId = board.id;
                this.saveLastOpenedBoardId(board.id);
                
                this.boardsLastLoaded = null;
                this.loadUserBoards();
                
                this._showToast(useCurrentContent ? '✅ 已保存到新白板' : (isAIBoard ? '✅ AI 画板已创建' : '✅ 新白板已创建'));
                
                if (this.onBoardChange) {
                    this.onBoardChange(board);
                }
                
                return board;
            }
        } catch (error) {
            console.error('[BoardManager] 创建白板失败:', error);
            this._showToast('❌ 创建白板失败');
        }
        return null;
    }

    async saveCurrentBoard() {
        if (!this.currentBoardId) {
            console.log('[BoardManager] 无法保存：无当前白板');
            return false;
        }

        if (this.isSaving) {
            console.log('[BoardManager] 正在保存中，跳过');
            return false;
        }

        this.isSaving = true;

        try {
            const exportedData = this.getAppState ? this.getAppState() : null;
            
            if (!exportedData) {
                console.warn('[BoardManager] exportData 返回空，跳过本次保存');
                return false;
            }

            const rawData = exportedData.data || exportedData;
            const boardData = {
                cards: rawData.cards || [],
                connections: rawData.connections || [],
                groups: rawData.cardGroups || rawData.groups || [],
                viewport: rawData.canvas || rawData.viewport || { x: 0, y: 0, zoom: 1 },
                cardIdCounter: rawData.cardIdCounter,
                connIdCounter: rawData.connIdCounter,
                groupIdCounter: rawData.groupIdCounter
            };

            const result = await this.http.put(`/boards/${this.currentBoardId}`, {
                data: boardData
            });

            if (result.success) {
                console.log('[BoardManager] 白板保存成功');
                
                this.saveFailCount = 0;
                if (this.isOfflineMode) {
                    this.isOfflineMode = false;
                    if (this.onOfflineModeChange) {
                        this.onOfflineModeChange(false);
                    }
                    this._showToast('✅ 已重新连接，数据已同步');
                }

                return true;
            }
        } catch (error) {
            console.error('[BoardManager] 保存白板失败:', error);

            if (error.message && error.message.includes('不存在')) {
                console.warn('[BoardManager] 白板已被删除，清除当前白板状态');
                this.currentBoardId = null;
                if (this.autoSaveTimer) {
                    clearTimeout(this.autoSaveTimer);
                    this.autoSaveTimer = null;
                }
                return false;
            }

            this.saveFailCount++;

            if (this.saveFailCount >= this.MAX_SAVE_FAIL_BEFORE_SILENT) {
                if (!this.isOfflineMode) {
                    this.isOfflineMode = true;
                    if (this.onOfflineModeChange) {
                        this.onOfflineModeChange(true);
                    }
                }
            } else {
                this._showToast('❌ 保存失败，请稍后重试');
            }

            return false;
        } finally {
            this.isSaving = false;
        }
    }

    async loadBoard(boardId, options = {}) {
        try {
            const result = await this.http.get(`/boards/${boardId}`);
            
            if (result.success && result.data) {
                const board = result.data.board || result.data;
                
                if (this.importData) {
                    const importData = {
                        ...board.data,
                        cardGroups: board.data.groups || board.data.cardGroups || [],
                        canvas: board.data.viewport || board.data.canvas || { scale: 1, offsetX: 0, offsetY: 0 }
                    };
                    this.importData(importData);
                }
                
                this.currentBoardId = boardId;
                this.saveLastOpenedBoardId(boardId);
                
                if (!options.silent) {
                    this._showToast(`✅ 已加载: ${board.title}`);
                }
                
                if (this.onBoardChange) {
                    this.onBoardChange(board);
                }
                
                return true;
            }
        } catch (error) {
            console.error('[BoardManager] 加载白板失败:', error);
            this._showToast('❌ 加载白板失败');
        }
        return false;
    }

    async deleteBoard(boardId, title) {
        const isDeletingCurrent = (this.currentBoardId === boardId);
        if (isDeletingCurrent) {
            if (this.autoSaveTimer) {
                clearTimeout(this.autoSaveTimer);
                this.autoSaveTimer = null;
            }
            this.currentBoardId = null;
            this.clearLastOpenedBoardId();
        }

        try {
            const result = await this.http.delete(`/boards/${boardId}`);
            
            if (result.success) {
                if (isDeletingCurrent && this.clearCanvas) {
                    this.clearCanvas();
                }
                
                this.boardsLastLoaded = null;
                await this.loadUserBoards();
                
                this._showToast('✅ 白板已删除');
                return true;
            }
        } catch (error) {
            console.error('[BoardManager] 删除白板失败:', error);
            if (isDeletingCurrent) {
                this.currentBoardId = boardId;
            }
            this._showToast('❌ 删除失败');
        }
        return false;
    }

    async renameBoard(boardId, newTitle) {
        try {
            const result = await this.http.put(`/boards/${boardId}`, { title: newTitle });
            
            if (result.success) {
                this.boardsLastLoaded = null;
                await this.loadUserBoards();
                this._showToast('✅ 重命名成功');
                return true;
            }
        } catch (error) {
            console.error('[BoardManager] 重命名失败:', error);
            this._showToast('❌ 重命名失败');
        }
        return false;
    }

    async duplicateBoard(boardId) {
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
                    await this.loadUserBoards();
                    this._showToast('✅ 白板已复制');
                    return copyResult.data;
                }
            }
        } catch (error) {
            console.error('[BoardManager] 复制白板失败:', error);
            this._showToast('❌ 复制失败');
        }
        return null;
    }

    triggerAutoSave() {
        if (!this.currentBoardId) return;

        if (this.autoSaveTimer) {
            clearTimeout(this.autoSaveTimer);
        }

        this.autoSaveTimer = setTimeout(() => {
            this.performAutoSave();
        }, this.AUTO_SAVE_DELAY);
    }

    async performAutoSave() {
        if (!this.currentBoardId || this.isSaving) return;
        
        if (this.isOfflineMode) {
            this._offlineRetryCount++;
            if (this._offlineRetryCount % 5 !== 0) return;
        }

        console.log('[BoardManager] 执行自动保存...');
        const success = await this.saveCurrentBoard();
        
        if (success) {
            this._offlineRetryCount = 0;
            console.log('[BoardManager] 自动保存成功');
        }
    }

    async immediateSave(showFireworks = true) {
        if (this.autoSaveTimer) {
            clearTimeout(this.autoSaveTimer);
            this.autoSaveTimer = null;
        }

        if (!this.currentBoardId) {
            const newBoard = await this.createBoard({ useCurrentContent: true });
            if (!newBoard) return;
            return;
        }

        await this.saveCurrentBoard();
    }

    saveLastOpenedBoardId(boardId) {
        if (window.localStorage) {
            window.localStorage.setItem('lastOpenedBoardId', boardId);
        }
    }

    getLastOpenedBoardId() {
        if (window.localStorage) {
            return window.localStorage.getItem('lastOpenedBoardId');
        }
        return null;
    }

    clearLastOpenedBoardId() {
        if (window.localStorage) {
            window.localStorage.removeItem('lastOpenedBoardId');
        }
    }

    getCurrentBoardId() {
        return this.currentBoardId;
    }

    getUserBoards() {
        return this.userBoards;
    }

    _showToast(message) {
        if (this.onShowToast) {
            this.onShowToast(message);
        }
    }
}

export { BoardManager };

console.log('[BoardManager] 模块已加载');
