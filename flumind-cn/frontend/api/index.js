/**
 * 模块名称：APIManager
 */

import { HttpClient } from './http-client.js';
import { Auth } from './auth.js';
import { BoardManager } from './board-manager.js';
import { ShareManager } from './share-manager.js';
import { UIManager } from './ui-manager.js';
import { ServiceLocator } from '../core/service-locator.js';

class APIManager {
    constructor(deps = {}) {
        this._deps = deps;
        this._app = deps.app || null;
        
        this.http = deps.http || new HttpClient();
        this.auth = null;
        this.boards = null;
        this.share = null;
        this.ui = null;
        
        this._initializeModules();
    }
    
    get app() {
        if (this._app) return this._app;
        return ServiceLocator.has('board') ? ServiceLocator.get('board') : null;
    }
    
    set app(value) {
        this._app = value;
    }

    _initializeModules() {
        this.ui = new UIManager({
            onShowToast: (message) => this.showToast(message),
            onGetStorageStats: () => this.getStorageStats()
        });

        this.auth = new Auth(this.http, {
            onShowToast: (message) => this.showToast(message),
            onAuthStateChange: (user) => this._handleAuthStateChange(user)
        });

        this.boards = new BoardManager(this.http, {
            onShowToast: (message) => this.showToast(message),
            onBoardsListUpdate: (boards) => this._handleBoardsListUpdate(boards),
            onOfflineModeChange: (isOffline) => this._handleOfflineModeChange(isOffline),
            getAppState: () => {
                const app = this.app;
                return app ? app.exportData() : null;
            },
            importData: (data) => {
                const app = this.app;
                if (app && app.importData) {
                    app.importData(data);
                    if (app.currentBoard) {
                        app.currentBoardId = this.boards.currentBoardId;
                    }
                    if (app.updateAIButtonVisibility) {
                        app.updateAIButtonVisibility();
                    }
                }
            },
            clearCanvas: () => {
                const app = this.app;
                if (app && typeof app.clearCanvas === 'function') {
                    app.clearCanvas();
                }
            },
            onBoardChange: (board) => {
                const app = this.app;
                if (app) {
                    app.currentBoard = board;
                    app.currentBoardId = this.boards.currentBoardId;
                    if (app.updateAIButtonVisibility) {
                        app.updateAIButtonVisibility();
                    }
                    document.title = `${board.title} | Flumind`;
                }
            }
        });

        this.share = new ShareManager(this.http, {
            onShowToast: (message) => this.showToast(message),
            onLoadSharedBoard: (data, board) => this._handleLoadSharedBoard(data, board),
            getCurrentBoardId: () => this.boards?.currentBoardId
        });
    }

    async _handleAuthStateChange(user) {
        if (user) {
            this.ui.updateUIForLoggedInUser(user);
            await this.boards.loadUserBoards();
        } else {
            this.ui.updateUIForLoggedOutUser();
        }
    }

    _handleBoardsListUpdate(boards) {
        this.ui.renderBoardsList(boards, this.boards.currentBoardId);
    }

    _handleOfflineModeChange(isOffline) {
        if (isOffline) {
            this.ui.showOfflineIndicator(() => this.boards.saveCurrentBoard());
        } else {
            this.ui.hideOfflineIndicator();
        }
    }

    _handleLoadSharedBoard(data, board) {
        console.log('[APIManager] 加载分享白板:', board.title);
    }

    showToast(message, duration = 3000) {
        const existingToast = document.getElementById('toast');
        if (existingToast) {
            existingToast.remove();
        }

        const toast = document.createElement('div');
        toast.id = 'toast';
        toast.className = 'toast';
        toast.textContent = message;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.animation = 'fadeOut 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, duration);
    }

    async initialize() {
        console.log('[APIManager] 初始化...');
        
        const user = await this.auth.checkSession();
        if (user) {
            await this._handleAuthStateChange(user);
        }

        const shareToken = this.share.checkShareToken();
        if (shareToken) {
            await this.share.loadSharedBoard(shareToken);
        }

        console.log('[APIManager] 初始化完成');
        return this;
    }

    get currentUser() {
        return this.auth?.currentUser;
    }

    get currentBoardId() {
        return this.boards?.currentBoardId;
    }

    get isShareMode() {
        return this.share?.isShareMode;
    }

    async saveCurrentBoard() {
        return this.boards?.saveCurrentBoard() || false;
    }

    async loadBoard(boardId, options = {}) {
        return this.boards?.loadBoard(boardId, options) || false;
    }

    async createBoard(data) {
        return this.boards?.createBoard(data) || null;
    }

    async deleteBoard(boardId, title) {
        return this.boards?.deleteBoard(boardId, title) || false;
    }
}

const apiManager = new APIManager();

export { APIManager, apiManager, HttpClient, Auth, BoardManager, ShareManager, UIManager };

console.log('[APIManager] 模块已加载');
