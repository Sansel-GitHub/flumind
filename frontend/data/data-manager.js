/**
 * 模块名称：DataManager
 * 职责：负责数据的保存、加载、导入导出、历史记录管理（纯 ES6 模块）
 * 
 * 依赖：
 * - board.cards: 卡片数组
 * - board.connections: 连接数组
 * - board.cardGroups: 卡片组数组
 * - board.canvas: 画布状态
 * - board.cardIdCounter: 卡片ID计数器
 * - board.connIdCounter: 连接ID计数器
 * - board.groupIdCounter: 组ID计数器
 * - board.history: 历史记录
 * - board.historyIndex: 历史索引
 * - board.maxHistorySize: 最大历史大小
 * - board.isSaving: 保存状态
 * - board.currentEditingCard: 当前编辑卡片
 * - board.lineStyle: 线条样式
 * - board.cardsLayer: 卡片层 DOM
 * - board.connectionsLayer: 连接层 DOM
 * - board.groupsLayer: 组层 DOM
 * - board.apiManager: API 管理器
 * - board.supabaseManager: Supabase 管理器
 * - board.showToast(): 方法
 * - board.renderCard(): 方法
 * - board.renderGroup(): 方法
 * - board.renderConnection(): 方法
 * - board.clearSelection(): 方法
 * - board.updateCanvasTransform(): 方法
 * - board.updateNavigator(): 方法
 * - board.throttledUpdateNavigator(): 方法
 * - board.closeEditModal(): 方法
 * - board.importData(): 方法
 * 
 * 使用方式：
 * import { DataManager } from './data/data-manager.js';
 * const dataManager = new DataManager(board);
 * dataManager.saveToStorage();
 */

import { getCardType } from '../constants/card-types.js';

class DataManager {
    constructor(board) {
        this.board = board;
    }

    saveToStorage(force = false) {
        const { cards, connections, cardGroups, canvas, cardIdCounter, connIdCounter, groupIdCounter, history, historyIndex, maxHistorySize, isSaving } = this.board;
        
        const hasBlobUrls = cards.some(card => {
            const img = card.image;
            if (!img) return false;
            const url = Array.isArray(img) ? img[0] : img;
            return typeof url === 'string' && url.startsWith('blob:');
        });

        if (hasBlobUrls && !force) {
            console.log('[Storage] 检测到正在上传的图片，跳过本次保存（等待上传完成）');
            return;
        }

        if (this.board.apiManager?.localDesktop) {
            this.saveToHistory();
            this.board.apiManager.triggerAutoSave();
            return;
        }
        this.board.isSaving = true;

        const cardsToSave = cards.map(c => ({
            ...c,
            type: c.type || getCardType(c),
            element: undefined
        }));

        const data = {
            cards: cardsToSave,
            connections: connections.map(c => ({
                id: c.id,
                from: c.from,
                to: c.to,
                fromPosition: c.fromPosition,
                toPosition: c.toPosition
            })),
            cardGroups: cardGroups.map(g => ({
                id: g.id,
                label: g.label,
                cardIds: g.cardIds,
                color: g.color,
                glow: g.glow,
                borderWidth: g.borderWidth
            })),
            canvas: canvas,
            cardIdCounter: cardIdCounter,
            connIdCounter: connIdCounter,
            groupIdCounter: groupIdCounter
        };

        try {
            localStorage.setItem('superBoard', JSON.stringify(data));
            this.saveToHistory();
            console.log('[Storage] ✓ 保存成功，共', cardsToSave.length, '个卡片');
        } catch (e) {
            console.error('保存失败:', e);
            this.board.notification.show('❌ 保存失败：存储空间已满');
        } finally {
            this.board.isSaving = false;
        }
    }

