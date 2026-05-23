/**
 * Flumind 国内版 - API 客户端
 * 替代 supabase-integration.js，连接自建 Node.js 后端
 */

import { ServiceLocator } from './core/service-locator.js';
import { API_BASE_URL as CONFIG_API_BASE_URL } from './config/app.config.js';

(function() {
    'use strict';

    const API_BASE_URL = CONFIG_API_BASE_URL;
    
    console.log('[API] hostname:', window.location.hostname);
    console.log('[API] API_BASE_URL:', API_BASE_URL);
    
    // 全局状态
    let currentUser = null;
    let currentBoardId = null;
    let userBoards = [];
    let boardsLastLoaded = null;
    const BOARDS_CACHE_DURATION = 5 * 60 * 1000; // 5分钟缓存
    let autoSaveTimer = null;
    let isSaving = false;
    const AUTO_SAVE_DELAY = 15000; // 15秒自动保存延迟

    // 离线/保存失败状态管理
    let saveFailCount = 0;           // 连续保存失败次数
    let isOfflineMode = false;       // 是否进入离线静默模式
    const MAX_SAVE_FAIL_BEFORE_SILENT = 2; // 连续失败几次后进入静默模式
    let offlineIndicator = null;     // 离线状态指示器 DOM

    // ===== HTTP 请求工具 =====
    class HttpClient {
        constructor(baseURL) {
            this.baseURL = baseURL;
        }

        getToken() {
            return localStorage.getItem('auth_token');
        }

        setToken(token) {
            if (token) {
                localStorage.setItem('auth_token', token);
            } else {
                localStorage.removeItem('auth_token');
            }
        }

        async request(method, endpoint, data = null, options = {}) {
            const url = `${this.baseURL}${endpoint}`;
            const headers = {
                'Content-Type': 'application/json',
                ...options.headers
            };

            const token = this.getToken();
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }

            const config = {
                method,
                headers,
                ...options
            };

            if (data && method !== 'GET') {
                config.body = JSON.stringify(data);
            }

            try {
                const response = await fetch(url, config);
                
                // 检查响应的 Content-Type
                const contentType = response.headers.get('content-type');
                
                // 如果不是 JSON 响应（可能是 HTML 错误页面）
                if (!contentType || !contentType.includes('application/json')) {
                    const text = await response.text();
                    console.error(`[API] 非 JSON 响应 (${response.status}):`, text.substring(0, 200));
                    
                    // 如果是 502/504 网关错误，说明后端超时
                    if (response.status === 502 || response.status === 504) {
                        throw new Error('AI 请求超时，请稍后重试');
                    }
                    
                    throw new Error(`服务器错误 (${response.status})`);
                }
                
                const result = await response.json();

                if (!response.ok) {
                    // 处理错误响应
                    const errorMessage = typeof result.error === 'string' 
                        ? result.error 
                        : (result.error?.message || `HTTP ${response.status}`);
                    throw new Error(errorMessage);
                }

                return result;
            } catch (error) {
                console.error(`[API] ${method} ${endpoint} 失败:`, error);
                
                // 使用新的AI错误处理器处理AI相关错误
                if (endpoint.startsWith('/ai/')) {
                    throw error; // 让调用方使用AIErrorHandler处理
                }
                
                throw error;
            }
        }

        get(endpoint, options) {
            return this.request('GET', endpoint, null, options);
        }

        post(endpoint, data, options) {
            return this.request('POST', endpoint, data, options);
        }

        put(endpoint, data, options) {
            return this.request('PUT', endpoint, data, options);
        }

        delete(endpoint, options) {
            return this.request('DELETE', endpoint, null, options);
        }
    }

    const http = new HttpClient(API_BASE_URL);

    class APIManager {
        constructor(deps = {}) {
            this.currentUser = null;
            this.currentBoardId = null;
            this.isShareMode = false;
            this._deps = deps;
            this.initAuth();
            this.setupBlurAutoSave();
        }

        get board() {
            if (this._deps.board) return this._deps.board;
            if (ServiceLocator.has('board')) return ServiceLocator.get('board');
            return null;
        }

        setupBlurAutoSave() {
            window.addEventListener('blur', () => {
                if (currentUser && currentBoardId) {
                    const app = this.board;
                    if (!app || typeof app.exportData !== 'function') {
                        console.log('[AutoSave] app 未初始化，跳过失焦保存');
                        return;
                    }
                    console.log('[AutoSave] 页面失焦，触发自动保存');
                    this.immediateSave(false);
                }
            });

            document.addEventListener('visibilitychange', () => {
                if (document.hidden && currentUser && currentBoardId) {
                    const app = this.board;
                    if (!app || typeof app.exportData !== 'function') {
                        console.log('[AutoSave] app 未初始化，跳过隐藏保存');
                        return;
                    }
                    console.log('[AutoSave] 页面隐藏，触发自动保存');
                    this.immediateSave(false);
                }
            });
        }

        // 初始化认证
        async initAuth() {
            // 检查是否是分享链接访问
            const shareToken = this.checkShareToken();
            if (shareToken) {
                console.log('[API] 检测到分享链接 token:', shareToken);
                this.isShareMode = true;
                await this.loadSharedBoard(shareToken);
                return;
            }

            // 检查本地存储的 token
            const token = http.getToken();
            if (token) {
                try {
                    const result = await http.get('/auth/me');
                    if (result.success && result.data) {
                        // 后端返回 { user: {...} }，需要取 user 字段
                        const userData = result.data.user || result.data;
                        currentUser = userData;
                        this.currentUser = userData;
                        this.updateUIForLoggedInUser();
                        await this.loadUserBoards();
                        // 尝试恢复上次打开的白板
                        await this.checkAndRestoreBoard();
                    }
                } catch (error) {
                    console.log('[API] Token 无效，清除登录状态');
                    http.setToken(null);
                    this.updateUIForLoggedOutUser();
                }
            } else {
                this.updateUIForLoggedOutUser();
            }

            // 无论是否登录，都隐藏加载遮罩
            this.hideLoadingOverlay();
        }

        // 检查 URL 中是否有分享 token
        checkShareToken() {
            // 支持两种格式：
            // 1. 查询参数格式: ?token=xxx
            // 2. 路径格式: /share/xxx 或 /?token=xxx
            const urlParams = new URLSearchParams(window.location.search);
            const queryToken = urlParams.get('token');
            if (queryToken) return queryToken;
            
            // 检查路径格式 /share/xxx
            const pathMatch = window.location.pathname.match(/\/share\/([a-zA-Z0-9]+)/);
            if (pathMatch) return pathMatch[1];
            
            return null;
        }

        // 加载分享的白板（只读模式）
        async loadSharedBoard(token) {
            try {
                console.log('[API] 正在加载分享白板...');
                
                let retries = 0;
                const maxRetries = 30;
                
                while (!ServiceLocator.has('board') && retries < maxRetries) {
                    await new Promise(resolve => setTimeout(resolve, 100));
                    retries++;
                }
                
                if (!ServiceLocator.has('board')) {
                    this.hideLoadingOverlay();
                    this.showShareError('应用初始化超时，请刷新页面');
                    return;
                }

                const result = await http.get(`/share/${token}`);
                
                if (result.success && result.data) {
                    const board = result.data.board || result.data;
                    const app = this.board;
                    if (app && app.importData && board.data) {
                        const importData = {
                            ...board.data,
                            cardGroups: board.data.groups || board.data.cardGroups || [],
                            canvas: board.data.viewport || board.data.canvas || { scale: 1, offsetX: 0, offsetY: 0 }
                        };
                        console.log('[API] 导入分享数据:', importData);
                        app.importData(importData);
                        console.log('[API] 分享白板加载成功:', board.title);
                    } else {
                        console.error('[API] 分享白板数据为空或 app 未就绪');
                    }
                    
                    this.hideLoadingOverlay();
                    
                    setTimeout(() => {
                        if (app && app.fitView) {
                            console.log('[API] 执行自动适应视图 - loadSharedBoard');
                            app.fitView();
                        }
                    }, 300);
                    
                    // 等待 readOnlyMode 就绪后启用只读模式
                    const enableReadOnlyMode = () => {
                        const readOnlyMode = ServiceLocator.has('readOnlyMode') ? ServiceLocator.get('readOnlyMode') : null;
                        if (readOnlyMode) {
                            readOnlyMode.enable();
                            console.log('[API] 只读模式已启用');
                        } else {
                            setTimeout(enableReadOnlyMode, 100);
                        }
                    };
                    enableReadOnlyMode();
                    
                    document.title = `${board.title} - 只读模式 | Flumind`;
                }
            } catch (error) {
                console.error('[API] 加载分享白板失败:', error);
                this.hideLoadingOverlay();
                this.showShareError('无法加载分享白板: ' + error.message);
            }
        }

        showShareError(message) {
            const overlay = document.createElement('div');
            overlay.className = 'share-error-overlay';
            overlay.innerHTML = `
                <div class="share-error-content">
                    <h2>⚠️ 加载失败</h2>
                    <p>${message}</p>
                    <button onclick="window.location.href='/'">返回首页</button>
                </div>
            `;
            document.body.appendChild(overlay);
        }

        hideLoadingOverlay() {
            // 兼容两种选择器
            const overlay = document.querySelector('.loading-overlay') || document.getElementById('loading-overlay');
            if (overlay) {
                overlay.classList.add('fade-out');
                setTimeout(() => overlay.remove(), 300);
            }
        }

        // ===== 用户认证 =====
        async signInWithPassword(email, password) {
            try {
                const result = await http.post('/auth/login', { email, password });
                
                if (result.success && result.data) {
                    const token = result.data.accessToken || result.data.token;
                    http.setToken(token);
                    currentUser = result.data.user;
                    this.currentUser = result.data.user;
                    this.updateUIForLoggedInUser();
                    await this.loadUserBoards();
                    showToast('✅ 登录成功！');
                    this._emitAuthEvent('auth:signedIn', result.data.user);
                    this._connectWebSocket();
                    await this.checkAndRestoreBoard();
                    return { success: true, user: result.data.user };
                }
                return { success: false, error: '登录失败' };
            } catch (error) {
                console.error('[API] 登录失败:', error);
                return { success: false, error: error.message };
            }
        }

        async signUpWithPassword(email, password, referralCode = null) {
            try {
                const payload = { email, password };
                if (referralCode) {
                    payload.referralCode = referralCode;
                }
                const result = await http.post('/auth/register', payload);
                
                if (result.success && result.data) {
                    // 后端返回 accessToken
                    const token = result.data.accessToken || result.data.token;
                    http.setToken(token);
                    currentUser = result.data.user;
                    this.currentUser = result.data.user;
                    this.updateUIForLoggedInUser();
                    await this.loadUserBoards();
                    showToast('✅ 注册成功！');
                    this._emitAuthEvent('auth:signedIn', result.data.user);
                    this._connectWebSocket();
                    await this.checkAndRestoreBoard();
                    return { success: true, user: result.data.user };
                }
                return { success: false, error: '注册失败' };
            } catch (error) {
                console.error('[API] 注册失败:', error);
                return { success: false, error: error.message };
            }
        }

        async signOut() {
            try {
                await http.post('/auth/logout', {});
            } catch (error) {
                console.log('[API] 登出请求失败，但继续清理本地状态');
            }
            
            http.setToken(null);
            currentUser = null;
            this.currentUser = null;
            currentBoardId = null;
            this.currentBoardId = null;
            userBoards = [];
            boardsLastLoaded = null;
            
            // 【优化】使用 ServiceLocator 获取 clearCanvas 方法
            if (ServiceLocator.has('clearCanvas')) {
                console.log('[Logout] 清空画布');
                const clearCanvas = ServiceLocator.get('clearCanvas');
                if (typeof clearCanvas === 'function') clearCanvas();
            }
            
            this.updateUIForLoggedOutUser();
            showToast('👋 已登出');
            this.clearLastOpenedBoardId();
        }

        // ===== 白板管理 =====
        async loadUserBoards() {
            if (!currentUser) return [];

            // 检查缓存
            if (boardsLastLoaded && (Date.now() - boardsLastLoaded < BOARDS_CACHE_DURATION)) {
                console.log('[API] 使用缓存的白板列表');
                this.renderBoardsList();
                return userBoards || [];
            }

            try {
                const result = await http.get('/boards');
                console.log('[API] 获取白板列表响应:', result);
                
                if (result.success && result.data) {
                    // 后端返回 result.data.boards 或直接 result.data
                    userBoards = result.data.boards || result.data;
                    console.log('[API] 解析后的 userBoards:', userBoards);
                    boardsLastLoaded = Date.now();
                    this.renderBoardsList();
                    return userBoards || [];
                }
            } catch (error) {
                console.error('[API] 加载白板列表失败:', error);
                showToast('❌ 加载白板列表失败');
            }
            return [];
        }

        async createNewBoard(useCurrentContent = false) {
            if (!currentUser) {
                showToast('请先登录');
                return null;
            }

            // 移除免费用户画板数量限制
            // 所有用户都可以创建无限画板

            try {
                const app = this.board;
                
                let boardData;
                if (useCurrentContent) {
                    showToast('⏳ 正在保存到新画板...');
                    const exportedData = app ? app.exportData() : null;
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
                    } else {
                        boardData = {
                            cards: [],
                            connections: [],
                            groups: [],
                            viewport: { x: 0, y: 0, zoom: 1 }
                        };
                    }
                } else {
                    // 新建空白画板
                    showToast('⏳ 正在创建白板...');
                    // 【优化】先清空画布，让用户立即看到响应
                    if (app && typeof app.clearCanvas === 'function') {
                        app.clearCanvas();
                    }
                    boardData = {
                        cards: [],
                        connections: [],
                        groups: [],
                        viewport: { x: 0, y: 0, zoom: 1 }
                    };
                }
                
                const result = await http.post('/boards', {
                    title: '未命名白板',
                    data: boardData
                });

                if (result.success && result.data) {
                    // 后端返回 result.data.board 或直接 result.data
                    const board = result.data.board || result.data;
                    currentBoardId = board.id;
                    this.currentBoardId = board.id;
                    this.saveLastOpenedBoardId(board.id);
                    
                    // 保存当前白板信息（用于权限检查）
                    if (app) {
                        app.currentBoard = board;
                        app.currentBoardId = board.id;
                        // 更新 AI 按钮可见性
                        if (app.updateAIButtonVisibility) {
                            app.updateAIButtonVisibility();
                        }
                    }
                    
                    // 【优化】异步刷新白板列表，不阻塞主流程
                    boardsLastLoaded = null;
                    this.loadUserBoards(); // 不 await，后台刷新
                    
                    showToast(useCurrentContent ? '✅ 已保存到新白板' : '✅ 新白板已创建');
                    return board;
                }
            } catch (error) {
                console.error('[API] 创建白板失败:', error);
                showToast('❌ 创建白板失败');
                return null;
            }
        }

        async createNewAIBoard() {
            if (!currentUser) {
                showToast('请先登录');
                return null;
            }

            try {
                const app = this.board;
                
                showToast('⏳ 正在创建 AI 画板...');
                
                if (app && typeof app.clearCanvas === 'function') {
                    app.clearCanvas();
                }
                
                const boardData = {
                    cards: [],
                    connections: [],
                    groups: [],
                    viewport: { x: 0, y: 0, zoom: 1 }
                };
                
                const result = await http.post('/boards', {
                    title: 'AI 画板',
                    data: boardData,
                    isAIBoard: true  // 标记为 AI 画板
                });

                if (result.success && result.data) {
                    const board = result.data.board || result.data;
                    currentBoardId = board.id;
                    this.currentBoardId = board.id;
                    this.saveLastOpenedBoardId(board.id);
                    
                    console.log('[AI] 创建 AI 画板成功:', board);
                    
                    // 保存当前白板信息（用于权限检查）
                    if (app) {
                        app.currentBoard = board;
                        app.currentBoardId = board.id;
                        console.log('[AI] 设置 app.currentBoard:', app.currentBoard);
                        // 更新 AI 按钮可见性
                        if (app.updateAIButtonVisibility) {
                            console.log('[AI] 调用 updateAIButtonVisibility');
                            app.updateAIButtonVisibility();
                        } else {
                            console.log('[AI] updateAIButtonVisibility 方法不存在');
                        }
                    } else {
                        console.log('[AI] app 对象不存在');
                    }
                    
                    // 异步刷新白板列表
                    boardsLastLoaded = null;
                    this.loadUserBoards();
                    
                    showToast('✅ AI 画板已创建');
                    this.closeBoardsSidebar();
                    return board;
                }
            } catch (error) {
                console.error('[API] 创建 AI 画板失败:', error);
                showToast('❌ 创建 AI 画板失败');
                return null;
            }
        }

        async saveCurrentBoard() {
            if (!currentUser || !currentBoardId) {
                console.log('[API] 无法保存：未登录或无当前白板');
                return false;
            }

            if (isSaving) {
                console.log('[API] 正在保存中，跳过');
                return false;
            }

            isSaving = true;

            try {
                const app = this.board;
                const exportedData = app ? app.exportData() : null;
                
                if (!exportedData) {
                    console.warn('[API] exportData 返回空，app 可能未初始化，跳过本次保存');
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

                const result = await http.put(`/boards/${currentBoardId}`, {
                    data: boardData
                });

                if (result.success) {
                    console.log('[API] 白板保存成功');
                    
                    // 保存成功，重置离线状态
                    saveFailCount = 0;
                    if (isOfflineMode) {
                        isOfflineMode = false;
                        hideOfflineIndicator();
                        showToast('✅ 已重新连接，数据已同步');
                    }

                    // 清除未保存标记
                    if (app) {
                        app.hasUnsavedAIContent = false;
                    }
                    
                    return true;
                }
            } catch (error) {
                console.error('[API] 保存白板失败:', error);

                // 如果是 404 错误（白板已被删除），清除当前白板状态，停止后续保存
                if (error.message && error.message.includes('不存在')) {
                    console.warn('[API] 白板已被删除，清除当前白板状态');
                    currentBoardId = null;
                    this.currentBoardId = null;
                    if (autoSaveTimer) {
                        clearTimeout(autoSaveTimer);
                        autoSaveTimer = null;
                    }
                    return false;
                }

                saveFailCount++;

                if (saveFailCount >= MAX_SAVE_FAIL_BEFORE_SILENT) {
                    // 进入离线静默模式，不再弹窗，只显示状态条
                    if (!isOfflineMode) {
                        isOfflineMode = true;
                        showOfflineIndicator();
                    }
                } else {
                    const app = this.board;
                    if (app && app.showSaveFailedDialog) {
                        app.showSaveFailedDialog(error);
                    } else {
                        showToast('❌ 保存失败，请稍后重试或使用 Ctrl+S 手动保存');
                    }
                }

                return false;
            } finally {
                isSaving = false;
            }
        }

        async loadBoard(boardId, options = {}) {
            if (!currentUser) {
                showToast('请先登录');
                return false;
            }

            try {
                const result = await http.get(`/boards/${boardId}`);
                
                if (result.success && result.data) {
                    const board = result.data.board || result.data;
                    const app = this.board;
                    
                    if (app && app.importData) {
                        const importData = {
                            ...board.data,
                            cardGroups: board.data.groups || board.data.cardGroups || [],
                            canvas: board.data.viewport || board.data.canvas || { scale: 1, offsetX: 0, offsetY: 0 }
                        };
                        // 【修复】用户数据必须如实呈现，即使是空白白板
                        // 移除错误的"保护"逻辑，让白板数据如实加载
                        app.importData(importData);
                    }
                    
                    currentBoardId = boardId;
                    this.currentBoardId = boardId;
                    this.saveLastOpenedBoardId(boardId);
                    
                    // 保存当前白板信息（用于权限检查）
                    if (app) {
                        app.currentBoard = board;
                        app.currentBoardId = boardId;
                        // 更新 AI 按钮可见性
                        if (app.updateAIButtonVisibility) {
                            app.updateAIButtonVisibility();
                        }
                    }
                    
                    document.title = `${board.title} | Flumind`;
                    
                    if (!options.silent) {
                        showToast(`✅ 已加载: ${board.title}`);
                    }
                    
                    // 自动适应视图，让画面容易阅读
                    setTimeout(() => {
                        if (app && app.fitView) {
                            console.log('[API] 执行自动适应视图 - loadBoard');
                            app.fitView();
                        }
                    }, 300);
                    
                    this.closeBoardsSidebar();
                    return true;
                }
            } catch (error) {
                console.error('[API] 加载白板失败:', error);
                showToast('❌ 加载白板失败');
                return false;
            }
        }

        async deleteBoard(boardId, title) {
            if (!currentUser) return false;

            const showConfirm = ServiceLocator.get('showConfirm');
            const confirmed = await showConfirm(`确定要删除白板 "${title}" 吗？此操作不可恢复。`);
            if (!confirmed) {
                return false;
            }

            // 如果删除的是当前白板，先清除自动保存定时器和状态，防止竞态条件
            const isDeletingCurrent = (currentBoardId === boardId);
            if (isDeletingCurrent) {
                if (autoSaveTimer) {
                    clearTimeout(autoSaveTimer);
                    autoSaveTimer = null;
                }
                currentBoardId = null;
                this.currentBoardId = null;
                this.clearLastOpenedBoardId();
            }

            try {
                const result = await http.delete(`/boards/${boardId}`);
                
                if (result.success) {
                    if (isDeletingCurrent) {
                        // 清空画布，直到用户选择新画板
                        const app = this.board;
                        if (app && typeof app.clearCanvas === 'function') {
                            console.log('[DeleteBoard] 清空画布');
                            app.clearCanvas();
                        }
                    }
                    
                    boardsLastLoaded = null;
                    await this.loadUserBoards();
                    
                    showToast('✅ 白板已删除');
                    return true;
                }
            } catch (error) {
                console.error('[API] 删除白板失败:', error);
                // 删除失败时恢复 currentBoardId
                if (isDeletingCurrent) {
                    currentBoardId = boardId;
                    this.currentBoardId = boardId;
                }
                showToast('❌ 删除失败');
                return false;
            }
        }

        async renameBoard(boardId, newTitle) {
            if (!currentUser) return false;

            try {
                const result = await http.put(`/boards/${boardId}`, { title: newTitle });
                
                if (result.success) {
                    boardsLastLoaded = null;
                    await this.loadUserBoards();
                    showToast('✅ 重命名成功');
                    return true;
                }
            } catch (error) {
                console.error('[API] 重命名失败:', error);
                showToast('❌ 重命名失败');
                return false;
            }
        }

        async duplicateBoard(boardId) {
            if (!currentUser) return null;

            try {
                console.log('[Duplicate] 开始复制白板:', boardId);
                
                // 先获取原白板数据
                const result = await http.get(`/boards/${boardId}`);
                
                console.log('[Duplicate] 获取原白板数据:', result);
                
                if (result.success && result.data && result.data.board) {
                    const originalBoard = result.data.board;  // 【修复】正确访问嵌套的 board 对象
                    
                    console.log('[Duplicate] 原白板标题:', originalBoard.title);
                    console.log('[Duplicate] 原白板数据:', originalBoard.data);
                    
                    // 创建副本
                    const copyResult = await http.post('/boards', {
                        title: `${originalBoard.title} (副本)`,
                        data: originalBoard.data
                    });

                    console.log('[Duplicate] 创建副本结果:', copyResult);

                    if (copyResult.success) {
                        boardsLastLoaded = null;
                        await this.loadUserBoards();
                        showToast('✅ 白板已复制');
                        return copyResult.data;
                    } else {
                        console.error('[Duplicate] 创建副本失败:', copyResult);
                        showToast('❌ 复制失败');
                    }
                }
            } catch (error) {
                console.error('[API] 复制白板失败:', error);
                showToast('❌ 复制失败');
                return null;
            }
        }

        // ===== 自动保存 =====
        triggerAutoSave() {
            if (!currentUser || !currentBoardId) return;

            if (autoSaveTimer) {
                clearTimeout(autoSaveTimer);
            }

            autoSaveTimer = setTimeout(() => {
                this.performAutoSave();
            }, AUTO_SAVE_DELAY);
        }

        async performAutoSave() {
            if (!currentUser || !currentBoardId || isSaving) return;
            // 离线模式下降低自动保存频率（每5次才尝试一次，用于探测恢复）
            if (isOfflineMode) {
                if (!this._offlineRetryCount) this._offlineRetryCount = 0;
                this._offlineRetryCount++;
                if (this._offlineRetryCount % 5 !== 0) return;
            }

            console.log('[AutoSave] 执行自动保存...');
            const success = await this.saveCurrentBoard();
            
            if (success) {
                this._offlineRetryCount = 0;
                console.log('[AutoSave] 自动保存成功');
            }
        }

        async immediateSave(showFireworks = true) {
            if (!currentUser) {
                showToast('请先登录');
                return;
            }

            if (autoSaveTimer) {
                clearTimeout(autoSaveTimer);
                autoSaveTimer = null;
            }

            // 如果没有当前白板，保存当前内容到新白板
            if (!currentBoardId) {
                console.log('[API] 没有当前白板，保存当前内容到新白板');
                const newBoard = await this.createNewBoard(true);  // 传入 true 保存当前内容
                if (!newBoard) {
                    return; // 创建失败，createNewBoard 已经显示了错误提示
                }
                // createNewBoard 已经设置了 currentBoardId，直接显示成功
                if (showFireworks) {
                    this.showSaveFireworks();
                }
                return;
            }

            const success = await this.saveCurrentBoard();
            
            if (success && showFireworks) {
                this.showSaveFireworks();
            }
        }

        showSaveFireworks() {
            // 显示保存成功提示
            const indicator = document.createElement('div');
            indicator.className = 'save-indicator';
            indicator.textContent = '✓ 已保存';
            indicator.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                background: #4CAF50;
                color: white;
                padding: 10px 20px;
                border-radius: 8px;
                z-index: 10000;
                animation: fadeInOut 2s ease-in-out;
            `;
            document.body.appendChild(indicator);
            setTimeout(() => indicator.remove(), 2000);

            // 创建礼炮效果
            this.createConfetti();
        }

        createConfetti() {
            const container = document.createElement('div');
            container.className = 'confetti-container';
            document.body.appendChild(container);

            const colors = ['#4CAF50', '#2196F3', '#FF9800', '#E91E63', '#9C27B0', '#00BCD4'];
            const confettiCount = 100;  // 增加一倍礼炮数量

            for (let i = 0; i < confettiCount; i++) {
                const confetti = document.createElement('div');
                confetti.className = 'confetti';
                confetti.style.cssText = `
                    left: ${Math.random() * 100}%;
                    background: ${colors[Math.floor(Math.random() * colors.length)]};
                    animation-delay: ${Math.random() * 0.5}s;
                    animation-duration: ${2 + Math.random() * 2}s;
                    width: ${5 + Math.random() * 10}px;
                    height: ${5 + Math.random() * 10}px;
                    border-radius: ${Math.random() > 0.5 ? '50%' : '0'};
                `;
                container.appendChild(confetti);
            }

            // 3秒后移除礼炮容器
            setTimeout(() => container.remove(), 3500);
        }

        // ===== 分享功能 =====
        async createShareLink(boardId) {
            if (!currentUser) return null;

            try {
                const result = await http.post(`/share/${boardId}`, {});
                
                if (result.success && result.data) {
                    const shareUrl = `${window.location.origin}?token=${result.data.token}`;
                    return { success: true, url: shareUrl, token: result.data.token };
                }
            } catch (error) {
                console.error('[API] 创建分享链接失败:', error);
                return { success: false, error: error.message };
            }
        }

        async revokeShareLink(boardId) {
            if (!currentUser) return false;

            try {
                const result = await http.delete(`/share/${boardId}`);
                return result.success;
            } catch (error) {
                console.error('[API] 取消分享失败:', error);
                return false;
            }
        }

        async generateAndCopyShare(boardId) {
            const result = await this.createShareLink(boardId);
            
            if (result && result.success) {
                await this.copyToClipboard(result.url);
                showToast('✅ 分享链接已复制到剪贴板');
                return result;
            } else {
                showToast('❌ 创建分享链接失败');
                return null;
            }
        }

        async copyToClipboard(text) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch (error) {
                // 降级方案
                const textarea = document.createElement('textarea');
                textarea.value = text;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                return true;
            }
        }

        // 显示分享弹窗
        showShareModal() {
            if (!currentUser) {
                showToast('请先登录后再分享');
                this.showAuthModal();
                return;
            }
            if (!currentBoardId) {
                showToast('请先保存白板后再分享');
                return;
            }
            
            const modal = document.getElementById('share-modal');
            if (modal) {
                modal.style.display = 'flex';
                this.loadSharesList();
            }
        }

        // 隐藏分享弹窗
        hideShareModal() {
            const modal = document.getElementById('share-modal');
            if (modal) {
                modal.style.display = 'none';
            }
        }

        // 加载分享列表
        async loadSharesList() {
            const sharesList = document.getElementById('sharesList');
            if (!sharesList) return;

            try {
                const result = await http.get(`/share/${currentBoardId}/info`);
                
                if (result.success && result.data) {
                    if (result.data.isShared && result.data.shareToken) {
                        const token = result.data.shareToken;
                        const shareUrl = `${window.location.origin}?token=${token.token}`;
                        const expiresAt = token.expiresAt ? new Date(token.expiresAt).toLocaleDateString('zh-CN') : '永久';
                        
                        sharesList.innerHTML = `
                            <div class="share-item">
                                <div class="share-item-info">
                                    <input type="text" class="share-url-input" value="${shareUrl}" readonly>
                                    <span class="share-expires">有效期至: ${expiresAt}</span>
                                </div>
                                <div class="share-item-actions">
                                    <button class="btn btn-sm" data-action="copy-share-url" data-url="${shareUrl}">📋 复制</button>
                                    <button class="btn btn-sm btn-danger" data-action="revoke-share">🗑️ 取消</button>
                                </div>
                            </div>
                        `;
                    } else {
                        sharesList.innerHTML = '<div class="empty-shares">暂无分享链接</div>';
                    }
                }
            } catch (error) {
                console.error('[API] 加载分享列表失败:', error);
                sharesList.innerHTML = '<div class="empty-shares">加载失败</div>';
            }
        }

        // 复制分享链接
        async copyShareUrl(url) {
            await this.copyToClipboard(url);
            showToast('✅ 链接已复制');
        }

        // 生成新的分享链接
        async generateNewShare() {
            if (!currentBoardId) {
                showToast('请先保存白板');
                return;
            }

            const btn = document.getElementById('generateShareBtn');
            if (btn) {
                btn.disabled = true;
                btn.textContent = '生成中...';
            }

            try {
                const result = await http.post(`/share/${currentBoardId}`, { expiresInDays: 30 });
                
                if (result.success) {
                    showToast('✅ 分享链接已生成');
                    this.loadSharesList();
                } else {
                    showToast('❌ 生成失败: ' + (result.error || '未知错误'));
                }
            } catch (error) {
                showToast('❌ 生成失败');
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = '✨ 生成分享链接';
                }
            }
        }

        // 取消当前分享
        async revokeCurrentShare() {
            if (!currentBoardId) return;

            if (!confirm('确定要取消分享吗？已分享的链接将失效。')) return;

            try {
                const result = await http.delete(`/share/${currentBoardId}`);
                if (result.success) {
                    showToast('✅ 分享已取消');
                    this.loadSharesList();
                }
            } catch (error) {
                showToast('❌ 取消失败');
            }
        }

        // ===== AI 节点追问功能 =====
        
        /**
         * AI 节点追问 - 扩展节点内容
         * @param {Object} params - 追问参数
         * @param {string} params.boardId - 画板 ID
         * @param {string} params.cardId - 节点 ID
         * @param {string} params.question - 用户的追问内容
         * @param {string} params.outputFormat - 输出格式 ('mindmap' 或 'text')
         * @param {Object} params.context - 上下文信息
         * @returns {Promise<Object>} AI 生成结果
         */
        async expandNode(params) {
            if (!currentUser) {
                throw new Error('请先登录');
            }

            const { boardId, cardId, question, outputFormat, context } = params;

            // 验证必需参数
            if (!boardId || !cardId || !question || !outputFormat || !context) {
                throw new Error('缺少必需参数');
            }

            try {
                // 设置 90 秒超时（多模态图片识别需要更长时间）
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 90000);

                try {
                    const result = await http.post('/ai/expand', {
                        boardId,
                        cardId,
                        question,
                        outputFormat,
                        context
                    }, {
                        signal: controller.signal
                    });

                    clearTimeout(timeoutId);

                    if (result.success && result.data) {
                        return {
                            success: true,
                            data: result.data,
                            meta: result.meta || {}
                        };
                    }

                    throw new Error(result.error || 'AI 生成失败');
                } catch (error) {
                    clearTimeout(timeoutId);

                    // 处理超时错误
                    if (error.name === 'AbortError') {
                        throw new Error('AI 生成超时（90秒），图片较多时需要更长处理时间，请稍后重试');
                    }

                    throw error;
                }
            } catch (error) {
                console.error('[API] AI 节点追问失败:', error);

                // 返回友好的错误信息
                let errorMessage = error.message;

                // 积分不足错误（隐藏会员提示）
                if (error.message && (error.message.includes('积分') || error.message.includes('INSUFFICIENT_CREDITS'))) {
                    errorMessage = '今日 AI 额度已用完，明天自动重置 ✨';
                    // 刷新积分显示
                    this.updateCreditsUI();
                }
                // 网络错误
                else if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
                    errorMessage = '网络连接失败，请检查网络后重试';
                }
                // AI 服务错误
                else if (error.message.includes('AI') || error.message.includes('配置')) {
                    errorMessage = error.message; // 保持原始错误信息
                }
                // 超时错误
                else if (error.message.includes('超时') || error.message.includes('timeout')) {
                    errorMessage = 'AI 生成超时，请稍后重试';
                }
                // 其他错误
                else if (!errorMessage || errorMessage === 'undefined') {
                    errorMessage = 'AI 生成失败，请稍后重试';
                }

                throw new Error(errorMessage);
            }
        }

        /**
         * AI 节点追问（带重试）
         * @param {Object} params - 追问参数
         * @param {number} maxRetries - 最大重试次数（默认 1 次）
         * @returns {Promise<Object>} AI 生成结果
         */
        async expandNodeWithRetry(params, maxRetries = 1) {
            let lastError = null;

            for (let attempt = 0; attempt <= maxRetries; attempt++) {
                try {
                    if (attempt > 0) {
                        console.log(`[API] AI 节点追问重试 ${attempt}/${maxRetries}`);
                        // 重试前等待 1 秒
                        await new Promise(resolve => setTimeout(resolve, 1000));
                    }

                    return await this.expandNode(params);
                } catch (error) {
                    lastError = error;

                    // 如果是配置错误或参数错误，不重试
                    if (error.message.includes('配置') || 
                        error.message.includes('参数') ||
                        error.message.includes('权限')) {
                        throw error;
                    }

                    // 如果是最后一次尝试，抛出错误
                    if (attempt === maxRetries) {
                        throw error;
                    }
                }
            }

            throw lastError;
        }

        // ===== 图片上传（七牛云直传）=====
        async uploadImage(file) {
            if (!currentUser) {
                throw new Error('请先登录');
            }

            try {
                // 1. 获取上传凭证
                let tokenResult;
                try {
                    tokenResult = await http.post('/upload/token', {
                        filename: file.name,
                        fileSize: file.size
                    });
                } catch (error) {
                    // 检查是否是配额不足错误
                    if (error.message.includes('存储空间不足') || error.message.includes('配额')) {
                        throw error; // 配额不足，不降级，直接报错
                    }
                    // 其他错误（如七牛云不可用），降级到本地上传
                    console.log('[API] 七牛云不可用，使用本地上传:', error.message);
                    return await this.uploadImageLocal(file);
                }

                if (!tokenResult.success || !tokenResult.data) {
                    // 七牛云不可用，降级到本地上传
                    console.log('[API] 七牛云不可用，使用本地上传');
                    return await this.uploadImageLocal(file);
                }

                const { token, key, uploadUrl } = tokenResult.data;

                // 2. 直传到七牛云
                const formData = new FormData();
                formData.append('file', file);
                formData.append('token', token);
                formData.append('key', key);

                const uploadResponse = await fetch(uploadUrl, {
                    method: 'POST',
                    body: formData
                });

                if (!uploadResponse.ok) {
                    throw new Error('上传到七牛云失败');
                }

                const uploadResult = await uploadResponse.json();
                console.log('[API] 七牛云上传成功:', uploadResult);

                // 3. 回调服务端更新存储使用量
                const callbackResult = await http.post('/upload/callback', {
                    key: uploadResult.key || key,
                    hash: uploadResult.hash,
                    size: file.size
                });

                if (callbackResult.success && callbackResult.data) {
                    return callbackResult.data.url;
                }

                // 如果回调失败，直接返回 CDN URL
                const cdnDomain = 'http://t8wtkx00e.hn-bkt.clouddn.com';
                return `${cdnDomain}/${key}`;

            } catch (error) {
                // 检查是否是配额不足错误（隐藏会员提示）
                if (error.message.includes('存储空间不足') || error.message.includes('配额')) {
                    console.warn('[API] 存储配额不足，图片仅本地显示:', error.message);
                    // 返回本地 blob URL，让图片可以显示，但提示用户
                    showToast('⚠️ 存储空间不足，图片仅在本地显示。请删除一些文件释放空间。', 5000);
                    return URL.createObjectURL(file);
                }
                
                console.error('[API] 七牛云上传失败，尝试本地上传:', error);
                // 其他错误降级到本地上传
                return await this.uploadImageLocal(file);
            }
        }

        // 本地上传（降级方案）
        async uploadImageLocal(file) {
            const formData = new FormData();
            formData.append('image', file);

            const token = http.getToken();
            const response = await fetch(`${API_BASE_URL}/upload/image`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });

            const result = await response.json();
            
            if (result.success && result.data) {
                return result.data.url;
            } else {
                throw new Error(result.error || '上传失败');
            }
        }

        // 获取存储使用情况
        async getStorageStats() {
            if (!currentUser) return null;

            try {
                const result = await http.get('/upload/storage');
                if (result.success && result.data) {
                    return result.data;
                }
                return null;
            } catch (error) {
                console.error('[API] 获取存储使用情况失败:', error);
                return null;
            }
        }

        // ===== 本地存储辅助 =====
        saveLastOpenedBoardId(boardId) {
            localStorage.setItem('lastOpenedBoardId', boardId);
        }

        getLastOpenedBoardId() {
            return localStorage.getItem('lastOpenedBoardId');
        }

        clearLastOpenedBoardId() {
            localStorage.removeItem('lastOpenedBoardId');
        }

        async checkAndRestoreBoard() {
            if (this.isShareMode) return;

            const lastBoardId = this.getLastOpenedBoardId();
            if (lastBoardId && currentUser) {
                console.log('[API] 恢复上次打开的白板:', lastBoardId);
                try {
                    await this.loadBoard(lastBoardId, { silent: true });
                } catch (error) {
                    console.log('[API] 上次白板加载失败，清除并尝试其他白板');
                    this.clearLastOpenedBoardId();
                    if (userBoards && userBoards.length > 0) {
                        console.log('[API] 自动打开第一个白板:', userBoards[0].id);
                        await this.loadBoard(userBoards[0].id, { silent: true });
                    }
                }
            } else if (currentUser && userBoards && userBoards.length > 0) {
                console.log('[API] 自动打开第一个白板:', userBoards[0].id);
                await this.loadBoard(userBoards[0].id, { silent: true });
            }
        }

        async refreshBoardsList() {
            boardsLastLoaded = null;
            await this.loadUserBoards();
        }

        // ===== UI 更新 =====
        showAuthModal() {
            const modal = document.getElementById('auth-modal');
            if (modal) {
                modal.style.display = 'flex';
                // 默认显示登录表单
                const loginForm = document.getElementById('loginForm');
                const signupForm = document.getElementById('signupForm');
                if (loginForm) loginForm.style.display = 'block';
                if (signupForm) signupForm.style.display = 'none';
            }
        }

        hideAuthModal() {
            const modal = document.getElementById('auth-modal');
            if (modal) {
                modal.style.display = 'none';
            }
        }

        /**
         * 检查用户是否为管理员
         * @param {Object} user - 用户对象
         * @returns {boolean}
         */
        isAdmin(user) {
            if (!user || !user.email) return false;
            
            // 管理员邮箱列表（与后端配置保持一致）
            const adminEmails = ['sansel@zhiyubrand.com'];
            
            return adminEmails.includes(user.email.toLowerCase());
        }

        updateUIForLoggedInUser() {
            // 隐藏游客信息，显示登录后信息
            const userInfoGuest = document.getElementById('userInfoGuest');
            const userInfoLogged = document.getElementById('userInfoLogged');
            const userEmailDisplay = document.getElementById('userEmailDisplay');
            
            if (userInfoGuest) userInfoGuest.style.display = 'none';
            if (userInfoLogged) userInfoLogged.style.display = 'block';
            if (userEmailDisplay && currentUser) {
                userEmailDisplay.textContent = currentUser.email;
            }

            // 显示云端功能按钮
            const cloudButtons = document.querySelectorAll('.cloud-feature');
            cloudButtons.forEach(btn => btn.style.display = 'inline-flex');

            // 显示保存按钮
            const saveCloudBtn = document.getElementById('saveCloudBtn');
            if (saveCloudBtn) saveCloudBtn.style.display = 'inline-flex';

            // 【修改】只对管理员显示 AI 画板按钮
            const newAIBoardBtn = document.getElementById('newAIBoardBtn');
            if (newAIBoardBtn && this.isAdmin(currentUser)) {
                newAIBoardBtn.style.display = 'inline-block';
            }

            // 【修改】对所有登录用户显示时间管理按钮
            const timeManagerBtn = document.getElementById('timeManagerBtn');
            if (timeManagerBtn) {
                timeManagerBtn.style.display = 'inline-block';
            }

            // 【新增】只对管理员显示 CSV 导出按钮
            const exportCsvBtn = document.getElementById('exportCsvBtn');
            if (exportCsvBtn && this.isAdmin(currentUser)) {
                exportCsvBtn.style.display = 'inline-block';
            }

            // 更新会员状态 UI
            this.updateMembershipUI();
        }

        updateUIForLoggedOutUser() {
            // 显示游客信息，隐藏登录后信息
            const userInfoGuest = document.getElementById('userInfoGuest');
            const userInfoLogged = document.getElementById('userInfoLogged');
            
            if (userInfoGuest) userInfoGuest.style.display = 'block';
            if (userInfoLogged) userInfoLogged.style.display = 'none';

            // 隐藏云端功能按钮
            const cloudButtons = document.querySelectorAll('.cloud-feature');
            cloudButtons.forEach(btn => btn.style.display = 'none');

            // 隐藏保存按钮
            const saveCloudBtn = document.getElementById('saveCloudBtn');
            if (saveCloudBtn) saveCloudBtn.style.display = 'none';

            // 【新增】隐藏时间管理按钮
            const timeManagerBtn = document.getElementById('timeManagerBtn');
            if (timeManagerBtn) timeManagerBtn.style.display = 'none';

            // 【新增】隐藏 CSV 导出按钮
            const exportCsvBtn = document.getElementById('exportCsvBtn');
            if (exportCsvBtn) exportCsvBtn.style.display = 'none';
        }

        renderBoardsList() {
            const boardsList = document.getElementById('boardsList');
            if (!boardsList) {
                console.error('[API] 找不到 boardsList 元素');
                return;
            }

            console.log('[API] 渲染白板列表, userBoards:', userBoards);

            // 确保 userBoards 是数组
            if (!Array.isArray(userBoards)) {
                console.error('[API] userBoards 不是数组:', userBoards);
                userBoards = [];
            }

            if (userBoards.length === 0) {
                boardsList.innerHTML = `
                    <div class="empty-boards">
                        <div class="empty-icon">📋</div>
                        <p>还没有白板</p>
                        <span class="empty-hint">点击上方按钮创建</span>
                    </div>
                `;
                return;
            }

            boardsList.innerHTML = userBoards.map(board => `
                <div class="board-item ${board.id === currentBoardId ? 'active' : ''}" data-board-id="${board.id}">
                    <div class="board-info" data-action="load-board" data-board-id="${board.id}">
                        <span class="board-title">
                            ${this.escapeHtml(board.title)}
                            ${board.isAIBoard === 1 || board.isAIBoard === true || board.is_ai_board === 1 || board.is_ai_board === true ? '<span class="ai-badge">🤖 AI</span>' : ''}
                        </span>
                        <span class="board-date">${this.formatDate(board.updatedAt)}</span>
                    </div>
                    <div class="board-actions">
                        <button class="board-action-btn" data-action="show-board-menu" data-board-id="${board.id}" data-title="${this.escapeHtml(board.title)}" title="更多操作">
                            ⋮
                        </button>
                    </div>
                </div>
            `).join('');
        }

        showBoardMenu(boardId, title, event) {
            if (event) {
                event.stopPropagation();
            }
            
            const existingMenu = document.querySelector('.board-context-menu');
            if (existingMenu) existingMenu.remove();

            const menu = document.createElement('div');
            menu.className = 'board-context-menu';
            menu.innerHTML = `
                <button data-action="rename-board" data-board-id="${boardId}" data-title="${title}">重命名</button>
                <button data-action="duplicate-board" data-board-id="${boardId}">复制</button>
                <button data-action="share-board" data-board-id="${boardId}">分享</button>
                <button data-action="delete-board" data-board-id="${boardId}" data-title="${title}" class="danger">删除</button>
            `;
            document.body.appendChild(menu);
            
            // 定位菜单到按钮旁边
            if (event && event.target) {
                const btnRect = event.target.getBoundingClientRect();
                const menuRect = menu.getBoundingClientRect();
                
                // 默认显示在按钮左侧
                let left = btnRect.left - menuRect.width - 8;
                let top = btnRect.top;
                
                // 如果左侧空间不够，显示在按钮下方
                if (left < 10) {
                    left = btnRect.left;
                    top = btnRect.bottom + 4;
                }
                
                // 确保不超出屏幕底部
                if (top + menuRect.height > window.innerHeight - 10) {
                    top = window.innerHeight - menuRect.height - 10;
                }
                
                menu.style.position = 'fixed';
                menu.style.left = `${left}px`;
                menu.style.top = `${top}px`;
            }

            // 点击其他地方关闭菜单
            setTimeout(() => {
                document.addEventListener('click', function closeMenu() {
                    menu.remove();
                    document.removeEventListener('click', closeMenu);
                });
            }, 0);
        }

        promptRenameBoard(boardId, currentTitle) {
            const newTitle = prompt('输入新名称:', currentTitle);
            if (newTitle && newTitle !== currentTitle) {
                this.renameBoard(boardId, newTitle);
            }
        }

        openBoardsSidebar() {
            const sidebar = document.getElementById('boards-sidebar');
            const canvasContainer = document.getElementById('canvas-container');
            
            if (sidebar) {
                sidebar.style.display = 'flex';
                sidebar.classList.add('show');
            }
            if (canvasContainer) {
                canvasContainer.classList.add('sidebar-open');
            }
            
            this.loadUserBoards();
        }

        closeBoardsSidebar() {
            const sidebar = document.getElementById('boards-sidebar');
            const canvasContainer = document.getElementById('canvas-container');
            
            if (sidebar) {
                sidebar.classList.remove('show');
                sidebar.style.display = 'none';
            }
            if (canvasContainer) {
                canvasContainer.classList.remove('sidebar-open');
            }
        }

        toggleBoardsSidebar() {
            const sidebar = document.getElementById('boards-sidebar');
            const isVisible = sidebar && (sidebar.style.display === 'flex' || sidebar.classList.contains('show'));
            
            if (isVisible) {
                this.closeBoardsSidebar();
            } else {
                this.openBoardsSidebar();
            }
        }

        // ===== 工具函数 =====
        escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        }

        formatDate(dateString) {
            const date = new Date(dateString);
            const now = new Date();
            const diff = now - date;
            
            if (diff < 60000) return '刚刚';
            if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
            if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
            if (diff < 604800000) return `${Math.floor(diff / 86400000)} 天前`;
            
            return date.toLocaleDateString('zh-CN');
        }

        // ===== 会员功能（简化版）=====
        async canCreateBoard() {
            // 国内版暂时不限制白板数量
            return { allowed: true };
        }

        async loadProfile() {
            if (!currentUser) return null;
            
            try {
                const result = await http.get('/auth/me');
                return result.data;
            } catch (error) {
                console.error('[API] 加载用户信息失败:', error);
                return null;
            }
        }

        // ===== 邀请码功能 =====
        
        // 兑换邀请码
        async redeemInviteCode(code) {
            if (!currentUser) {
                showToast('请先登录');
                return { success: false, error: '请先登录' };
            }

            try {
                const result = await http.post('/invite/redeem', { code });
                
                if (result.success) {
                    // 更新本地用户状态
                    currentUser.isPremium = true;
                    currentUser.premiumExpiresAt = result.data.premiumExpiresAt;
                    this.currentUser = currentUser;
                    
                    // 更新 UI
                    this.updateMembershipUI();
                    
                    showToast(result.message || '🎉 邀请码兑换成功！');
                    return { success: true, data: result.data };
                }
                
                return { success: false, error: result.error || '兑换失败' };
            } catch (error) {
                console.error('[API] 兑换邀请码失败:', error);
                return { success: false, error: error.message || '兑换失败' };
            }
        }

        // 生成邀请码（会员用户）
        async generateInviteCode() {
            if (!currentUser) {
                showToast('请先登录');
                return { success: false, error: '请先登录' };
            }

            try {
                const result = await http.post('/invite/generate', {});
                
                if (result.success) {
                    return { success: true, data: result.data };
                }
                
                return { success: false, error: result.error || '生成失败' };
            } catch (error) {
                console.error('[API] 生成邀请码失败:', error);
                return { success: false, error: error.message || '生成失败' };
            }
        }

        // 获取我的邀请码
        async getMyInviteCodes() {
            if (!currentUser) {
                return { success: false, error: '请先登录' };
            }

            try {
                const result = await http.get('/invite/my-codes');
                return result;
            } catch (error) {
                console.error('[API] 获取邀请码失败:', error);
                return { success: false, error: error.message };
            }
        }

        // 验证邀请码
        async verifyInviteCode(code) {
            try {
                const result = await http.get(`/invite/verify/${code}`);
                return result;
            } catch (error) {
                console.error('[API] 验证邀请码失败:', error);
                return { success: false, valid: false, error: error.message };
            }
        }

        // 更新会员 UI
        // 更新会员 UI（已简化，移除会员相关显示）
        updateMembershipUI() {
            const badge = document.getElementById('membershipBadge');
            const membershipLoading = document.getElementById('membershipLoading');
            const upgradeBtn = document.getElementById('upgradeBtn');
            const inviteSection = document.getElementById('userInviteSection');
            const memberExpiresDate = document.getElementById('memberExpiresDate');
            
            // 隐藏加载状态
            if (membershipLoading) membershipLoading.style.display = 'none';
            
            // 隐藏所有会员相关元素
            if (badge) badge.style.display = 'none';
            if (upgradeBtn) upgradeBtn.style.display = 'none';
            if (inviteSection) inviteSection.style.display = 'none';
            
            // 更新存储使用量 UI
            this.updateStorageUsageUI();
            
            // 更新积分 UI
            this.updateCreditsUI();
        }

        // 更新存储使用量 UI
        async updateStorageUsageUI() {
            const section = document.getElementById('storageUsageSection');
            const textEl = document.getElementById('storageUsageText');
            const fillEl = document.getElementById('storageProgressFill');
            const percentEl = document.getElementById('storagePercentage');
            
            if (!section || !currentUser) {
                if (section) section.style.display = 'none';
                return;
            }
            
            try {
                const stats = await this.getStorageStats();
                
                if (stats) {
                    // 显示存储使用量区域
                    section.style.display = 'block';
                    
                    // 更新文本显示
                    if (textEl) {
                        textEl.textContent = `${stats.usedFormatted} / ${stats.quotaFormatted}`;
                    }
                    
                    // 更新进度条
                    const percentage = stats.percentage || 0;
                    if (fillEl) {
                        fillEl.style.width = `${Math.min(percentage, 100)}%`;
                        
                        // 根据使用量设置警告状态
                        fillEl.classList.remove('warning', 'danger');
                        if (percentage >= 95) {
                            fillEl.classList.add('danger');
                        } else if (percentage >= 80) {
                            fillEl.classList.add('warning');
                        }
                    }
                    
                    // 更新百分比显示
                    if (percentEl) {
                        percentEl.textContent = `${percentage}%`;
                        percentEl.classList.remove('warning', 'danger');
                        if (percentage >= 95) {
                            percentEl.classList.add('danger');
                        } else if (percentage >= 80) {
                            percentEl.classList.add('warning');
                        }
                    }
                } else {
                    section.style.display = 'none';
                }
            } catch (error) {
                console.error('[API] 更新存储使用量 UI 失败:', error);
                section.style.display = 'none';
            }
        }

        // 更新积分显示 UI
        // 更新积分显示 UI（已禁用，不再显示积分）
        async updateCreditsUI() {
            const section = document.getElementById('creditsSection');
            
            // 隐藏积分区域
            if (section) {
                section.style.display = 'none';
            }
        }

        // 显示升级弹窗
        showUpgradeModal(currentCount, maxCount) {
            const modal = document.getElementById('upgrade-modal');
            if (!modal) return;
            
            // 不再更新画板数量显示，使用固定文案
            
            modal.style.display = 'flex';
            
            // 自动展开邀请码区域
            const inviteCodeContent = document.getElementById('inviteCodeContent');
            if (inviteCodeContent) {
                inviteCodeContent.style.display = 'block';
            }
        }

        // ===== 反馈功能 =====
        
        // 提交反馈
        async submitFeedback(type, content, contact) {
            try {
                const result = await http.post('/feedback', {
                    type,
                    content,
                    contact
                });
                
                if (result.success) {
                    showToast('🎉 感谢您的反馈！');
                    return { success: true };
                }
                
                return { success: false, error: result.error || '提交失败' };
            } catch (error) {
                console.error('[API] 提交反馈失败:', error);
                return { success: false, error: error.message || '提交失败' };
            }
        }

        // 显示反馈弹窗
        showFeedbackModal() {
            const modal = document.getElementById('feedback-modal');
            if (modal) {
                modal.style.display = 'flex';
                // 重置表单
                const content = document.getElementById('feedbackContent');
                const contact = document.getElementById('feedbackContact');
                const charCount = document.getElementById('feedbackCharCount');
                const submitBtn = document.getElementById('submitFeedback');
                
                if (content) content.value = '';
                if (contact) contact.value = '';
                if (charCount) charCount.textContent = '0';
                if (submitBtn) submitBtn.disabled = true;
                
                // 重置类型选择
                const bugRadio = document.querySelector('input[name="feedbackType"][value="bug"]');
                if (bugRadio) bugRadio.checked = true;
            }
        }

        // 隐藏反馈弹窗
        hideFeedbackModal() {
            const modal = document.getElementById('feedback-modal');
            if (modal) {
                modal.style.display = 'none';
            }
        }

        // ===== 邀请裂变功能 =====
        
        // 显示邀请裂变弹窗
        async showReferralModal() {
            console.log('[Referral] showReferralModal 被调用');
            console.log('[Referral] currentUser:', currentUser);
            
            if (!currentUser) {
                console.log('[Referral] 用户未登录，显示登录弹窗');
                showToast('请先登录');
                this.showAuthModal();
                return;
            }

            const modal = document.getElementById('referral-modal');
            console.log('[Referral] modal 元素:', modal);
            
            if (!modal) {
                console.error('[Referral] 找不到 referral-modal 元素！');
                return;
            }

            console.log('[Referral] 显示邀请弹窗');
            modal.style.display = 'flex';

            // 加载邀请数据
            console.log('[Referral] 开始加载邀请数据');
            await this.loadReferralData();
        }

        // 隐藏邀请裂变弹窗
        hideReferralModal() {
            const modal = document.getElementById('referral-modal');
            if (modal) {
                modal.style.display = 'none';
            }
        }

        // 加载邀请数据
        async loadReferralData() {
            try {
                // 获取邀请码
                const codeResult = await http.get('/referral/code');
                if (codeResult.success && codeResult.data) {
                    const referralCode = codeResult.data.code;
                    const referralLink = `${window.location.origin}?ref=${referralCode}`;
                    
                    const linkInput = document.getElementById('referralLinkInput');
                    if (linkInput) {
                        linkInput.value = referralLink;
                    }
                }

                // 获取邀请统计
                const statsResult = await http.get('/referral/stats');
                if (statsResult.success && statsResult.data) {
                    const { totalInvites, totalRewardDays, records } = statsResult.data;
                    
                    // 更新统计数据
                    const totalInvitesEl = document.getElementById('totalInvites');
                    const rewardDaysEl = document.getElementById('rewardDays');
                    
                    if (totalInvitesEl) totalInvitesEl.textContent = totalInvites || 0;
                    if (rewardDaysEl) rewardDaysEl.textContent = totalRewardDays || 0;
                    
                    // 渲染邀请记录
                    this.renderReferralHistory(records || []);
                }
            } catch (error) {
                console.error('[API] 加载邀请数据失败:', error);
                showToast('❌ 加载邀请数据失败');
            }
        }

        // 渲染邀请记录
        renderReferralHistory(records) {
            const listEl = document.getElementById('referralHistoryList');
            if (!listEl) return;

            if (!records || records.length === 0) {
                listEl.innerHTML = '<div class="empty-history">暂无邀请记录</div>';
                return;
            }

            listEl.innerHTML = records.map(record => {
                const date = new Date(record.createdAt).toLocaleDateString('zh-CN');
                return `
                    <div class="referral-history-item">
                        <div class="history-info">
                            <span class="history-email">${this.maskEmail(record.inviteeEmail)}</span>
                            <span class="history-date">${date}</span>
                        </div>
                        <div class="history-reward">+${record.rewardDays}天</div>
                    </div>
                `;
            }).join('');
        }

        // 邮箱脱敏
        maskEmail(email) {
            if (!email) return '***';
            const [name, domain] = email.split('@');
            if (name.length <= 2) {
                return `${name[0]}***@${domain}`;
            }
            return `${name.substring(0, 2)}***@${domain}`;
        }

        _emitAuthEvent(eventName, user) {
            if (ServiceLocator.has('eventBus')) {
                const eventBus = ServiceLocator.get('eventBus');
                eventBus.emit(eventName, { user });
            }
        }

        _connectWebSocket() {
            if (ServiceLocator.has('websocket')) {
                const ws = ServiceLocator.get('websocket');
                if (!ws.isConnected) {
                    console.log('[API] 触发 WebSocket 连接');
                    ws.connect();
                }
            }
        }
    }

    // ===== 离线状态指示器 =====
    function showOfflineIndicator() {
        if (offlineIndicator) return;
        offlineIndicator = document.createElement('div');
        offlineIndicator.id = 'offline-indicator';
        offlineIndicator.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: #ff9800;
            color: white;
            padding: 8px 16px;
            border-radius: 20px;
            font-size: 13px;
            z-index: 9999;
            display: flex;
            align-items: center;
            gap: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
        `;
        offlineIndicator.innerHTML = `
            <span>⚠️ 服务器连接断开，数据暂存本地</span>
            <button data-action="retry-save" style="
                background: white;
                color: #ff9800;
                border: none;
                border-radius: 10px;
                padding: 2px 10px;
                cursor: pointer;
                font-size: 12px;
                font-weight: bold;
            ">重试</button>
        `;
        document.body.appendChild(offlineIndicator);
    }

    function hideOfflineIndicator() {
        if (offlineIndicator) {
            offlineIndicator.remove();
            offlineIndicator = null;
        }
        // 同时关闭可能残留的保存失败对话框
        const dialog = document.getElementById('save-failed-dialog');
        if (dialog) dialog.remove();
    }

    // ===== Toast 提示 =====
    function showToast(message, duration = 3000) {
        // 移除已有的 toast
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

    function initializeAPI() {
        console.log('[API] 初始化 API 客户端...');
        
        const manager = new APIManager();
        
        ServiceLocator.register('api', manager);
        ServiceLocator.register('httpClient', http);
        
        console.log('[API] API 客户端初始化完成');
    }

    function initAPIEventListeners() {
        const getManager = () => ServiceLocator.has('api') ? ServiceLocator.get('api') : null;

        document.addEventListener('click', (e) => {
            const target = e.target.closest('[data-action]');
            if (!target) return;
            
            const action = target.dataset.action;
            const manager = getManager();
            if (!manager) return;
            
            switch (action) {
                case 'copy-share-url':
                    manager.copyShareUrl(target.dataset.url);
                    break;
                case 'revoke-share':
                    manager.revokeCurrentShare();
                    break;
                case 'load-board':
                    manager.loadBoard(target.dataset.boardId);
                    break;
                case 'show-board-menu':
                    manager.showBoardMenu(target.dataset.boardId, target.dataset.title, e);
                    break;
                case 'rename-board':
                    manager.promptRenameBoard(target.dataset.boardId, target.dataset.title);
                    break;
                case 'duplicate-board':
                    manager.duplicateBoard(target.dataset.boardId);
                    break;
                case 'share-board':
                    manager.generateAndCopyShare(target.dataset.boardId);
                    break;
                case 'delete-board':
                    manager.deleteBoard(target.dataset.boardId, target.dataset.title);
                    break;
                case 'retry-save':
                    manager.immediateSave(false);
                    break;
            }
        });

        const sidebarLoginBtn = document.getElementById('sidebarLoginBtn');
        if (sidebarLoginBtn) {
            sidebarLoginBtn.onclick = () => {
                const manager = getManager();
                if (manager) {
                    manager.closeBoardsSidebar();
                    manager.showAuthModal();
                }
            };
        }

        const sidebarLogoutBtn = document.getElementById('sidebarLogoutBtn');
        if (sidebarLogoutBtn) {
            sidebarLogoutBtn.onclick = () => {
                const manager = getManager();
                if (manager) manager.signOut();
            };
        }

        const myBoardsBtn = document.getElementById('myBoardsBtn');
        if (myBoardsBtn) {
            myBoardsBtn.onclick = () => {
                const manager = getManager();
                if (manager) manager.toggleBoardsSidebar();
            };
        }

        const newBoardBtn = document.getElementById('newBoardBtn');
        if (newBoardBtn) {
            newBoardBtn.onclick = () => {
                const manager = getManager();
                if (manager) manager.createNewBoard();
            };
        }

        const saveCloudBtn = document.getElementById('saveCloudBtn');
        if (saveCloudBtn) {
            saveCloudBtn.onclick = () => {
                const manager = getManager();
                if (manager) manager.immediateSave(true);
            };
        }

        // 认证模态框关闭按钮
        const closeAuthModal = document.getElementById('closeAuthModal');
        if (closeAuthModal) {
            closeAuthModal.onclick = () => {
                const modal = document.getElementById('auth-modal');
                if (modal) modal.style.display = 'none';
            };
        }

        // 认证模态框背景点击关闭
        const authModal = document.getElementById('auth-modal');
        if (authModal) {
            const backdrop = authModal.querySelector('.auth-modal-backdrop');
            if (backdrop) {
                backdrop.onclick = () => {
                    authModal.style.display = 'none';
                };
            }
        }

        // 升级弹窗关闭按钮
        const closeUpgradeModal = document.getElementById('closeUpgradeModal');
        if (closeUpgradeModal) {
            closeUpgradeModal.onclick = () => {
                const modal = document.getElementById('upgrade-modal');
                if (modal) modal.style.display = 'none';
            };
        }

        // 升级弹窗背景点击关闭
        const upgradeModal = document.getElementById('upgrade-modal');
        if (upgradeModal) {
            const backdrop = upgradeModal.querySelector('.upgrade-modal-backdrop');
            if (backdrop) {
                backdrop.onclick = () => {
                    upgradeModal.style.display = 'none';
                };
            }
        }

        const upgradeBtn = document.getElementById('upgradeBtn');
        if (upgradeBtn) {
            upgradeBtn.onclick = () => {
                const manager = getManager();
                if (manager) manager.showUpgradeModal(0, 5);
            };
        }

        const membershipBadge = document.getElementById('membershipBadge');
        if (membershipBadge) {
            membershipBadge.onclick = () => {
                const manager = getManager();
                if (manager) manager.showUpgradeModal(1, 1);
            };
        }

        setupAuthForm();
        setupInviteCodeListeners();
        setupFeedbackListeners();
        setupShareListeners();
        setupReferralListeners(getManager);
    }

    function setupReferralListeners(getManager) {
        console.log('[Referral] 设置邀请裂变事件监听器...');
        
        const inviteBtn = document.getElementById('inviteBtn');
        console.log('[Referral] inviteBtn 元素:', inviteBtn);
        
        if (inviteBtn) {
            inviteBtn.onclick = () => {
                console.log('[Referral] 邀请按钮被点击');
                const manager = getManager();
                console.log('[Referral] apiManager:', manager);
                console.log('[Referral] currentUser:', manager?.currentUser);
                
                if (manager && manager.currentUser) {
                    console.log('[Referral] 调用 showReferralModal');
                    manager.showReferralModal();
                } else {
                    console.log('[Referral] 用户未登录');
                    showToast('请先登录');
                    manager?.showAuthModal();
                }
            };
            console.log('[Referral] 邀请按钮事件已绑定');
        } else {
            console.error('[Referral] 找不到 inviteBtn 元素！');
        }

        const closeReferralModal = document.getElementById('closeReferralModal');
        if (closeReferralModal) {
            closeReferralModal.onclick = () => {
                const manager = getManager();
                if (manager) manager.hideReferralModal();
            };
        }

        const referralModal = document.getElementById('referral-modal');
        if (referralModal) {
            const backdrop = referralModal.querySelector('.referral-modal-backdrop');
            if (backdrop) {
                backdrop.onclick = () => {
                    const manager = getManager();
                    if (manager) manager.hideReferralModal();
                };
            }
        }

        // 复制邀请链接按钮
        const copyReferralLinkBtn = document.getElementById('copyReferralLinkBtn');
        if (copyReferralLinkBtn) {
            copyReferralLinkBtn.onclick = async () => {
                const input = document.getElementById('referralLinkInput');
                if (input && input.value) {
                    try {
                        await navigator.clipboard.writeText(input.value);
                        showToast('✅ 邀请链接已复制');
                    } catch (err) {
                        // 降级方案
                        input.select();
                        document.execCommand('copy');
                        showToast('✅ 邀请链接已复制');
                    }
                }
            };
        }

        // 下载海报按钮
        const downloadPosterBtn = document.getElementById('downloadPosterBtn');
        if (downloadPosterBtn) {
            downloadPosterBtn.onclick = () => {
                const posterImg = document.getElementById('referralPosterImg');
                if (posterImg) {
                    // 创建一个临时链接来下载图片
                    const link = document.createElement('a');
                    link.href = posterImg.src;
                    link.download = 'Flumind推广海报.png';
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    showToast('✅ 海报下载成功');
                }
            };
        }
    }

    function setupShareListeners() {
        const getManager = () => ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
        
        const shareBtn = document.getElementById('shareBtn');
        if (shareBtn) {
            shareBtn.onclick = () => {
                const manager = getManager();
                if (manager) manager.showShareModal();
            };
        }

        const closeShareModal = document.getElementById('closeShareModal');
        if (closeShareModal) {
            closeShareModal.onclick = () => {
                const manager = getManager();
                if (manager) manager.hideShareModal();
            };
        }

        const shareModal = document.getElementById('share-modal');
        if (shareModal) {
            const backdrop = shareModal.querySelector('.share-modal-backdrop');
            if (backdrop) {
                backdrop.onclick = () => {
                    const manager = getManager();
                    if (manager) manager.hideShareModal();
                };
            }
        }

        const generateShareBtn = document.getElementById('generateShareBtn');
        if (generateShareBtn) {
            generateShareBtn.onclick = () => {
                const manager = getManager();
                if (manager) manager.generateNewShare();
            };
        }
    }

    function setupFeedbackListeners() {
        const getManager = () => ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
        
        const feedbackBtn = document.getElementById('feedbackBtn');
        if (feedbackBtn) {
            feedbackBtn.onclick = () => {
                const manager = getManager();
                if (manager) manager.showFeedbackModal();
            };
        }

        const feedbackBtnGuest = document.getElementById('feedbackBtnGuest');
        if (feedbackBtnGuest) {
            feedbackBtnGuest.onclick = () => {
                const manager = getManager();
                if (manager) manager.showFeedbackModal();
            };
        }

        const closeFeedbackModal = document.getElementById('closeFeedbackModal');
        if (closeFeedbackModal) {
            closeFeedbackModal.onclick = () => {
                const manager = getManager();
                if (manager) manager.hideFeedbackModal();
            };
        }

        const cancelFeedback = document.getElementById('cancelFeedback');
        if (cancelFeedback) {
            cancelFeedback.onclick = () => {
                const manager = getManager();
                if (manager) manager.hideFeedbackModal();
            };
        }

        const feedbackModal = document.getElementById('feedback-modal');
        if (feedbackModal) {
            const backdrop = feedbackModal.querySelector('.feedback-modal-backdrop');
            if (backdrop) {
                backdrop.onclick = () => {
                    const manager = getManager();
                    if (manager) manager.hideFeedbackModal();
                };
            }
        }

        const feedbackContent = document.getElementById('feedbackContent');
        const feedbackCharCount = document.getElementById('feedbackCharCount');
        const submitFeedback = document.getElementById('submitFeedback');

        if (feedbackContent && feedbackCharCount && submitFeedback) {
            feedbackContent.oninput = () => {
                const length = feedbackContent.value.length;
                feedbackCharCount.textContent = length;
                submitFeedback.disabled = length < 10;
            };
        }

        if (submitFeedback) {
            submitFeedback.onclick = async () => {
                const content = document.getElementById('feedbackContent')?.value;
                const contact = document.getElementById('feedbackContact')?.value;
                const typeRadio = document.querySelector('input[name="feedbackType"]:checked');
                const type = typeRadio?.value || 'general';

                if (!content || content.length < 10) {
                    showToast('反馈内容至少需要10个字符');
                    return;
                }

                submitFeedback.disabled = true;
                submitFeedback.textContent = '提交中...';

                const manager = getManager();
                const result = manager ? await manager.submitFeedback(type, content, contact) : { success: false, error: '服务未就绪' };

                submitFeedback.textContent = '提交';

                if (result.success && manager) {
                    manager.hideFeedbackModal();
                } else {
                    submitFeedback.disabled = false;
                    showToast('❌ ' + (result.error || '提交失败'));
                }
            };
        }
    }

    function setupInviteCodeListeners() {
        const getManager = () => ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
        
        const inviteCodeToggle = document.getElementById('inviteCodeToggle');
        const inviteCodeContent = document.getElementById('inviteCodeContent');
        if (inviteCodeToggle && inviteCodeContent) {
            inviteCodeToggle.onclick = () => {
                const isHidden = inviteCodeContent.style.display === 'none';
                inviteCodeContent.style.display = isHidden ? 'block' : 'none';
            };
        }

        const redeemCodeBtn = document.getElementById('redeemCodeBtn');
        const inviteCodeInput = document.getElementById('inviteCodeInput');
        const inviteCodeStatus = document.getElementById('inviteCodeStatus');
        
        if (redeemCodeBtn && inviteCodeInput) {
            redeemCodeBtn.onclick = async () => {
                const code = inviteCodeInput.value.trim().toUpperCase();
                if (!code) {
                    if (inviteCodeStatus) {
                        inviteCodeStatus.textContent = '请输入邀请码';
                        inviteCodeStatus.className = 'invite-code-status error';
                    }
                    return;
                }

                redeemCodeBtn.disabled = true;
                redeemCodeBtn.textContent = '兑换中...';
                if (inviteCodeStatus) {
                    inviteCodeStatus.textContent = '正在验证...';
                    inviteCodeStatus.className = 'invite-code-status loading';
                }

                const manager = getManager();
                const result = manager ? await manager.redeemInviteCode(code) : { success: false, error: '服务未就绪' };

                redeemCodeBtn.disabled = false;
                redeemCodeBtn.textContent = '兑换';

                if (result.success) {
                    if (inviteCodeStatus) {
                        inviteCodeStatus.textContent = '🎉 兑换成功！';
                        inviteCodeStatus.className = 'invite-code-status success';
                    }
                    inviteCodeInput.value = '';
                    
                    const upgradeModal = document.getElementById('upgrade-modal');
                    if (upgradeModal) {
                        upgradeModal.style.display = 'none';
                    }
                } else {
                    if (inviteCodeStatus) {
                        inviteCodeStatus.textContent = result.error || '兑换失败';
                        inviteCodeStatus.className = 'invite-code-status error';
                    }
                }
            };

            inviteCodeInput.onkeypress = (e) => {
                if (e.key === 'Enter') {
                    redeemCodeBtn.click();
                }
            };
        }
    }

    async function loadUserInviteInfo() {
    }

    function setupAuthForm() {
        const getManager = () => ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
        
        const signInBtn = document.getElementById('signInBtn');
        const signUpBtn = document.getElementById('signUpBtn');
        const authEmail = document.getElementById('authEmail');
        const authPassword = document.getElementById('authPassword');

        if (signInBtn) {
            signInBtn.onclick = async () => {
                const email = authEmail?.value;
                const password = authPassword?.value;
                
                if (!email || !password) {
                    showToast('请输入邮箱和密码');
                    return;
                }
                
                signInBtn.disabled = true;
                const btnText = signInBtn.querySelector('.btn-text');
                const btnLoading = signInBtn.querySelector('.btn-loading');
                if (btnText) btnText.style.display = 'none';
                if (btnLoading) btnLoading.style.display = 'inline-block';
                
                const manager = getManager();
                const result = manager ? await manager.signInWithPassword(email, password) : { success: false, error: '服务未就绪' };
                
                signInBtn.disabled = false;
                if (btnText) btnText.style.display = 'inline';
                if (btnLoading) btnLoading.style.display = 'none';
                
                if (result.success && manager) {
                    manager.hideAuthModal();
                    if (authEmail) authEmail.value = '';
                    if (authPassword) authPassword.value = '';
                } else {
                    showToast('❌ 登录失败: ' + (result.error || '请检查邮箱和密码'));
                }
            };
        }

        if (signUpBtn) {
            signUpBtn.onclick = async () => {
                const email = authEmail?.value;
                const password = authPassword?.value;
                
                if (!email || !password) {
                    showToast('请输入邮箱和密码');
                    return;
                }
                
                if (password.length < 6) {
                    showToast('密码至少需要6个字符');
                    return;
                }
                
                const urlParams = new URLSearchParams(window.location.search);
                const referralCode = urlParams.get('ref');
                
                signUpBtn.disabled = true;
                const btnText = signUpBtn.querySelector('.btn-text');
                const btnLoading = signUpBtn.querySelector('.btn-loading');
                if (btnText) btnText.style.display = 'none';
                if (btnLoading) btnLoading.style.display = 'inline-block';
                
                const manager = getManager();
                const result = manager ? await manager.signUpWithPassword(email, password, referralCode) : { success: false, error: '服务未就绪' };
                
                signUpBtn.disabled = false;
                if (btnText) btnText.style.display = 'inline';
                if (btnLoading) btnLoading.style.display = 'none';
                
                if (result.success && manager) {
                    if (result.data?.referralInfo?.inviterRewarded) {
                        showToast('✅ 注册成功！邀请人已获得奖励');
                    } else {
                        showToast('✅ 注册成功！');
                    }
                    manager.hideAuthModal();
                    if (authEmail) authEmail.value = '';
                    if (authPassword) authPassword.value = '';
                } else {
                    showToast('❌ 注册失败: ' + (result.error || '请检查邮箱格式'));
                }
            };
        }

        // 回车键提交
        if (authPassword) {
            authPassword.onkeypress = (e) => {
                if (e.key === 'Enter') {
                    signInBtn?.click();
                }
            };
        }

        // 密码显示/隐藏切换
        const togglePasswordBtn = document.getElementById('togglePassword');
        if (togglePasswordBtn && authPassword) {
            togglePasswordBtn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                
                if (authPassword.type === 'password') {
                    authPassword.type = 'text';
                } else {
                    authPassword.type = 'password';
                }
            });
        }
    }

    // DOM 加载完成后初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            initializeAPI();
            initAPIEventListeners();
        });
    } else {
        initializeAPI();
        initAPIEventListeners();
    }

})();
