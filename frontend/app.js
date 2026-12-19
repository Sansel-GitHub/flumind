/**
 * @module app.js
 * @description 超级白板主应用逻辑
 *   1. 协调所有管理器模块
 *   2. 处理用户交互事件
 *   3. 管理画布状态和渲染
 * @入口 SuperBoard constructor
 * @核心能力 白板应用的核心协调器
 */

import { ThrottleManager } from './utils/throttle.js';
import { DebounceManager } from './utils/debounce.js';
import { BatchManager } from './utils/batch.js';
import { ElementCache } from './utils/element-cache.js';
import { PermissionChecker } from './utils/permission-checker.js';
import { CardUtils } from './utils/card-utils.js';
import { CardStatus } from './constants/card-status.js';
import { CardType, getCardType, getCardConfig, CARD_TYPE_CONFIG } from './constants/card-types.js';
import { FocusAnimationController } from './animation/focus-animation.js';
import { SpotlightEffect } from './effects/spotlight.js';
import { PresentationMode } from './modes/presentation-mode.js';
import { ReadOnlyMode } from './modes/readonly-mode.js';
import { TouchManager } from './interaction/touch-manager.js';
import { 
    findNearestSnap, 
    applySnap, 
    calculateBoundingBox, 
    filterStaticCards, 
    filterCardsInRange, 
    SnapStateManager 
} from './interaction/snap-system.js';
import { ResponsiveUI } from './ui/responsive-ui.js';
import { ExportManager } from './export/export-manager.js';
import { LayoutManager } from './layout/auto-layout.js';
import { DataManager } from './data/data-manager.js';
import { EditModal } from './edit/edit-modal.js';
import { GroupManager } from './groups/group-manager.js';
import { ConnectionManager } from './connections/connection-manager.js';
import { CanvasNavigator } from './navigation/canvas-navigator.js';
import { ImageUploader } from './upload/image-uploader.js';
import { MindmapImporter } from './mindmap/mindmap-importer.js';
import { TextParser } from './utils/text-parser.js';
import { NodeGenerator } from './layout/node-generator.js';
import { TreeLayout } from './layout/tree-layout.js';
import { getCardRect, generateReferenceLines } from './utils/card-helpers.js';
import { CardEvents } from './cards/card-events.js';
import { CanvasEvents } from './interaction/canvas-events.js';
import { KeyboardManager } from './interaction/keyboard-manager.js';
import { ServiceLocator } from './core/service-locator.js';
import { EventBus, Events } from './core/event-bus.js';
import { CardManager } from './core/card-manager.js';
import { ViewportManager } from './core/viewport-manager.js';
import { SelectionManager } from './core/selection-manager.js';
import { HistoryManager } from './core/history-manager.js';
import { CardRegistry } from './core/card-registry.js';
import { registerAllCards } from './cards/configs/index.js';
import { CanvasRenderer } from './canvas/canvas-renderer.js';
import { UIController } from './canvas/ui-controller.js';
import { CardOperations } from './cards/card-operations.js';
import UINotification from './ui/ui-notification.js';
import { BoardFacade } from './core/board-facade.js';

class SuperBoard {
    constructor(deps = {}) {
        this._deps = deps;
        
        this._cardsProxy = null;
        this.connections = [];
        this.selectedCards = new Set();
        this.selectedConnection = null;
        this.canvas = {
            scale: 1,
            offsetX: 0,
            offsetY: 0
        };
        this.dragState = {
            isDragging: false,
            startX: 0,
            startY: 0,
            cardId: null,
            offsetX: 0,
            offsetY: 0,
            initialPositions: new Map() // 记录批量移动时的初始位置
        };
        this.connectState = {
            isConnecting: false,
            fromCardId: null,
            fromPosition: null
        };
        this.connectorDragState = null;  // 【新增】追踪连接点拖拽状态，区分点击和拖拽
        this.panState = {
            isPanning: false,
            startX: 0,
            startY: 0,
            initialOffsetX: 0,
            initialOffsetY: 0
        };
        
        this.notification = new UINotification({ eventBus: this._deps.eventBus || new EventBus() });
        this.resizeState = {
            isResizing: false,
            startX: 0,
            startY: 0,
            cardId: null,
            position: null,
            initialWidth: 0,
            initialHeight: 0
        };
        this.navigatorDragState = {
            isDragging: false,
            startX: 0,
            startY: 0,
            initialOffsetX: 0,
            initialOffsetY: 0
        };
        
        // 【性能优化】管理器实例
        this.throttleManager = new ThrottleManager();
        this.batchManager = new BatchManager();
        this.elementCache = new ElementCache();
        
        this.isOrganizing = false;  // 是否正在整理中
        this.isSpacePressed = false;
        this.cardIdCounter = 1;
        this.connIdCounter = 1;

        // 【新增】全局线条样式：'solid' 实线 | 'dashed' 虚线
        this.lineStyle = 'dashed';

        // 上传任务计数器（用于防止上传未完成时刷新页面）
        this.uploadingCount = 0;
        this.isSaving = false;  // 是否正在保存
        this.hasUnsavedAIContent = false;  // 是否有未保存的 AI 生成内容

        // 【新增】窗口焦点保护（防止从其他应用切换时误触发快捷键）
        this.windowJustFocused = false;
        this.focusProtectionDuration = 300; // 毫秒

        this._historyCompat = [];
        this._historyIndexCompat = -1;

        // 【新增】编辑窗口初始状态（用于检测变化）
        this.editInitialState = null;

        // 卡片剪贴板（用于复制粘贴）
        this.clipboard = null;  // 存储复制的卡片数据
        this.clipboardCount = 0;  // 复制的卡片数量
        this.clipboardTimestamp = 0;  // 复制卡片的时间戳，用于判断优先级

        // 框选状态
        this.isBoxSelecting = false;
        this.boxSelectionStart = null;  // {x, y}
        this.boxSelectionEnd = null;  // {x, y}

        // 【新增】卡片组管理
        this.cardGroups = [];           // 所有卡片组
        this.selectedGroup = null;      // 当前选中的组ID
        this.isSingleGroupMode = false; // 【新增】是否为单独组选中模式（双击）
        this.groupIdCounter = 1;        // 组ID计数器
        this.isEditingGroupLabel = false; // 是否正在编辑组标签
        this.groupContextMenuId = null; // 当前右键菜单对应的组ID

        this._facade = new BoardFacade(this);

        // 【新增】吸附系统
        this.snapStateManager = new SnapStateManager({
            snapThreshold: 10,      // 吸附阈值（像素）
            releaseThreshold: 20,   // 释放阈值（像素）
            velocityThreshold: 50   // 速度阈值（像素/帧）
        });

        // 【新增】演示模式
        this.presentationMode = new PresentationMode(this._facade);

        // 【新增】纯 ES6 模块实例
        this.cardRenderer = null;  // 在 initElements 后初始化
        this.canvasNavigator = null;  // 在 initElements 后初始化
        this.cardEvents = null;  // 在 initElements 后初始化
        this.connectionManager = null;  // 在 initElements 后初始化
        this.dataManager = null;  // 在 initElements 后初始化
        this.groupManager = null;  // 在 initElements 后初始化
        this.editModalHandler = null;  // 在 initElements 后初始化（注意：editModal 是 DOM 元素）
        this.aiExecutor = null;  // 在 initElements 后初始化
        this.canvasEvents = null;  // 在 initElements 后初始化
        this.keyboardManager = null;  // 在 initElements 后初始化
        this.imageUploader = null;  // 在 initElements 后初始化
        this.mindmapImporter = null;  // 在 initElements 后初始化
        this.exportManager = null;  // 在 initElements 后初始化
        this.layoutManager = null;  // 在 initElements 后初始化

        // 【核心层】初始化核心管理器
        this._initCoreManagers();

        this.initElements();
        this.bindEvents();
        this.loadInitialData();
    }

    get cards() {
        if (this.coreCards) {
            return this.coreCards.cards;
        }
        return this._cardsProxy || [];
    }

    set cards(value) {
        if (this.coreCards) {
            this.coreCards.cards = value;
        } else {
            this._cardsProxy = value;
        }
    }

    get history() {
        if (this.coreHistory) {
            const size = this.coreHistory.getHistorySize();
            return Array(size.undo + 1).fill(null);
        }
        return this._historyCompat;
    }

    set history(value) {
        this._historyCompat = value;
    }

    get historyIndex() {
        if (this.coreHistory) {
            return this.coreHistory.getHistorySize().undo;
        }
        return this._historyIndexCompat;
    }

    set historyIndex(value) {
        this._historyIndexCompat = value;
    }

    _initCoreManagers() {
        this.eventBus = new EventBus();
        this.cardRegistry = new CardRegistry({ eventBus: this.eventBus });
        
        this.coreCards = new CardManager({ 
            eventBus: this.eventBus, 
            cardRegistry: this.cardRegistry 
        });
        this.coreViewport = new ViewportManager({ 
            eventBus: this.eventBus 
        });
        this.coreSelection = new SelectionManager({ 
            eventBus: this.eventBus 
        });
        this.coreHistory = new HistoryManager({ 
            eventBus: this.eventBus 
        });

        registerAllCards(this.cardRegistry);
        
        this._bindCoreEvents();
    }

    _bindCoreEvents() {
        this.eventBus.on(Events.CARD_ADDED, (data) => {
            if (data.card && !data._fromLegacy) {
                this.renderCard(data.card);
            }
        });

        this.eventBus.on(Events.SELECTION_CHANGED, (data) => {
            if (!data._fromLegacy) {
                this.selectedCards = new Set(data.selectedIds);
                this.updateCardSelection();
            }
        });

        this.eventBus.on(Events.VIEWPORT_CHANGED, (data) => {
            if (!data._fromLegacy) {
                this.canvas.scale = data.zoom;
                this.canvas.offsetX = data.x;
                this.canvas.offsetY = data.y;
                this.updateCanvasTransform();
            }
        });
    }

    get apiManager() {
        if (this._deps.apiManager) return this._deps.apiManager;
        return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
    }

    get supabaseManager() {
        if (this._deps.supabaseManager) return this._deps.supabaseManager;
        return ServiceLocator.has('supabase') ? ServiceLocator.get('supabase') : null;
    }

    getViewportSize() {
        return {
            width: window.innerWidth,
            height: window.innerHeight
        };
    }