    saveToHistory() {
        // HistoryManager serializes immediately. Never replay detached DOM or transient draw flags.
        const state = {
            cards: this.board.cards,
            connections: this.board.connections.map(({element, hitbox, _renderPending, ...data}) => data),
            cardGroups: this.board.cardGroups.map(({element, ...data}) => data),
            canvas: { ...this.board.canvas }
        };

        if (this.board.coreHistory) {
            this.board.coreHistory.save(state, { skipEvent: true });
        }
    }

    undo() {
        const { currentEditingCard } = this.board;
        
        if (currentEditingCard) {
            this.board.editModalHandler.closeEditModal();
            setTimeout(() => {
                this.performUndo();
            }, 350);
            return;
        }
        
        this.performUndo();
    }
    
    performUndo() {
        if (!this.board.coreHistory || !this.board.coreHistory.canUndo()) {
            this.board.notification.show('💡 已是最早状态');
            return;
        }

        const result = this.board.coreHistory.undo({ skipEvent: true });
        if (result.success) {
            this.restoreFromHistory(result.snapshot);
            this.board.notification.show('↩️ 已撤销');

            if (this.board.apiManager) {
                this.board.apiManager.triggerAutoSave();
            }
        }
    }

    redo() {
        if (!this.board.coreHistory || !this.board.coreHistory.canRedo()) {
            this.board.notification.show('💡 已是最新状态');
            return;
        }

        const result = this.board.coreHistory.redo({ skipEvent: true });
        if (result.success) {
            this.restoreFromHistory(result.snapshot);
            this.board.notification.show('↪️ 已重做');

            if (this.board.apiManager) {
                this.board.apiManager.triggerAutoSave();
            }
        }
    }

    restoreFromHistory(state) {
        const { cardsLayer, connectionsLayer, groupsLayer, cardGroups } = this.board;
        
        cardsLayer.innerHTML = '';
        connectionsLayer.innerHTML = '';
        groupsLayer.innerHTML = '';

        this.board.cards = JSON.parse(JSON.stringify(state.cards));
        this.board.connections = JSON.parse(JSON.stringify(state.connections));
        this.board.cardGroups = JSON.parse(JSON.stringify(state.cardGroups || []));

        this.board.cards.forEach(card => this.board.renderCard(card));

        this.board.cardGroups.forEach(group => this.board.groupManager.renderGroup(group));
        
        this.board.connections.forEach(conn => this.board.renderConnection(conn));
        
        this.board.clearSelection();
        this.board.updateNavigator();
    }