    triggerAutoSave() {
        if (this.supabaseManager) {
            this.supabaseManager.triggerAutoSave();
        }
    }

    async immediateSave(showToast = false) {
        if (this.supabaseManager) {
            return await this.supabaseManager.immediateSave(showToast);
        }
        return false;
    }

    getCurrentUser() {
        return this.apiManager?.currentUser || null;
    }

    loadInitialData() {
        
        // 【优化】检查是否需要从云端加载数据
        // 如果 URL 有 id 参数或 localStorage 有 last_opened_board_id，说明需要从云端加载
        // 此时跳过本地存储加载，避免画布跳动
        const urlParams = new URLSearchParams(window.location.search);
        const urlBoardId = urlParams.get('id');
        const shareToken = urlParams.get('token');
        const lastBoardId = localStorage.getItem('lastOpenedBoardId');
        
        if (!this.apiManager?.localDesktop && !shareToken && !urlBoardId && !lastBoardId) {
            // 没有云端数据需要加载，使用本地存储（空白画布）
            this.loadFromStorage();
        } else {
            console.log('[App] 检测到云端数据标识，跳过本地存储加载，等待云端数据');
            // 显示加载状态
            this.showLoadingOverlay();
        }
        
        this.initEditModal();
        this.initImportMindmapModal();
        this.initDarkMode();
        
        // 【修复】确保初始状态被保存到历史记录
        // 如果历史记录为空,保存当前状态作为初始状态
        if (!this.coreHistory.canUndo() && !this.coreHistory.getHistorySize().total) {
            this.saveToHistory();
        }
    }
    
    // 显示加载遮罩
    showLoadingOverlay() {
        this.notification.showLoadingOverlay();
    }
    
    // 隐藏加载遮罩
    hideLoadingOverlay() {
        this.notification.hideLoadingOverlay();
    }

    // 初始化 DOM 元素
    initElements() {
        this.container = document.getElementById('canvas-container');
        this.cardsLayer = document.getElementById('cards-layer');
        this.connectionsLayer = document.getElementById('connections-layer');
        this.cardTemplate = document.getElementById('card-template');
        this.selectionBox = document.getElementById('selection-box');

        // 【新增】卡片组层
        this.groupsLayer = document.getElementById('groups-layer');
        this.groupTemplate = document.getElementById('group-template');
        this.groupContextMenu = document.getElementById('group-context-menu');

        // 【新增】画布右键菜单
        this.canvasContextMenu = document.getElementById('canvas-context-menu');
        this.canvasContextMenuX = 0;
        this.canvasContextMenuY = 0;

        // 画布导览
        this.navigator = document.getElementById('canvas-navigator');
        this.navigatorSvg = document.getElementById('navigator-svg');
        this.navigatorViewport = document.getElementById('navigator-viewport');
        
        this.aiExpansionRenderer = null;

        // 【新增】初始化纯 ES6 模块实例
        this.canvasRenderer = new CanvasRenderer(this._facade);
        this.canvasRenderer.init({
            container: this.container,
            cardsLayer: this.cardsLayer,
            connectionsLayer: this.connectionsLayer,
            groupsLayer: this.groupsLayer
        });
        this.uiController = new UIController(this._facade);
        this.canvasNavigator = new CanvasNavigator(this._facade);
        this.cardEvents = new CardEvents(this._facade);
        this.connectionManager = new ConnectionManager(this._facade);
        this.dataManager = new DataManager(this._facade);
        this.groupManager = new GroupManager(this._facade);
        this.editModalHandler = new EditModal(this._facade);
        this.aiExecutor = null;
        this.canvasEvents = new CanvasEvents(this._facade, {
            supabaseManager: this.supabaseManager
        });
        this.keyboardManager = new KeyboardManager(this._facade);
        this.imageUploader = new ImageUploader(this._facade, {
            apiManager: this.apiManager,
            supabaseManager: this.supabaseManager
        });
        this.mindmapImporter = new MindmapImporter(this._facade, {
            supabaseManager: this.supabaseManager
        });
        this.exportManager = new ExportManager(this._facade, {
            apiManager: this.apiManager
        });
        this.layoutManager = new LayoutManager(this._facade, {
            supabaseManager: this.supabaseManager,
            getViewportSize: () => this.getViewportSize()
        });
        this.cardOperations = new CardOperations(this._facade);
    }

    // 绑定事件
    bindEvents() {
        // 画布事件
        this.container.addEventListener('mousedown', (e) => this.onCanvasMouseDown(e));
        this.container.addEventListener('mousemove', (e) => this.onCanvasMouseMove(e));
        this.container.addEventListener('mouseup', (e) => this.onCanvasMouseUp(e));
        this.container.addEventListener('click', (e) => this.onCanvasClick(e));
        this.container.addEventListener('wheel', (e) => this.onCanvasWheel(e));
        this.container.addEventListener('dblclick', (e) => this.onCanvasDoubleClick(e));
        this.container.addEventListener('contextmenu', (e) => this.onCanvasContextMenu(e));

        // 【关键修复】document 级别的鼠标事件监听，防止拖拽时鼠标移出 container 导致卡住
        document.addEventListener('mousemove', (e) => {
            // 只处理拖拽/调整大小/平移状态
            if (this.container.contains(e.target)) return;
            if (this.dragState.isDragging || this.resizeState.isResizing || this.panState.isPanning) {
                this.onCanvasMouseMove(e);
            }
        });
        document.addEventListener('mouseup', (e) => {
            if (this.dragState.isDragging || this.resizeState.isResizing || this.panState.isPanning || this.connectState.isConnecting) {
                this.onCanvasMouseUp(e);
            }
        });

        // 【新增】窗口焦点保护 - 防止从其他应用切换时误触发快捷键
        window.addEventListener('focus', () => {
            this.windowJustFocused = true;
            setTimeout(() => {
                this.windowJustFocused = false;
            }, this.focusProtectionDuration);
        });

        // 键盘事件（委托给 KeyboardManager）
        document.addEventListener('keydown', (e) => this.onKeyDown(e));
        document.addEventListener('keyup', (e) => this.onKeyUp(e));
        document.addEventListener('paste', (e) => this.onPaste(e));

        // 【优化 2】Escape 键紧急停止拖拽（防止卡片粘鼠标）
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                // 强制清理所有拖拽状态
                this.forceClearDragState();
                // 重置吸附状态
                if (this.snapStateManager) {
                    this.snapStateManager.reset();
                }
            }
        });

        // 【关键修复】Ctrl+S 保存快捷键 - 必须在 document 级别最早拦截浏览器默认行为
        document.addEventListener('keydown', (e) => {
            if ((e.key === 's' || e.key === 'S') && (e.ctrlKey || e.metaKey)) {
                e.preventDefault(); // 阻止浏览器默认保存行为
                // 注意: 不调用 stopPropagation(),让事件继续传播到 onKeyDown 处理
            }
        }, true); // 使用捕获阶段,确保最早拦截

        // 撤销/重做快捷键
        document.addEventListener('keydown', (e) => {
            if (this.presentationMode?.isActive) return;
            // Ctrl+Z 撤销
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
                // 如果正在编辑文本，不拦截，让浏览器处理
                if (document.activeElement.contentEditable === 'true') return;
                if (document.activeElement.tagName === 'INPUT') return;
                if (document.activeElement.tagName === 'TEXTAREA') return;
                
                e.preventDefault();
                this.undo();
            }
            // Ctrl+Shift+Z 或 Ctrl+Y 重做
            if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
                // 如果正在编辑文本，不拦截，让浏览器处理
                if (document.activeElement.contentEditable === 'true') return;
                if (document.activeElement.tagName === 'INPUT') return;
                if (document.activeElement.tagName === 'TEXTAREA') return;
                
                e.preventDefault();
                this.redo();
            }
        });

        // 工具栏按钮
        // 整理下拉菜单
        const organizeBtn = document.getElementById('organizeBtn');
        const organizeMenu = document.getElementById('organizeMenu');

        organizeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            organizeMenu.classList.toggle('show');
            e.target.blur();
        });

        // 点击菜单选项
        organizeMenu.querySelectorAll('.organize-option').forEach(option => {
            option.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const mode = option.dataset.mode;
                organizeMenu.classList.remove('show');

                // 执行整理
                if (mode === 'physics') {
                    this.organizeCards();
                } else if (mode === 'grid') {
                    this.organizeCardsByGrid();
                }
            });
        });

        // 点击其他地方关闭菜单
        document.addEventListener('click', () => {
            organizeMenu.classList.remove('show');
        });

        // AI 生成按钮
        const aiGenerateBtn = document.getElementById('aiGenerateBtn');
        if (aiGenerateBtn) {
            aiGenerateBtn.addEventListener('click', () => {
                if (this.aiModal) {
                    this.aiModal.show();
                }
            });
        }

        const fitViewBtn = document.getElementById('fitViewBtn');
        const darkModeBtn = document.getElementById('darkModeBtn');
        const exportBtn = document.getElementById('exportBtn');
        if (fitViewBtn) fitViewBtn.addEventListener('click', () => this.fitView());
        if (darkModeBtn) darkModeBtn.addEventListener('click', () => this.toggleDarkMode());
        if (exportBtn) exportBtn.addEventListener('click', () => this.exportToPNG());

        // 【新增】演示模式按钮
        const presentBtn = document.getElementById('presentBtn');
        if (presentBtn) {
            presentBtn.addEventListener('click', () => this.presentationMode.enter());
        }

        // 导览器拖动事件
        if (this.navigator) {
            this.navigator.addEventListener('mousedown', (e) => this.onNavigatorMouseDown(e));
            document.addEventListener('mousemove', (e) => this.onNavigatorMouseMove(e));
            document.addEventListener('mouseup', (e) => this.onNavigatorMouseUp(e));
        }

        // 【关键修复】页面关闭拦截器 - 防止上传未完成时刷新页面
        window.addEventListener('beforeunload', (e) => {
            // 检查是否有正在上传的任务或正在保存的任务
            if (this.uploadingCount > 0 || this.isSaving) {
                console.warn('[Unload] 检测到未完成任务:', {
                    uploadingCount: this.uploadingCount,
                    isSaving: this.isSaving
                });

                // 显示警告对话框
                const message = this.uploadingCount > 0
                    ? `⚠️ 有 ${this.uploadingCount} 张图片正在上传，离开将取消上传！`
                    : '⚠️ 数据正在保存，请稍候！';

                e.preventDefault();
                e.returnValue = message; // Chrome 需要设置 returnValue
                return message;
            }

            // 检查是否有未保存的 AI 生成内容
            if (this.hasUnsavedAIContent) {
                console.warn('[Unload] 检测到未保存的 AI 生成内容');
                
                const message = '⚠️ 有 AI 生成的内容尚未保存到云端，确定要离开吗？';
                e.preventDefault();
                e.returnValue = message;
                return message;
            }
        });

        // 右键菜单初始化
        this.contextMenu = document.getElementById('context-menu');
        this.contextMenuCardId = null;

        // 右键菜单颜色选择器点击事件
        if (this.contextMenu) {
            this.contextMenu.addEventListener('click', (e) => {
                const colorOption = e.target.closest('.color-option-inline');
                if (colorOption) {
                    const color = colorOption.dataset.color;
                    const cardId = this.contextMenuCardId;

                    if (cardId) {
                        this.changeCardColor(cardId, color);
                    }
                    return;
                }

                // 【新增】表情标记选择
                const emojiOption = e.target.closest('.emoji-option-inline');
                if (emojiOption) {
                    const emoji = emojiOption.dataset.emoji;
                    const cardId = this.contextMenuCardId;

                    if (cardId) {
                        // 如果点击的是已选中的表情，则清除标记
                        const card = this.cards.find(c => c.id === cardId);
                        const newEmoji = (card && card.emoji === emoji) ? '' : emoji;
                        this.changeCardEmoji(cardId, newEmoji);
                    }
                    return;
                }

                const menuItem = e.target.closest('.context-menu-item');
                if (!menuItem) return;
                
                // 【新增】如果菜单项被禁用，不执行操作
                if (menuItem.classList.contains('disabled')) {
                    return;
                }

                const action = menuItem.dataset.action;
                const cardId = this.contextMenuCardId;

                this.hideContextMenu();

                if (!cardId) return;

                switch (action) {
                    case 'ai-generate':
                        // AI 生成功能
                        if (this.aiModal) {
                            this.aiModal.show();
                        } else {
                            this.showToast('⚠️ AI 功能未初始化');
                        }
                        break;
                    case 'ai-expansion':
                        // AI 追问功能
                        this.handleAIExpansion(cardId);
                        break;
                    case 'create-ai-card':
                        // 新建 AI 卡片（有选中则连线，无选中只创建）
                        this.createAICardFromContext(cardId);
                        break;
                    case 'select-connected':
                        this.selectAllConnectedCards(cardId);
                        break;
                    case 'select-children':
                        this.selectAllChildCards(cardId);
                        break;
                    case 'duplicate':
                        this.duplicateCard(cardId);
                        break;
                    case 'edit':
                        this.openEditModal(cardId);
                        break;
                    case 'import-mindmap':
                        this.showImportMindmapModal(cardId);
                        break;
                    case 'create-group':
                        // 打组：使用当前选中的卡片（已通过 canCreateNewGroup 检查）
                        this.createGroup(Array.from(this.selectedCards));
                        break;
                    case 'ungroup':
                        // 解组：解散选中卡片所在的组
                        const groupId = menuItem.dataset.groupId;
                        if (groupId) {
                            this.deleteGroup(groupId);
                        }
                        break;
                    case 'delete':
                        // 如果右键的卡片已选中，则删除所有选中卡片
                        // 否则只删除该卡片
                        if (this.selectedCards.has(cardId)) {
                            const cardsToDelete = Array.from(this.selectedCards);
                            cardsToDelete.forEach(id => this.deleteCard(id));
                        } else {
                            this.deleteCard(cardId);
                        }
                        break;
                    case 'partial-export':
                        // 局部导出：导出选中的卡片和它们之间的连线
                        this.exportToPNG({ mode: 'partial', selectedCardIds: this.selectedCards });
                        break;
                    case 'add-to-asset-library':
                        {
                            const card = this.cards.find(c => c.id === cardId);
                            const assetDialog = ServiceLocator.has('assetDialog') ? ServiceLocator.get('assetDialog') : null;
                            if (card && assetDialog) {
                                assetDialog.showCreate(card);
                            }
                        }
                        break;
                }
            });
        }

        // 【新增】组右键菜单事件处理
        if (this.groupContextMenu) {
            this.groupContextMenu.addEventListener('click', (e) => {
                const groupId = this.groupContextMenuId;
                if (!groupId) return;

                // 颜色选择
                const colorOption = e.target.closest('.group-color');
                if (colorOption) {
                    this.changeGroupColor(groupId, colorOption.dataset.color);
                    this.hideGroupContextMenu();
                    return;
                }

                // 线条粗细选择
                const widthOption = e.target.closest('.border-width-option');
                if (widthOption) {
                    this.changeGroupBorderWidth(groupId, widthOption.dataset.width);
                    // 更新选中状态
                    this.groupContextMenu.querySelectorAll('.border-width-option').forEach(opt => {
                        opt.classList.toggle('selected', opt === widthOption);
                    });
                    return;
                }

                // 菜单项操作
                const menuItem = e.target.closest('.context-menu-item');
                if (!menuItem) return;

                const action = menuItem.dataset.action;
                this.hideGroupContextMenu();

                switch (action) {
                    case 'edit-label':
                        this.startEditGroupLabel(groupId);
                        break;
                    case 'ungroup':
                        this.deleteGroup(groupId);
                        break;
                }
            });
        }

        // 点击其他地方关闭右键菜单
        document.addEventListener('click', () => {
            this.hideContextMenu();
            this.hideGroupContextMenu();
            this.hideCanvasContextMenu();
        });

        // 【新增】画布右键菜单事件处理
        if (this.canvasContextMenu) {
            this.canvasContextMenu.addEventListener('click', (e) => {
                const menuItem = e.target.closest('.context-menu-item');
                if (!menuItem) return;

                const action = menuItem.dataset.action;
                this.hideCanvasContextMenu();

                switch (action) {
                    case 'create-card': {
                        // 在右键位置创建卡片
                        const rect = this.container.getBoundingClientRect();
                        const canvasX = (this.canvasContextMenuX - rect.left - this.canvas.offsetX) / this.canvas.scale;
                        const canvasY = (this.canvasContextMenuY - rect.top - this.canvas.offsetY) / this.canvas.scale;
                        const newCard = this.createCard(canvasX - 125, canvasY - 50);
                        this.selectCard(newCard.id);
                        break;
                    }
                    case 'create-ai-card-canvas': {
                        // 空白处右键创建 AI 卡片
                        const rect = this.container.getBoundingClientRect();
                        const cx = (this.canvasContextMenuX - rect.left - this.canvas.offsetX) / this.canvas.scale - 125;
                        const cy = (this.canvasContextMenuY - rect.top - this.canvas.offsetY) / this.canvas.scale - 60;
                        this.createAICardFromContext(null, cx, cy);
                        break;
                    }
                    case 'paste':
                        // 触发粘贴
                        if (this.clipboard) {
                            this.pasteCards();
                        } else {
                            this.showToast('⚠️ 剪贴板为空');
                        }
                        break;
                    case 'organize-physics':
                        // 物理整理
                        this.organizeCards();
                        break;
                    case 'organize-grid':
                        // 网格整理
                        this.organizeCardsByGrid();
                        break;
                    case 'fit-view':
                        this.fitView();
                        break;
                    case 'toggle-dark-mode':
                        // 切换暗色模式
                        this.toggleDarkMode();
                        break;
                    case 'select-all':
                        // 全选所有卡片
                        this.cards.forEach(card => {
                            this.selectedCards.add(card.id);
                        });
                        this.updateCardSelection();
                        this.showToast(`✅ 已选中 ${this.cards.length} 张卡片`);
                        break;
                }
            });
        }
    }

    // 改变卡片颜色
    changeCardColor(cardId, color) {
        const cardsToChange = this.selectedCards.has(cardId)
            ? Array.from(this.selectedCards)
            : [cardId];

        cardsToChange.forEach(id => {
            const cardEl = this.cardsLayer.querySelector(`[data-id="${id}"]`);
            this.canvasRenderer.changeCardColor(id, color, cardEl);
        });

        this.hideContextMenu();
        this.saveToStorage();
        this.triggerAutoSave();

        const count = cardsToChange.length;
        this.showToast(`🎨 已更改 ${count} 张卡片颜色`);
    }

    // 改变卡片表情标记
    changeCardEmoji(cardId, emoji) {
        const cardsToChange = this.selectedCards.has(cardId)
            ? Array.from(this.selectedCards)
            : [cardId];

        cardsToChange.forEach(id => {
            const cardEl = this.cardsLayer.querySelector(`[data-id="${id}"]`);
            this.canvasRenderer.changeCardEmoji(id, emoji, cardEl);
        });

        this.hideContextMenu();
        this.saveToStorage();
        this.triggerAutoSave();

        const count = cardsToChange.length;
        if (emoji) {
            this.showToast(`${emoji} 已标记 ${count} 张卡片`);
        } else {
            this.showToast(`✖️ 已清除 ${count} 张卡片的标记`);
        }
    }

    // 切换卡片高亮状态
    toggleCardHighlight(cardId) {
        const cardsToToggle = this.selectedCards.has(cardId)
            ? Array.from(this.selectedCards)
            : [cardId];

        cardsToToggle.forEach(id => {
            const cardEl = this.cardsLayer.querySelector(`[data-id="${id}"]`);
            this.canvasRenderer.toggleCardHighlight(id, cardEl);
        });

        this.hideContextMenu();
        this.saveToStorage();
        this.triggerAutoSave();

        const count = cardsToToggle.length;
        const firstCard = this.cards.find(c => c.id === cardsToToggle[0]);
        const isHighlighted = firstCard?.highlight;
        this.showToast(isHighlighted ? `✨ 已高亮 ${count} 张卡片` : `✨ 已取消高亮 ${count} 张卡片`);
    }

    // 显示右键菜单
    showContextMenu(cardId, x, y) {
        this.canvasRenderer.showContextMenu(cardId, x, y, this.contextMenu);
    }
    
    // 【新增】获取所有选中卡片共同所属的组（如果都在同一个组中）
    getCommonGroupForCards(cardIds) {
        if (!cardIds || cardIds.length === 0) return null;
        
        // 获取第一个卡片所属的所有组
        const firstCardGroups = this.getGroupsByCardId(cardIds[0]);
        if (firstCardGroups.length === 0) return null;
        
        // 找出所有卡片都属于的组
        for (const group of firstCardGroups) {
            const allInThisGroup = cardIds.every(cardId => group.cardIds.includes(cardId));
            if (allInThisGroup) {
                return group;
            }
        }
        
        return null;
    }

    // 隐藏右键菜单
    hideContextMenu() {
        this.canvasRenderer.hideContextMenu(this.contextMenu);
    }

    // ===== 用户体验优化函数 =====
    
    // 【优化 2】强制清理所有拖拽状态（防止卡片粘鼠标）
    forceClearDragState() {
        // 清理拖拽状态
        if (this.dragState && this.dragState.isDragging) {
            const cardEl = this.cardsLayer.querySelector(`[data-id="${this.dragState.cardId}"]`);
            if (cardEl) cardEl.style.zIndex = '';
            
            this.dragState.isDragging = false;
            this.dragState.cardId = null;
            this.dragState.isGroupDrag = false;
            this.dragState.groupId = null;
            this.dragState.isSingleGroupDrag = false;
        }
        
        // 清理调整大小状态
        if (this.resizeState && this.resizeState.isResizing) {
            this.resizeState.isResizing = false;
            this.container.classList.remove('resizing');
            this.container.style.removeProperty('--resize-cursor');
        }
        
        // 清理平移状态
        if (this.panState && this.panState.isPanning) {
            this.panState.isPanning = false;
        }
        
        // 清理连接状态
        if (this.connectorDragState) {
            this.connectorDragState = null;
        }
        
        // 重置鼠标样式
        document.body.style.cursor = '';
        this.container.style.cursor = '';
    }
    
    // 检测两个矩形是否重叠
    isOverlapping(rect1, rect2, padding = 0) {
        return !(
            rect1.x + rect1.width + padding < rect2.x ||
            rect1.x > rect2.x + rect2.width + padding ||
            rect1.y + rect1.height + padding < rect2.y ||
            rect1.y > rect2.y + rect2.height + padding
        );
    }

    // 找到不重叠的位置（使用 Separation Behavior 算法）
    // 参考：https://mikekling.com/comparing-algorithms-for-dispersing-overlapping-rectangles/
    findNonOverlappingPosition(x, y, width = 250, height = 200) {
        // 先检查原始位置是否可用
        const newRect = { x, y, width, height };
        
        // 【关键修复】如果原始位置没有重叠，直接返回，不要移动！
        if (!this.hasOverlapWithAny(newRect)) {
            return { x, y };
        }
        
        // 只有在真正重叠时，才使用分离算法找到合适位置
        // 创建临时矩形用于计算
        let tempRect = { ...newRect };
        const maxIterations = 50; // 最多迭代次数
        const minMovement = 0.5; // 最小移动距离，低于此值认为已稳定
        
        for (let iteration = 0; iteration < maxIterations; iteration++) {
            // 计算与所有现有卡片的重叠向量
            const separationVector = this.calculateSeparationVector(tempRect);
            
            // 如果没有重叠，找到了合适位置
            if (separationVector.x === 0 && separationVector.y === 0) {
                break;
            }
            
            // 移动矩形
            tempRect.x += separationVector.x;
            tempRect.y += separationVector.y;
            
            // 如果移动距离很小，认为已经稳定
            const movement = Math.sqrt(separationVector.x ** 2 + separationVector.y ** 2);
            if (movement < minMovement) {
                break;
            }
        }
        
        return { x: tempRect.x, y: tempRect.y };
    }
    
    // 计算分离向量（Separation Behavior）
    calculateSeparationVector(rect) {
        let totalX = 0;
        let totalY = 0;
        let overlapCount = 0;
        
        for (const card of this.cards) {
            const cardRect = {
                x: card.x,
                y: card.y,
                width: card.width || 250,
                height: card.height === 'auto' ? 200 : (card.height || 200)
            };
            
            // 检查是否重叠
            const overlap = this.getOverlapAmount(rect, cardRect);
            if (overlap.x > 0 && overlap.y > 0) {
                // 计算从重叠卡片中心到新卡片中心的向量
                const cardCenterX = cardRect.x + cardRect.width / 2;
                const cardCenterY = cardRect.y + cardRect.height / 2;
                const rectCenterX = rect.x + rect.width / 2;
                const rectCenterY = rect.y + rect.height / 2;
                
                // 方向向量（从重叠卡片指向新卡片）
                let dx = rectCenterX - cardCenterX;
                let dy = rectCenterY - cardCenterY;
                
                // 避免除以零
                const distance = Math.sqrt(dx * dx + dy * dy);
                if (distance > 0) {
                    dx /= distance;
                    dy /= distance;
                }
                
                // 根据重叠程度调整移动距离
                const overlapArea = overlap.x * overlap.y;
                const moveFactor = Math.sqrt(overlapArea) * 0.5;
                
                totalX += dx * moveFactor;
                totalY += dy * moveFactor;
                overlapCount++;
            }
        }
        
        // 如果有重叠，返回平均分离向量
        if (overlapCount > 0) {
            return {
                x: totalX / overlapCount,
                y: totalY / overlapCount
            };
        }
        
        return { x: 0, y: 0 };
    }
    
    // 检查矩形是否与任何卡片重叠
    hasOverlapWithAny(rect) {
        for (const card of this.cards) {
            const cardRect = {
                x: card.x,
                y: card.y,
                width: card.width || 250,
                height: card.height === 'auto' ? 200 : (card.height || 200)
            };
            
            // 不加 padding，只检查真正的重叠
            if (this.isOverlapping(rect, cardRect, 0)) {
                return true;
            }
        }
        return false;
    }
    
    // 获取两个矩形的重叠量（使用 CardUtils）
    getOverlapAmount(rect1, rect2) {
        return CardUtils.getOverlapAmount(rect1, rect2);
    }

    // 计算理想的卡片尺寸（使用 CardUtils）
    calculateOptimalCardSize(content) {
        return CardUtils.calculateOptimalCardSize(content);
    }

    createCard(x, y, options = {}) {
        return this.cardOperations.createCard(x, y, options);
    }

    deleteCard(cardId) {
        return this.cardOperations.deleteCard(cardId);
    }

    duplicateCard(cardId) {
        return this.cardOperations.duplicateCard(cardId);
    }

    findAllConnectedCards(startCardId) {
        return this.cardOperations.findAllConnectedCards(startCardId);
    }

    selectAllConnectedCards(cardId) {
        return this.cardOperations.selectAllConnectedCards(cardId);
    }

    findAllChildCards(startCardId) {
        return this.cardOperations.findAllChildCards(startCardId);
    }

    selectAllChildCards(cardId) {
        return this.cardOperations.selectAllChildCards(cardId);
    }

    duplicateSelectedCards() {
        return this.cardOperations.duplicateSelectedCards();
    }

    copySelectedCards(commandKeyDown = false) {
        if (this.canvasEvents.shouldIgnoreCardCopy(commandKeyDown)) return false;
        return this.cardOperations.copySelectedCards();
    }

    pasteCards() {
        return this.cardOperations.pasteCards();
    }

    getNearestEdge(cardEl, event) {
        return this.cardOperations.getNearestEdge(cardEl, event);
    }

    selectCard(cardId, addToSelection = false) {
        return this.cardOperations.selectCard(cardId, addToSelection);
    }

    clearSelection() {
        return this.cardOperations.clearSelection();
    }

    updateCardSelection() {
        return this.cardOperations.updateCardSelection();
    }

    findParentCard(cardId) {
        return this.cardOperations.findParentCard(cardId);
    }

    createSiblingCard() {
        return this.cardOperations.createSiblingCard();
    }

    selectCardByDirection(direction) {
        return this.cardOperations.selectCardByDirection(direction);
    }

    showCanvasContextMenu(screenX, screenY) {
        this.canvasRenderer.showCanvasContextMenu(screenX, screenY, this.canvasContextMenu);
        
        // 根据剪贴板状态更新粘贴选项
        const pasteItem = this.canvasContextMenu.querySelector('[data-action="paste"]');
        if (pasteItem) {
            if (this.clipboard) {
                pasteItem.style.opacity = '1';
                pasteItem.style.pointerEvents = 'auto';
            } else {
                pasteItem.style.opacity = '0.5';
                pasteItem.style.pointerEvents = 'none';
            }
        }
        
        // 根据暗色模式状态更新开灯/关灯文字
        const darkModeText = this.canvasContextMenu.querySelector('#canvas-dark-mode-text');
        if (darkModeText) {
            const isDark = document.body.classList.contains('dark-mode');
            darkModeText.textContent = isDark ? '💡 开灯' : '🌙 关灯';
        }

        // 根据 AI 权限显示/隐藏「新建 AI 卡片」
        const canvasAICardItem = this.canvasContextMenu.querySelector('#canvas-create-ai-card');
        if (canvasAICardItem) {
            const user = this.getCurrentUser();
            const canUseAI = PermissionChecker.canUseAIFeature(user);
            canvasAICardItem.style.display = canUseAI ? 'flex' : 'none';
        }
    }

    // 隐藏画布右键菜单
    hideCanvasContextMenu() {
        this.canvasRenderer.hideCanvasContextMenu(this.canvasContextMenu);
    }

    // 更新画布变换
    updateCanvasTransform() {
        this.canvasRenderer.updateCanvasTransform(this.canvas);
    }

    // 更新临时连线
    updateTempConnection(mouseX, mouseY) {
        // 保存当前鼠标位置
        this.connectState.currentMouseX = mouseX;
        this.connectState.currentMouseY = mouseY;

        let tempLine = this.connectionsLayer.querySelector('.connection-temp');
        if (!tempLine) {
            tempLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            tempLine.classList.add('connection-temp');
            // 【修改】插入到connections-layer的最前面，确保在所有连线下方
            this.connectionsLayer.insertBefore(tempLine, this.connectionsLayer.firstChild);
        }

        const fromCard = this.cards.find(c => c.id === this.connectState.fromCardId);
        if (!fromCard) return;

        // 使用固定的起点位置（不使用动态锚点）
        const fromPoint = this.getCardConnectorPoint(fromCard, this.connectState.fromPosition);

        // 检测目标卡片（磁吸效果）
        const hoveredCardId = this.detectHoveredCard(mouseX, mouseY);

        // 更新悬停状态
        if (hoveredCardId !== this.connectState.hoveredCardId) {
            // 移除旧的高亮
            if (this.connectState.hoveredCardId) {
                const oldHoveredEl = this.cardsLayer.querySelector(`[data-id="${this.connectState.hoveredCardId}"]`);
                if (oldHoveredEl) {
                    oldHoveredEl.classList.remove('connection-target');
                }
            }

            // 添加新的高亮
            if (hoveredCardId) {
                const newHoveredEl = this.cardsLayer.querySelector(`[data-id="${hoveredCardId}"]`);
                if (newHoveredEl) {
                    newHoveredEl.classList.add('connection-target');
                }
            }

            this.connectState.hoveredCardId = hoveredCardId;
        }

        // 【修复】正确的坐标转换：屏幕坐标 → 画布坐标
        const containerRect = this.container.getBoundingClientRect();
        const toPoint = {
            x: (mouseX - containerRect.left - this.canvas.offsetX) / this.canvas.scale,
            y: (mouseY - containerRect.top - this.canvas.offsetY) / this.canvas.scale
        };

        // 视觉反馈：悬停在目标卡片时变色
        if (hoveredCardId) {
            tempLine.classList.add('snapped');
        } else {
            tempLine.classList.remove('snapped');
        }

        // 使用简单的直线
        tempLine.setAttribute('x1', fromPoint.x);
        tempLine.setAttribute('y1', fromPoint.y);
        tempLine.setAttribute('x2', toPoint.x);
        tempLine.setAttribute('y2', toPoint.y);
    }

    // ===== 键盘事件 =====

    onKeyDown(e) {
        if (this.keyboardManager) {
            return this.keyboardManager.onKeyDown(e);
        }
        console.warn('[App] KeyboardManager 未初始化');
    }

    onKeyUp(e) {
        if (this.keyboardManager) {
            return this.keyboardManager.onKeyUp(e);
        }
        console.warn('[App] KeyboardManager 未初始化');
    }

    async onPaste(e) {
        if (this.keyboardManager) {
            return await this.keyboardManager.onPaste(e);
        }
        console.warn('[App] KeyboardManager 未初始化');
    }

    async uploadImageToStorageInBackground(file, card) {
        if (this.imageUploader) {
            return await this.imageUploader.uploadImageToStorageInBackground(file, card);
        }
        console.warn('[App] ImageUploader 未初始化');
    }

    async compressImage(file, quality, maxWidth) {
        if (this.imageUploader) {
            return await this.imageUploader.compressImage(file, quality, maxWidth);
        }
        console.warn('[App] ImageUploader 未初始化');
    }

    async uploadImageToStorage(file) {
        if (this.imageUploader) {
            return await this.imageUploader.uploadImageToStorage(file);
        }
        console.warn('[App] ImageUploader 未初始化');
    }

    initImportMindmapModal() {
        if (this.mindmapImporter) {
            return this.mindmapImporter.initImportMindmapModal();
        }
        console.warn('[App] MindmapImporter 未初始化');
    }

    showImportMindmapModal(cardId) {
        if (this.mindmapImporter) {
            return this.mindmapImporter.showImportMindmapModal(cardId);
        }
        console.warn('[App] MindmapImporter 未初始化');
    }

    hideImportMindmapModal() {
        if (this.mindmapImporter) {
            return this.mindmapImporter.hideImportMindmapModal();
        }
        console.warn('[App] MindmapImporter 未初始化');
    }

    updateImportPreview() {
        if (this.mindmapImporter) {
            return this.mindmapImporter.updateImportPreview();
        }
        console.warn('[App] MindmapImporter 未初始化');
    }

    executeImportMindmap() {
        if (this.mindmapImporter) {
            return this.mindmapImporter.executeImportMindmap();
        }
        console.warn('[App] MindmapImporter 未初始化');
    }

    async exportToPNG(options) {
        if (this.exportManager) {
            return await this.exportManager.exportToPNG(options);
        }
        console.warn('[App] ExportManager 未初始化');
    }

    organizeCards() {
        this.uiController.organizeCards();
    }

    organizeCardsByGrid() {
        this.uiController.organizeCardsByGrid();
    }

    // 初始化深色模式（从 localStorage 读取）
    initDarkMode() {
        this.uiController.initDarkMode();
    }

    // 删除连接
    deleteConnection(connId) {
        this.connections = this.connections.filter(c => c.id !== connId);

        // 【修复】删除连线的 hitbox 和实际线条
        const connEl = this.connectionsLayer.querySelector(`.connection[data-id="${connId}"]`);
        const hitboxEl = this.connectionsLayer.querySelector(`.connection-hitbox[data-id="${connId}"]`);

        if (connEl) connEl.remove();
        if (hitboxEl) hitboxEl.remove();

        this.selectedConnection = null;
        this.saveToStorage();

        this.triggerAutoSave();

        // 更新画布导览
        this.throttledUpdateNavigator();

        // 【新增】提示用户连线已删除
        this.showToast('🔗 已删除连线');
    }

    // 显示提示
    showToast(message) {
        this.notification.show({ message });
    }

    /**
     * 显示保存失败对话框（提供手动保存选项）
     * @param {Error} error - 错误对象
     */
    showSaveFailedDialog(error) {
        // 检查是否已经有保存失败对话框
        const existing = document.getElementById('save-failed-dialog');
        if (existing) {
            return; // 避免重复显示
        }

        // 创建对话框
        const dialog = document.createElement('div');
        dialog.id = 'save-failed-dialog';
        dialog.className = 'modal-overlay';
        dialog.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 10000;
        `;

        const dialogContent = document.createElement('div');
        dialogContent.className = 'modal-content';
        dialogContent.style.cssText = `
            background: white;
            border-radius: 12px;
            padding: 24px;
            max-width: 400px;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
        `;

        // 错误信息
        const errorMessage = error?.message || '未知错误';
        
        dialogContent.innerHTML = `
            <div style="text-align: center;">
                <div style="font-size: 48px; margin-bottom: 16px;">⚠️</div>
                <h3 style="margin: 0 0 12px 0; color: #333;">保存失败</h3>
                <p style="color: #666; margin: 0 0 20px 0; font-size: 14px;">
                    ${errorMessage}
                </p>
                <div style="display: flex; gap: 12px; justify-content: center;">
                    <button id="retry-save-btn" style="
                        padding: 10px 20px;
                        background: #4CAF50;
                        color: white;
                        border: none;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                    ">重试保存</button>
                    <button id="close-save-dialog-btn" style="
                        padding: 10px 20px;
                        background: #f5f5f5;
                        color: #333;
                        border: none;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                    ">稍后再试</button>
                </div>
                <p style="color: #999; margin: 16px 0 0 0; font-size: 12px;">
                    提示：您也可以使用 Ctrl+S (Mac: Cmd+S) 手动保存
                </p>
            </div>
        `;

        dialog.appendChild(dialogContent);
        document.body.appendChild(dialog);

        // 绑定事件
        const retryBtn = dialog.querySelector('#retry-save-btn');
        const closeBtn = dialog.querySelector('#close-save-dialog-btn');

        retryBtn.addEventListener('click', async () => {
            retryBtn.disabled = true;
            retryBtn.textContent = '保存中...';
            
            const success = await this.immediateSave(false);
            if (success) {
                this.showToast('✅ 保存成功');
                dialog.remove();
            } else {
                retryBtn.disabled = false;
                retryBtn.textContent = '重试保存';
                this.showToast('❌ 保存仍然失败，请检查网络连接');
            }
        });

        closeBtn.addEventListener('click', () => {
            dialog.remove();
        });

        // 点击背景关闭
        dialog.addEventListener('click', (e) => {
            if (e.target === dialog) {
                dialog.remove();
            }
        });
    }

    // 更新 AI 按钮可见性
    updateAIButtonVisibility() {
        this.uiController.updateAIButtonVisibility();
    }

    // ===== 整理卡片功能 =====
    
    // 【辅助函数】计算一组卡片的边界框
    calculateCardsBounds(cards) {
        if (!cards || cards.length === 0) {
            return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
        }
        
        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;
        
        cards.forEach(card => {
            const cardEl = this.cardsLayer.querySelector(`[data-id="${card.id}"]`);
            const width = cardEl ? cardEl.offsetWidth : (card.width || 250);
            const height = cardEl ? cardEl.offsetHeight : (card.height === 'auto' ? 150 : (card.height || 150));
            
            minX = Math.min(minX, card.x);
            minY = Math.min(minY, card.y);
            maxX = Math.max(maxX, card.x + width);
            maxY = Math.max(maxY, card.y + height);
        });
        
        return { minX, minY, maxX, maxY };
    }

    // ===== 画布导览功能 =====

    // 导览器鼠标按下
    onNavigatorMouseDown(e) {
        // 只响应左键
        if (e.button !== 0) return;

        e.preventDefault();
        e.stopPropagation();

        this.navigatorDragState = {
            isDragging: true,
            startX: e.clientX,
            startY: e.clientY,
            initialOffsetX: this.canvas.offsetX,
            initialOffsetY: this.canvas.offsetY
        };
    }

    // 导览器鼠标移动
    onNavigatorMouseMove(e) {
        if (!this.navigatorDragState.isDragging) return;

        const viewBox = this.navigatorSvg.getAttribute('viewBox');
        if (!viewBox) return;

        const [minX, minY, boundsWidth, boundsHeight] = viewBox.split(' ').map(Number);
        const navWidth = this.navigator.offsetWidth;
        const navHeight = this.navigator.offsetHeight;

        // 计算缩放比例
        const scaleX = Math.min(navWidth / boundsWidth, navHeight / boundsHeight);
        const scaleY = scaleX;

        // 计算鼠标移动的距离（在导览器坐标系中）
        const dx = e.clientX - this.navigatorDragState.startX;
        const dy = e.clientY - this.navigatorDragState.startY;

        // 将导览器的移动转换为画布的偏移
        // 导览器移动 dx 像素，相当于画布移动 dx/scale 像素
        // 但是要反方向：拖动导览器向右，视口应该向右移动，即offsetX应该减小
        const canvasDx = -(dx / scaleX) * this.canvas.scale;
        const canvasDy = -(dy / scaleY) * this.canvas.scale;

        this.canvas.offsetX = this.navigatorDragState.initialOffsetX + canvasDx;
        this.canvas.offsetY = this.navigatorDragState.initialOffsetY + canvasDy;

        this.updateCanvasTransform();
    }

    // 导览器鼠标抬起
    onNavigatorMouseUp(e) {
        if (this.navigatorDragState.isDragging) {
            this.navigatorDragState.isDragging = false;
            this.triggerAutoSave();
        }
    }

    // ===== AI 节点追问功能 =====

    /**
     * 处理 AI 追问功能的完整流程
     * 协调上下文收集、API 调用、内容渲染等步骤
     * @param {string} cardId - 节点 ID
     */
    async handleAIExpansion(cardId) {
        try {
            // 1. 获取当前节点
            const card = this.cards.find(c => c.id === cardId);
            if (!card) {
                this.showToast('❌ 节点不存在');
                return;
            }

            // 2. 检查节点深度是否达到限制（最大 10 层）- 任务 11.1
            const contextCollector = new ContextCollector();
            const cardsMap = new Map(this.cards.map(c => [c.id, c]));
            const nodeChain = contextCollector.getNodeChain(cardId, this.connections, cardsMap);
            
            // 节点链长度就是节点深度（从根节点开始计数）
            const nodeDepth = nodeChain.length;
            const MAX_DEPTH = 10;
            
            if (nodeDepth >= MAX_DEPTH) {
                this.showToast(`❌ 节点层级已达上限（${MAX_DEPTH} 层），无法继续扩展`);
                console.warn(`[AI Expansion] 节点深度达到限制: ${nodeDepth} 层`);
                return;
            }

            // 3. 显示追问对话框
            if (!this.aiExpansionDialog) {
                this.showToast('❌ AI 追问功能未初始化');
                return;
            }

            this.aiExpansionDialog.show(card);

            // 4. 移除旧的事件监听器（如果存在）
            if (this.aiExpansionDialog.generateBtn._boundHandler) {
                this.aiExpansionDialog.generateBtn.removeEventListener('click', this.aiExpansionDialog.generateBtn._boundHandler);
            }

            // 5. 绑定新的生成按钮点击事件（使用当前的 cardId）
            const handler = async () => {
                await this.executeAIExpansion(cardId);
            };
            this.aiExpansionDialog.generateBtn._boundHandler = handler;
            this.aiExpansionDialog.generateBtn.addEventListener('click', handler);
            
        } catch (error) {
            console.error('[AI Expansion] 处理 AI 追问失败:', error);
            this.showToast('❌ ' + error.message);
        }
    }

    /**
     * 执行 AI 追问生成
     * @param {string} cardId - 节点 ID
     */
    async executeAIExpansion(cardId) {
        try {
            // 1. 验证输入
            const validation = this.aiExpansionDialog.validateInput();
            if (!validation.valid) {
                this.aiExpansionDialog.showError(validation.error);
                return;
            }

            // 2. 获取用户输入
            const question = this.aiExpansionDialog.getQuestion();
            const outputFormat = this.aiExpansionDialog.getOutputFormat();

            // 3. 显示加载状态
            this.aiExpansionDialog.showLoading();

            // 4. 再次检查目标节点是否存在（任务 11.2：并发操作处理）
            const targetCard = this.cards.find(c => c.id === cardId);
            if (!targetCard) {
                throw new Error('目标节点已被删除，无法继续生成');
            }

            // 5. 收集上下文信息
            const contextCollector = new ContextCollector();
            const context = contextCollector.collectContext(cardId, this);

            console.log('\n========== 前端上下文收集详情 ==========');
            console.log('[AI Expansion] 当前节点:', context.currentNode);
            console.log('[AI Expansion] 节点链 (从根到当前):', context.nodeChain);
            console.log('[AI Expansion] 兄弟节点:', context.siblingNodes);
            console.log('[AI Expansion] 场景:', context.scenario);
            console.log('=========================================\n');

            // 6. 检查是否登录
            if (!this.apiManager || !this.apiManager.currentUser) {
                throw new Error('请先登录');
            }

            const boardId = this.apiManager.currentBoardId;
            if (!boardId) {
                throw new Error('请先保存白板');
            }

            console.log('[AI Expansion] 开始调用 API...');
            const result = await this.apiManager.expandNode({
                boardId,
                cardId,
                question,
                outputFormat,
                context
            });

            console.log('[AI Expansion] API 调用成功:', result);

            // 9. 生成完成后再次检查目标节点（任务 11.2：并发操作处理）
            const targetCardAfterGeneration = this.cards.find(c => c.id === cardId);
            if (!targetCardAfterGeneration) {
                console.warn('[AI Expansion] 目标节点在生成过程中被删除');
                this.showToast('⚠️ 目标节点已被删除，已取消生成操作');
                this.aiExpansionDialog.hide();
                return;
            }

            // 10. 关闭对话框
            this.aiExpansionDialog.hide();

            // 11. 渲染结果
            if (!this.aiExpansionRenderer) {
                this.aiExpansionRenderer = new AIExpansionRenderer();
            }

            const createdCardIds = await this.aiExpansionRenderer.render(
                result.data,
                outputFormat,
                cardId,
                this
            );

            console.log('[AI Expansion] 渲染完成，创建了', createdCardIds.length, '个卡片');

            // 12. 显示成功提示
            if (outputFormat === 'mindmap') {
                this.showToast(`✅ 已生成 ${createdCardIds.length} 个子节点`);
            } else {
                this.showToast('✅ 已生成文本内容');
            }

            // 13. 更新导航器
            this.throttledUpdateNavigator();

            // 14. 等待一段时间后检查保存状态
            setTimeout(() => {
                if (this.hasUnsavedAIContent) {
                    console.warn('[AI Expansion] 检测到未保存的 AI 内容，提示用户');
                    this.showToast('💾 正在保存到云端...');
                }
            }, 2000);

        } catch (error) {
            console.error('[AI Expansion] 执行 AI 追问失败:', error);
            
            // 任务 11.3：配置错误处理 - 检测特定的错误类型
            let errorMessage = error.message || 'AI 生成失败，请稍后重试';
            
            // 检测 AI API 配置错误
            if (error.message && (
                error.message.includes('API') || 
                error.message.includes('配置') ||
                error.message.includes('ZHIPU') ||
                error.message.includes('DEEPSEEK') ||
                error.message.includes('401') ||
                error.message.includes('403')
            )) {
                errorMessage = 'AI 服务配置异常，请联系管理员检查 API 配置';
            }
            
            // 检测网络错误
            if (error.message && (
                error.message.includes('网络') ||
                error.message.includes('Network') ||
                error.message.includes('timeout') ||
                error.message.includes('超时')
            )) {
                errorMessage = '网络连接失败，请检查网络后重试';
            }
            
            // 显示错误信息（保持对话框打开）
            this.aiExpansionDialog.showError(errorMessage);
            
            // 隐藏加载状态
            this.aiExpansionDialog.hideLoading();
        }
    }

    // ===== Supabase SaaS 集成接口 =====

    exportData() {

        return {
            cards: this.cards.map(card => ({
                id: card.id,
                type: card.type || getCardType(card),
                x: card.x,
                y: card.y,
                width: card.width,
                height: card.height,
                title: card.title,
                content: card.content,
                color: card.color,
                size: card.size,
                image: card.image,
                highlight: card.highlight || false,
                emoji: card.emoji || '',
                manuallyResized: card.manuallyResized || false,
                aiType: card.aiType || null,
                aiStatus: card.aiStatus || null,
                aiResult: card.aiResult || null,
                aiMetadata: card.aiMetadata || null,
                aiConfig: card.aiConfig || null
            })),
            connections: this.connections.map(conn => ({
                id: conn.id,
                from: conn.from,
                to: conn.to,
                fromPosition: conn.fromPosition,
                toPosition: conn.toPosition
            })),
            cardGroups: this.cardGroups.map(group => ({
                id: group.id,
                label: group.label,
                cardIds: group.cardIds,
                color: group.color,
                glow: group.glow,
                borderWidth: group.borderWidth
            })),
            canvas: {
                scale: this.canvas.scale,
                offsetX: this.canvas.offsetX,
                offsetY: this.canvas.offsetY
            },
            cardIdCounter: this.cardIdCounter,
            connIdCounter: this.connIdCounter,
            groupIdCounter: this.groupIdCounter
        };
    }

    importData(data, { restoring = false } = {}) {
        if (!data) {
            console.error('导入数据为空');
            return;
        }

        try {
            this._restoring = true;
            this.clearCanvas();

            const version = data.version || '1.0';
            const features = data.features || [];
            const hasAIFeatures = features.includes('ai-cards') || features.includes('workflows');

            console.log(`[Import] 导入数据版本: ${version}, 功能: ${features.join(', ')}`);

            if (data.canvas) {
                this.canvas.scale = data.canvas.scale || 1;
                this.canvas.offsetX = data.canvas.offsetX || 0;
                this.canvas.offsetY = data.canvas.offsetY || 0;
                this.updateCanvasTransform();
            }

            if (data.viewport && !data.canvas) {
                this.canvas.scale = data.viewport.zoom || 1;
                this.canvas.offsetX = data.viewport.x || 0;
                this.canvas.offsetY = data.viewport.y || 0;
                this.updateCanvasTransform();
            }

            if (data.cards && Array.isArray(data.cards)) {
                data.cards.forEach(cardData => {
                    const card = {
                        id: cardData.id,
                        type: cardData.type || null,
                        x: cardData.x,
                        y: cardData.y,
                        width: cardData.width || 250,
                        height: cardData.height || 'auto',
                        title: cardData.title || '',
                        content: cardData.content || '',
                        color: cardData.color || 'default',
                        size: cardData.size || 'medium',
                        image: cardData.image || null,
                        highlight: cardData.highlight || false,
                        emoji: cardData.emoji || '',
                        manuallyResized: cardData.manuallyResized || false,
                        aiType: cardData.aiType || null,
                        aiStatus: cardData.aiStatus || 'idle',
                        aiResult: cardData.aiResult || null,
                        aiMetadata: cardData.aiMetadata || null,
                        aiConfig: cardData.aiConfig || null
                    };
                    
                    if (!card.type) {
                        card.type = getCardType(card);
                    }

                    this.renderCard(this.coreCards.addCard(card, { skipEvent: true }));
                });

                if (data.cards.length > 0) {
                    const maxId = Math.max(...data.cards.map(c => {
                        const match = c.id.match(/card-(\d+)/);
                        return match ? parseInt(match[1]) : 0;
                    }));
                    this.cardIdCounter = maxId + 1;
                }

                const aiCards = data.cards.filter(c => c.aiType);
                if (aiCards.length > 0) {
                    console.log(`[Import] 导入了 ${aiCards.length} 个AI卡片`);
                    this.showToast(`📊 导入了 ${aiCards.length} 个AI卡片`);
                }
            }

            if (data.connections && Array.isArray(data.connections)) {
                data.connections.forEach(connData => {
                    const connection = {
                        id: connData.id,
                        from: connData.from,
                        to: connData.to,
                        fromPosition: connData.fromPosition,
                        toPosition: connData.toPosition,
                        type: connData.type || 'arrow'
                    };

                    this.connections.push(connection);
                });

                if (data.connections.length > 0) {
                    const maxId = Math.max(...data.connections.map(c => {
                        const match = c.id.match(/conn-(\d+)/);
                        return match ? parseInt(match[1]) : 0;
                    }));
                    this.connIdCounter = maxId + 1;
                }

                requestAnimationFrame(() => {
                    setTimeout(() => {
                        this.connections.forEach(conn => this.renderConnection(conn));
                        console.log(`[Import] 连接渲染完成，共 ${this.connections.length} 条连接`);
                    }, 100);
                });
            }

            const groupsData = data.cardGroups || data.groups;
            if (groupsData && Array.isArray(groupsData)) {
                console.log(`[Import] 开始导入编组，共 ${groupsData.length} 个编组`);
                groupsData.forEach(groupData => {
                    const group = {
                        id: groupData.id,
                        label: groupData.label || 'Untitled Group',
                        cardIds: groupData.cardIds || [],
                        color: groupData.color || 'blue',
                        glow: groupData.glow || false,
                        borderWidth: groupData.borderWidth || 'medium',
                        element: null
                    };

                    this.cardGroups.push(group);
                    this.renderGroup(group);
                });

                if (groupsData.length > 0) {
                    const maxId = Math.max(...groupsData.map(g => {
                        const match = g.id.match(/group-(\d+)/);
                        return match ? parseInt(match[1]) : 0;
                    }));
                    this.groupIdCounter = maxId + 1;
                }
                console.log(`[Import] 编组导入完成，当前编组数量: ${this.cardGroups.length}`);
            }

            if (data.aiSettings) {
                this.isAIEnabled = data.aiSettings.enableAI || false;
                this.defaultAIScenario = data.aiSettings.defaultScenario || 'general';
                console.log(`[Import] AI设置已恢复: 启用=${this.isAIEnabled}, 默认场景=${this.defaultAIScenario}`);
            }

            if (data.workflowStatus) {
                this.workflowStatus = data.workflowStatus;
                console.log(`[Import] 工作流状态已恢复:`, this.workflowStatus);
            }

            if (data.cardIdCounter) this.cardIdCounter = Math.max(this.cardIdCounter, data.cardIdCounter);
            if (data.connIdCounter) this.connIdCounter = data.connIdCounter;
            if (data.groupIdCounter) this.groupIdCounter = data.groupIdCounter;

            this._syncCoreManagers();
            this.updateNavigator();
            if (!restoring) this.saveToStorage();

            this.coreHistory.clear();
            this.saveToHistory();

            if (restoring) return true;
            let importMessage = '数据导入成功';
            if (hasAIFeatures) {
                importMessage += '，包含AI功能';
            }
            console.log(`[Import] ${importMessage}`);
            this.showToast(`✅ ${importMessage}`);
            
            // 【新增】数据导入完成后自动适应视图
            setTimeout(() => {
                console.log('[ImportData] 执行自动适应视图');
                this.fitView();
            }, 300);

            if (hasAIFeatures && ServiceLocator.has('websocket') && this.currentBoardId) {
                const websocket = ServiceLocator.get('websocket');
                websocket.subscribeToBoard(this.currentBoardId);
            }

        } catch (error) {
            if (restoring) throw error;
            console.error('导入数据失败:', error);
            this.showToast('❌ 导入失败: ' + error.message);
        } finally {
            this._restoring = false;
        }
    }

    /**
     * 清空画布（用于导入前清理）
     */
    clearCanvas() {
        this.coreCards.clearAll({ skipEvent: true });
        this.isSingleGroupMode = false;
        this.currentEditingCard = null;
        this.editInitialState = null;
        this.editModal?.classList.remove('show');
        if (this.editModal) this.editModal.style.display = 'none';
        this.connections = [];
        this.cardGroups = [];

        // 清空DOM
        this.cardsLayer.innerHTML = '';
        this.connectionsLayer.innerHTML = '';
        this.groupsLayer.innerHTML = '';  // 【修复】清空组层

        // 重置选择状态
        this.selectedCards.clear();
        this.selectedConnection = null;
        this.selectedGroup = null;  // 【修复】清空选中的组

        // 重置计数器
        this.cardIdCounter = 1;
        this.connIdCounter = 1;
        this.groupIdCounter = 1;  // 【修复】重置组计数器

        // 【修复】更新画布导览（清空后隐藏导览器）
        this.throttledUpdateNavigator();
    }

    renderCard(cardData) {
        const renderOptions = {
            cardTemplate: this.cardTemplate,
            bindCardEvents: this.bindCardEvents.bind(this),
            updateNavigator: this._restoring ? null : this.updateNavigator.bind(this),
            connections: this.connections,
            renderConnection: conn => { if (this.connections.includes(conn)) this.renderConnection(conn); },
            executeCard: this.executeCard.bind(this),
            cancelAICardExecution: this.cancelAICardExecution.bind(this)
        };
        
        return this.cardRegistry.render(cardData, this.cardsLayer, renderOptions);
    }
    updateNavigator() { return this.canvasNavigator?.updateNavigator(); }
    throttledUpdateNavigator() { return this.canvasNavigator?.throttledUpdateNavigator(); }
    updateNavigatorCardPositions() { return this.canvasNavigator?.updateNavigatorCardPositions(); }
    updateNavigatorViewport() { return this.canvasNavigator?.updateNavigatorViewport(); }
    bindCardEvents(cardEl, cardData) { return this.cardEvents?.bindCardEvents(cardEl, cardData); }
    startConnection(cardId, position) { return this.connectionManager?.startConnection(cardId, position); }
    completeConnection(toCardId, toPosition) { return this.connectionManager?.completeConnection(toCardId, toPosition); }
    cancelConnection() { return this.connectionManager?.cancelConnection(); }
    detectHoveredCard(mouseX, mouseY) { return this.connectionManager?.detectHoveredCard(mouseX, mouseY); }
    calculateOptimalPosition(sourceCard, targetCard, sourceEl, targetEl) { return this.connectionManager?.calculateOptimalPosition(sourceCard, targetCard, sourceEl, targetEl); }
    createConnection(fromId, toId, fromPos, toPos, options) { return this.connectionManager?.createConnection(fromId, toId, fromPos, toPos, options); }
    renderConnection(conn) { return this.connectionManager?.renderConnection(conn); }
    getCardConnectorPoint(card, position, cardEl) { return this.connectionManager?.getCardConnectorPoint(card, position, cardEl); }
    getTangentDirection(position, reverse) { return this.connectionManager?.getTangentDirection(position, reverse); }
    getAngleBetweenTangents(t1, t2) { return this.connectionManager?.getAngleBetweenTangents(t1, t2); }
    createPathData(from, to, fromPosition, toPosition) { return this.connectionManager?.createPathData(from, to, fromPosition, toPosition); }
    updateAllConnections() { return this.connectionManager?.updateAllConnections(); }
    selectConnection(connId) { return this.connectionManager?.selectConnection(connId); }
    updateConnectionSelection() { return this.connectionManager?.updateConnectionSelection(); }
    saveToStorage(force) { return this.dataManager?.saveToStorage(force); }
    saveToHistory() { return this.dataManager?.saveToHistory(); }
    restoreFromHistory(state) { return this.dataManager?.restoreFromHistory(state); }
    loadFromStorage() { return this.dataManager?.loadFromStorage(); }
    fitView() { return this.dataManager?.fitView(); }
    toggleDarkMode() { return this.dataManager?.toggleDarkMode(); }

    undo() {
        if (this.dataManager) {
            const result = this.dataManager.undo();
            this._syncCoreManagers();
            return result;
        }
    }

    redo() {
        if (this.dataManager) {
            const result = this.dataManager.redo();
            this._syncCoreManagers();
            return result;
        }
    }

    _syncCoreManagers() {
        // Card event handlers keep the live array reference while dragging.
        this.coreCards.groups = this.cardGroups.map(group => ({ ...group }));
        this.coreSelection.clearSelection({ skipEvent: true });
        this.selectedCards.forEach(id => {
            this.coreSelection.select(id, { skipEvent: true, mode: 'add' });
        });
    }

    canCreateNewGroup(cardIds) { return this.groupManager?.canCreateNewGroup(cardIds); }
    createGroup(cardIds) { return this.groupManager?.createGroup(cardIds); }
    getGroupsByCardId(cardId) { return this.groupManager?.getGroupsByCardId(cardId); }
    calculateGroupBounds(cardIds) { return this.groupManager?.calculateGroupBounds(cardIds); }
    renderGroup(groupData) { return this.groupManager?.renderGroup(groupData); }
    deleteGroup(groupId) { return this.groupManager?.deleteGroup(groupId); }
    updateGroupBounds(groupId) { return this.groupManager?.updateGroupBounds(groupId); }
    getGroupByCardId(cardId) { return this.groupManager?.getGroupByCardId(cardId); }
    addCardToGroup(cardId, groupId) { return this.groupManager?.addCardToGroup(cardId, groupId); }
    removeCardFromGroup(cardId, groupId) { return this.groupManager?.removeCardFromGroup(cardId, groupId); }
    selectGroup(groupId) { return this.groupManager?.selectGroup(groupId); }
    selectSingleGroup(groupId) { return this.groupManager?.selectSingleGroup(groupId); }
    getConnectedGroups(groupId) { return this.groupManager?.getConnectedGroups(groupId); }
    updateGroupSelection() { return this.groupManager?.updateGroupSelection(); }
    updateSingleGroupSelection(groupId) { return this.groupManager?.updateSingleGroupSelection(groupId); }
    bindGroupEvents(groupEl, groupData) { return this.groupManager?.bindGroupEvents(groupEl, groupData); }
    showGroupContextMenu(groupId, x, y) { return this.groupManager?.showGroupContextMenu(groupId, x, y); }
    hideGroupContextMenu() { return this.groupManager?.hideGroupContextMenu(); }
    changeGroupColor(groupId, color) { return this.groupManager?.changeGroupColor(groupId, color); }
    changeGroupBorderWidth(groupId, width) { return this.groupManager?.changeGroupBorderWidth(groupId, width); }
    startEditGroupLabel(groupId) { return this.groupManager?.startEditGroupLabel(groupId); }
    finishEditGroupLabel(groupId) { return this.groupManager?.finishEditGroupLabel(groupId); }
    initEditModal() { return this.editModalHandler?.initEditModal(); }
    openEditModal(cardId) { return this.editModalHandler?.openEditModal(cardId); }
    openEditModalInternal(cardId) { return this.editModalHandler?.openEditModalInternal(cardId); }
    syncEditToCard() { return this.editModalHandler?.syncEditToCard(); }
    syncColorToCard() { return this.editModalHandler?.syncColorToCard(); }
    hasEditChanges() { return this.editModalHandler?.hasEditChanges(); }
    closeEditModal() { return this.editModalHandler?.closeEditModal(); }
    saveEditModal() { return this.editModalHandler?.saveEditModal(); }
    async executeCard(cardId) { return this.aiExecutor?.executeCard(cardId); }
    async executeAICard(cardId) { return this.aiExecutor?.executeAICard(cardId); }
    cancelAICardExecution(cardId) { return this.aiExecutor?.cancelAICardExecution(cardId); }
    createAICardFromContext(sourceCardId, canvasX, canvasY) { return this.aiExecutor?.createAICardFromContext(sourceCardId, canvasX, canvasY); }
    updateAICardStatus(cardId, status, errorMessage) { return this.aiExecutor?.updateAICardStatus(cardId, status, errorMessage); }
    rerenderCard(cardId) { return this.aiExecutor?.rerenderCard(cardId); }
    createAIResultCard(sourceCardId, resultData) { return this.aiExecutor?.createAIResultCard(sourceCardId, resultData); }
    showImagePickerPanel(cardId, imageUrls) { return this.aiExecutor?.showImagePickerPanel(cardId, imageUrls); }
    addImageToCard(cardId, imageUrl) { return this.aiExecutor?.addImageToCard(cardId, imageUrl); }
    createAIImageResultCard(sourceCardId, imageUrl) { return this.aiExecutor?.createAIImageResultCard(sourceCardId, imageUrl); }
    onCanvasMouseDown(e) { return this.canvasEvents?.onCanvasMouseDown(e); }
    onCanvasMouseMove(e) { return this.canvasEvents?.onCanvasMouseMove(e); }
    onCanvasMouseUp(e) { return this.canvasEvents?.onCanvasMouseUp(e); }
    onCanvasWheel(e) { return this.canvasEvents?.onCanvasWheel(e); }
    onCanvasClick(e) { return this.canvasEvents?.onCanvasClick(e); }
    onCanvasContextMenu(e) { return this.canvasEvents?.onCanvasContextMenu(e); }
    onCanvasDoubleClick(e) { return this.canvasEvents?.onCanvasDoubleClick(e); }

}

function registerServiceWorker() {
    const isDev = window.location.hostname === 'localhost' || 
                  window.location.hostname === '127.0.0.1' ||
                  window.location.hostname.includes('dev.');
    
    if (isDev) {
        console.log('[PWA] 开发环境，跳过 Service Worker 注册');
        return;
    }
    
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js')
            .then((registration) => {
                console.log('[PWA] Service Worker 注册成功:', registration.scope);
                registration.addEventListener('updatefound', () => {
                    const newWorker = registration.installing;
                    console.log('[PWA] 发现新版本，正在安装...');
                    newWorker.addEventListener('statechange', () => {
                        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                            console.log('[PWA] 新版本已就绪，刷新页面以更新');
                        }
                    });
                });
            })
            .catch((error) => {
                console.error('[PWA] Service Worker 注册失败:', error);
            });
    }
}

console.log('[App] 所有模块已集成到 SuperBoard');

document.addEventListener('DOMContentLoaded', () => {
    const superBoard = new SuperBoard();
    
    ServiceLocator.register('board', superBoard);
    ServiceLocator.register('exportData', () => superBoard.exportData());
    ServiceLocator.register('importData', (data) => superBoard.importData(data));
    ServiceLocator.register('clearCanvas', () => superBoard.clearCanvas());
    ServiceLocator.register('permissionChecker', PermissionChecker);

    const readOnlyMode = new ReadOnlyMode(superBoard._facade);
    const responsiveUI = new ResponsiveUI(superBoard._facade);
    const touchManager = new TouchManager(superBoard._facade);
    
    ServiceLocator.register('readOnlyMode', readOnlyMode);
    ServiceLocator.register('responsiveUI', responsiveUI);
    ServiceLocator.register('touchManager', touchManager);

    if (superBoard.apiManager?.localDesktop) superBoard.apiManager.start(superBoard);
    else registerServiceWorker();

    const aiCardBtn = document.getElementById('aiCardBtn');
    if (aiCardBtn) {
        aiCardBtn.addEventListener('click', () => {
            const centerX = (-superBoard.canvas.offsetX + window.innerWidth / 2) / superBoard.canvas.scale - 125;
            const centerY = (-superBoard.canvas.offsetY + (window.innerHeight - 64) / 2) / superBoard.canvas.scale - 100;
            
            const aiCard = superBoard.createAICard(centerX, centerY, 'ai-prompt');
            if (aiCard) {
                superBoard.selectCard(aiCard.id);
                superBoard.showToast('🤖 已创建 AI 提示卡片');
            }
        });
    }

    ServiceLocator.register('appReady', true);
    console.log('[App] 应用初始化完成，服务已注册到 ServiceLocator');
});

const debug = {
    interactions: () => debugHelper?.getHistory('ai-interaction'),
    contexts: () => debugHelper?.getHistory('ai-context'),
    export: () => {
        const data = {
            interactions: debugHelper?.getHistory('ai-interaction') || [],
            contexts: debugHelper?.getHistory('ai-context') || [],
            exportTime: new Date().toISOString()
        };
        
        const blob = new Blob([JSON.stringify(data, null, 2)], {
            type: 'application/json'
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ai-debug-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        console.log('✅ 已导出调试数据');
    },
    clear: () => {
        localStorage.removeItem('debug-ai-interaction');
        localStorage.removeItem('debug-ai-context');
        console.log('✅ 已清空调试数据');
    }
};

ServiceLocator.register('debug', debug);

console.log('[App] 调试工具已加载，可通过 ServiceLocator.get("debug") 访问');

// ===== AI 卡片功能扩展 =====

// 扩展 SuperBoard 类，添加 AI 卡片相关方法
Object.assign(SuperBoard.prototype, {
    /**
     * 创建 AI 卡片
     * @param {number} x - X 坐标
     * @param {number} y - Y 坐标
     * @param {string} aiType - AI 卡片类型: 'ai-prompt', 'ai-result'
     * @param {Object} options - 其他选项
     * @returns {Object} 创建的卡片对象
     */
    createAICard(x, y, aiType, options = {}) {
        const user = this.apiManager?.currentUser;
        
        if (!PermissionChecker.canUseAIFeature(user)) {
            this.showToast('⚠️ 请先登录');
            return null;
        }

        const defaults = getAICardDefaults(aiType);

        const cardOptions = {
            ...defaults,
            ...options,
            aiType: aiType,
            aiStatus: 'draft',
            aiResult: null,
            aiMetadata: {
                createdAt: new Date().toISOString(),
                version: '1.0'
            }
        };

        // 创建卡片
        const card = this.createCard(x, y, cardOptions);
        
        console.log(`[AI Card] 创建 ${aiType} 卡片:`, card.id);
        return card;
    }
});

// 扩展 updateAIButtonVisibility 方法以支持 AI 卡片按钮
const originalUpdateAIButtonVisibility = SuperBoard.prototype.updateAIButtonVisibility;
SuperBoard.prototype.updateAIButtonVisibility = function() {
    // 调用原始方法
    if (originalUpdateAIButtonVisibility) {
        originalUpdateAIButtonVisibility.call(this);
    }

    // 更新 AI 卡片按钮可见性
    const aiCardBtn = document.getElementById('aiCardBtn');
    
    if (!aiCardBtn) {
        console.log('[AI] AI 卡片按钮元素未找到');
        return;
    }

    const user = this.apiManager?.currentUser;
    const board = this._deps.currentBoard ?? this.currentBoard;

    console.log('[AI] 检查 AI 卡片按钮可见性:', {
        user: user?.email,
        board: board,
        isAIBoard: board?.isAIBoard || board?.is_ai_board,
        isAdmin: PermissionChecker.isAdmin(user?.email)
    });

    // 检查是否可以使用 AI 功能
    const canUse = PermissionChecker.canUseAIFeature(user);
    
    console.log('[AI] AI 卡片按钮可见性结果:', canUse);
    aiCardBtn.style.display = canUse ? 'inline-block' : 'none';
};

function safeUpdateAIButtonVisibility() {
    if (ServiceLocator.has('board')) {
        const board = ServiceLocator.get('board');
        if (typeof board.updateAIButtonVisibility === 'function') {
            board.updateAIButtonVisibility();
        }
    }
}

function setupUserChangeListener() {
    const checkApi = setInterval(() => {
        if (ServiceLocator.has('api')) {
            clearInterval(checkApi);
            const api = ServiceLocator.get('api');
            safeUpdateAIButtonVisibility();
            
            const originalOnUserChange = api.onUserChange;
            api.onUserChange = function(user) {
                if (originalOnUserChange) {
                    originalOnUserChange.call(this, user);
                }
                setTimeout(safeUpdateAIButtonVisibility, 100);
            };
        }
    }, 100);
}

setupUserChangeListener();