    loadFromStorage() {
        const { cardsLayer, connectionsLayer, groupsLayer, apiManager } = this.board;
        
        const stored = localStorage.getItem('superBoard');
        if (!stored) return;

        try {
            const data = JSON.parse(stored);

            this.board.cards = data.cards || [];
            this.board.connections = data.connections || [];
            this.board.cardGroups = data.cardGroups || [];
            this.board.canvas = data.canvas || { scale: 1, offsetX: 0, offsetY: 0 };
            this.board.cardIdCounter = data.cardIdCounter || 1;
            this.board.connIdCounter = data.connIdCounter || 1;
            this.board.groupIdCounter = data.groupIdCounter || 1;

            this.board.cards.forEach(card => {
                if (!card.type) {
                    card.type = getCardType(card);
                }
            });

            const beforeFilter = this.board.cards.length;
            this.board.cards = this.board.cards.filter(card => {
                const img = card.image;
                if (!img) return true;
                const url = Array.isArray(img) ? img[0] : img;
                const hasBlobUrl = typeof url === 'string' && url.startsWith('blob:');
                if (hasBlobUrl) {
                    console.warn('[Storage] 清理旧数据中的失效 blob URL 卡片:', card.id);
                }
                return !hasBlobUrl;
            });
            const afterFilter = this.board.cards.length;

            if (beforeFilter > afterFilter) {
                console.warn(`[Storage] 已清理 ${beforeFilter - afterFilter} 个失效的旧卡片（来自旧版本数据）`);
                this.board.notification.show('⚠️ 已清理旧数据');
            }

            const validCardIds = new Set(this.board.cards.map(c => c.id));

            const beforeConnFilter = this.board.connections.length;
            this.board.connections = this.board.connections.filter(conn => {
                const fromExists = validCardIds.has(conn.from);
                const toExists = validCardIds.has(conn.to);
                if (!fromExists || !toExists) {
                    console.warn('[Storage] 跳过引用无效卡片的连接:', {
                        connId: conn.id,
                        from: conn.from,
                        to: conn.to,
                        fromExists,
                        toExists
                    });
                }
                return fromExists && toExists;
            });
            const afterConnFilter = this.board.connections.length;

            if (beforeConnFilter > afterConnFilter) {
                console.warn(`[Storage] 已过滤 ${beforeConnFilter - afterConnFilter} 条无效连接`);
            }

            this.board.cards.forEach(card => this.board.renderCard(card));

            this.board.cardGroups.forEach(group => this.board.groupManager.renderGroup(group));

            requestAnimationFrame(() => {
                setTimeout(() => {
                    this.board.connections.forEach(conn => this.board.renderConnection(conn));

                    console.log(`[Storage] 连接渲染完成，共 ${this.board.connections.length} 条连接`);
                }, 100);
            });

            this.board.updateCanvasTransform();

            if (this.board.coreHistory) {
                this.board.coreHistory.clear();
                this.board.coreHistory.save({
                    cards: JSON.parse(JSON.stringify(this.board.cards)),
                    connections: JSON.parse(JSON.stringify(this.board.connections)),
                    cardGroups: JSON.parse(JSON.stringify(this.board.cardGroups)),
                    canvas: { ...this.board.canvas }
                }, { skipEvent: true });
            }

            this.board.canvasNavigator.updateNavigator();

            this.board.notification.show('✅ 数据已加载！');
        } catch (e) {
            console.error('加载失败:', e);
            this.board.notification.show('❌ 加载失败');
        }
    }

    fitView() {
        const { cards, cardsLayer, canvas } = this.board;
        
        if (cards.length === 0) {
            this.board.notification.show('⚠️ 没有卡片');
            return;
        }

        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

        cards.forEach(card => {
            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (cardEl) {
                const width = cardEl.offsetWidth || 250;
                const height = cardEl.offsetHeight || 150;
                minX = Math.min(minX, card.x);
                minY = Math.min(minY, card.y);
                maxX = Math.max(maxX, card.x + width);
                maxY = Math.max(maxY, card.y + height);
            }
        });

        const padding = 100;
        minX -= padding;
        minY -= padding;
        maxX += padding;
        maxY += padding;

        const contentWidth = maxX - minX;
        const contentHeight = maxY - minY;

        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight - 60;

        const scaleX = viewportWidth / contentWidth;
        const scaleY = viewportHeight / contentHeight;
        const targetScale = Math.min(scaleX, scaleY, 1);

        const contentCenterX = (minX + maxX) / 2;
        const contentCenterY = (minY + maxY) / 2;
        const viewportCenterX = viewportWidth / 2;
        const viewportCenterY = viewportHeight / 2;

        this.board.canvas.scale = targetScale;
        this.board.canvas.offsetX = viewportCenterX - contentCenterX * targetScale;
        this.board.canvas.offsetY = viewportCenterY - contentCenterY * targetScale;

        this.board.updateCanvasTransform();
        this.board.updateAllConnections();
        this.board.throttledUpdateNavigator();

        this.board.notification.show(`🔍 全览 (${(targetScale * 100).toFixed(0)}%)`);
    }

    toggleDarkMode() {
        const body = document.body;
        const btn = document.getElementById('darkModeBtn');
        const isDark = body.classList.toggle('dark-mode');
        
        btn.textContent = isDark ? '开灯' : '关灯';
        
        this.board.updateCanvasTransform();
        
        localStorage.setItem('darkMode', isDark ? 'true' : 'false');
        
        this.board.notification.show(isDark ? '🌙 已关灯' : '☀️ 已开灯');
    }
}

export { DataManager };
