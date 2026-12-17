/**
 * @module board-facade.js
 * @description
 *   1. 过渡门面：让旧代码的 this.board.xxx 继续工作
 *   2. 背后分发给正确的管理器模块
 *   3. 后续逐个模块改造后，门面逐步废弃
 * @入口 BoardFacade 类
 * @核心能力 解耦子模块与 SuperBoard 的直接依赖，支持渐进式重构
 */

export class BoardFacade {
    constructor(board) {
        this._board = board;
    }

    get(key) {
        return this._board[key];
    }

    set(key, value) {
        this._board[key] = value;
    }

    get snapStateManager() { return this._board.snapStateManager; }
    get presentationMode() { return this._board.presentationMode; }
    get readOnlyMode() { return this._board.readOnlyMode; }
    get lineStyle() { return this._board.lineStyle; }
    get maxHistorySize() { return this._board.maxHistorySize; }
    get editModal() { return this._board.editModal; }
    set editModal(v) { this._board.editModal = v; }
    get editTitleInput() { return this._board.editTitleInput; }
    set editTitleInput(v) { this._board.editTitleInput = v; }
    get editContentInput() { return this._board.editContentInput; }
    set editContentInput(v) { this._board.editContentInput = v; }
    get navigator() { return this._board.navigator; }
    get navigatorSvg() { return this._board.navigatorSvg; }
    get navigatorContainer() { return this._board.navigatorContainer; }
    get navigatorCanvas() { return this._board.navigatorCanvas; }
    get navigatorViewport() { return this._board.navigatorViewport; }
    get imageUrlToJpegBase64() { return this._board.imageUrlToJpegBase64?.bind(this._board); }
    get showSaveFailedDialog() { return this._board.showSaveFailedDialog?.bind(this._board); }
    get updateAIButtonVisibility() { return this._board.updateAIButtonVisibility?.bind(this._board); }
    get changeCardColor() { return this._board.changeCardColor?.bind(this._board); }
    get changeCardEmoji() { return this._board.changeCardEmoji?.bind(this._board); }
    get toggleCardHighlight() { return this._board.toggleCardHighlight?.bind(this._board); }
    get handleAIExpansion() { return this._board.handleAIExpansion?.bind(this._board); }
    get executeAIExpansion() { return this._board.executeAIExpansion?.bind(this._board); }
    get onKeyDown() { return this._board.onKeyDown?.bind(this._board); }
    get onKeyUp() { return this._board.onKeyUp?.bind(this._board); }
    get onPaste() { return this._board.onPaste?.bind(this._board); }
    get onNavigatorMouseDown() { return this._board.onNavigatorMouseDown?.bind(this._board); }
    get onNavigatorMouseMove() { return this._board.onNavigatorMouseMove?.bind(this._board); }
    get onNavigatorMouseUp() { return this._board.onNavigatorMouseUp?.bind(this._board); }
    get initDarkMode() { return this._board.initDarkMode?.bind(this._board); }
    get exportToPNG() { return this._board.exportToPNG?.bind(this._board); }
    get organizeCards() { return this._board.organizeCards?.bind(this._board); }
    get organizeCardsByGrid() { return this._board.organizeCardsByGrid?.bind(this._board); }
    get showImportMindmapModal() { return this._board.showImportMindmapModal?.bind(this._board); }
    get hideImportMindmapModal() { return this._board.hideImportMindmapModal?.bind(this._board); }
    get updateImportPreview() { return this._board.updateImportPreview?.bind(this._board); }
    get executeImportMindmap() { return this._board.executeImportMindmap?.bind(this._board); }
    get initImportMindmapModal() { return this._board.initImportMindmapModal?.bind(this._board); }
    get uploadImageToStorage() { return this._board.uploadImageToStorage?.bind(this._board); }
    get uploadImageToStorageInBackground() { return this._board.uploadImageToStorageInBackground?.bind(this._board); }
    get compressImage() { return this._board.compressImage?.bind(this._board); }

    get eventBus() { return this._board.eventBus; }
    get coreCards() { return this._board.coreCards; }
    get coreViewport() { return this._board.coreViewport; }
    get coreSelection() { return this._board.coreSelection; }
    get coreHistory() { return this._board.coreHistory; }
    get cardRegistry() { return this._board.cardRegistry; }
    get cardOperations() { return this._board.cardOperations; }
    get cardEvents() { return this._board.cardEvents; }
    get canvasRenderer() { return this._board.canvasRenderer; }
    get canvasNavigator() { return this._board.canvasNavigator; }
    get uiController() { return this._board.uiController; }
    get connectionManager() { return this._board.connectionManager; }
    get dataManager() { return this._board.dataManager; }
    get groupManager() { return this._board.groupManager; }
    get editModalHandler() { return this._board.editModalHandler; }
    get aiExecutor() { return this._board.aiExecutor; }
    get canvasEvents() { return this._board.canvasEvents; }
    get keyboardManager() { return this._board.keyboardManager; }
    get imageUploader() { return this._board.imageUploader; }
    get mindmapImporter() { return this._board.mindmapImporter; }
    get exportManager() { return this._board.exportManager; }
    get layoutManager() { return this._board.layoutManager; }
    get batchManager() { return this._board.batchManager; }
    get throttleManager() { return this._board.throttleManager; }
    get elementCache() { return this._board.elementCache; }
    get notification() { return this._board.notification; }

    get cards() { return this._board.cards; }
    set cards(v) { this._board.cards = v; }
    get connections() { return this._board.connections; }
    set connections(v) { this._board.connections = v; }
    get cardGroups() { return this._board.cardGroups; }
    set cardGroups(v) { this._board.cardGroups = v; }
    get canvas() { return this._board.canvas; }
    set canvas(v) { this._board.canvas = v; }
    get selectedCards() { return this._board.selectedCards; }
    set selectedCards(v) { this._board.selectedCards = v; }
    get selectedConnection() { return this._board.selectedConnection; }
    set selectedConnection(v) { this._board.selectedConnection = v; }
    get selectedGroup() { return this._board.selectedGroup; }
    set selectedGroup(v) { this._board.selectedGroup = v; }
    get isSingleGroupMode() { return this._board.isSingleGroupMode; }
    set isSingleGroupMode(v) { this._board.isSingleGroupMode = v; }
    get isSaving() { return this._board.isSaving; }
    set isSaving(v) { this._board.isSaving = v; }
    get _isAnimating() { return this._board._isAnimating; }
    set _isAnimating(v) { this._board._isAnimating = v; }
    get isOrganizing() { return this._board.isOrganizing; }
    set isOrganizing(v) { this._board.isOrganizing = v; }
    get isSpacePressed() { return this._board.isSpacePressed; }
    set isSpacePressed(v) { this._board.isSpacePressed = v; }
    get isBoxSelecting() { return this._board.isBoxSelecting; }
    set isBoxSelecting(v) { this._board.isBoxSelecting = v; }
    get boxSelectionStart() { return this._board.boxSelectionStart; }
    set boxSelectionStart(v) { this._board.boxSelectionStart = v; }
    get boxSelectionEnd() { return this._board.boxSelectionEnd; }
    set boxSelectionEnd(v) { this._board.boxSelectionEnd = v; }
    get cardIdCounter() { return this._board.cardIdCounter; }
    set cardIdCounter(v) { this._board.cardIdCounter = v; }
    get connIdCounter() { return this._board.connIdCounter; }
    set connIdCounter(v) { this._board.connIdCounter = v; }
    get groupIdCounter() { return this._board.groupIdCounter; }
    set groupIdCounter(v) { this._board.groupIdCounter = v; }
    get clipboard() { return this._board.clipboard; }
    set clipboard(v) { this._board.clipboard = v; }
    get clipboardCount() { return this._board.clipboardCount; }
    set clipboardCount(v) { this._board.clipboardCount = v; }
    get clipboardTimestamp() { return this._board.clipboardTimestamp; }
    set clipboardTimestamp(v) { this._board.clipboardTimestamp = v; }
    get currentEditingCard() { return this._board.currentEditingCard; }
    set currentEditingCard(v) { this._board.currentEditingCard = v; }
    get editInitialState() { return this._board.editInitialState; }
    set editInitialState(v) { this._board.editInitialState = v; }
    get selectedColor() { return this._board.selectedColor; }
    set selectedColor(v) { this._board.selectedColor = v; }
    get editModalOpenTime() { return this._board.editModalOpenTime; }
    set editModalOpenTime(v) { this._board.editModalOpenTime = v; }
    get contextMenuCardId() { return this._board.contextMenuCardId; }
    set contextMenuCardId(v) { this._board.contextMenuCardId = v; }
    get canvasContextMenuX() { return this._board.canvasContextMenuX; }
    set canvasContextMenuX(v) { this._board.canvasContextMenuX = v; }
    get canvasContextMenuY() { return this._board.canvasContextMenuY; }
    set canvasContextMenuY(v) { this._board.canvasContextMenuY = v; }
    get groupContextMenuId() { return this._board.groupContextMenuId; }
    set groupContextMenuId(v) { this._board.groupContextMenuId = v; }
    get isEditingGroupLabel() { return this._board.isEditingGroupLabel; }
    set isEditingGroupLabel(v) { this._board.isEditingGroupLabel = v; }
    get hasUnsavedAIContent() { return this._board.hasUnsavedAIContent; }
    set hasUnsavedAIContent(v) { this._board.hasUnsavedAIContent = v; }
    get uploadingCount() { return this._board.uploadingCount; }
    set uploadingCount(v) { this._board.uploadingCount = v; }
    get windowJustFocused() { return this._board.windowJustFocused; }
    set windowJustFocused(v) { this._board.windowJustFocused = v; }
    get _aiAbortControllers() { return this._board._aiAbortControllers; }
    set _aiAbortControllers(v) { this._board._aiAbortControllers = v; }
    get _streamingWorkflowCardId() { return this._board._streamingWorkflowCardId; }
    set _streamingWorkflowCardId(v) { this._board._streamingWorkflowCardId = v; }
    get _skipNextClickClear() { return this._board._skipNextClickClear; }
    set _skipNextClickClear(v) { this._board._skipNextClickClear = v; }
    get zoomEndTimer() { return this._board.zoomEndTimer; }
    set zoomEndTimer(v) { this._board.zoomEndTimer = v; }

    get container() { return this._board.container; }
    get cardsLayer() { return this._board.cardsLayer; }
    get connectionsLayer() { return this._board.connectionsLayer; }
    get groupsLayer() { return this._board.groupsLayer; }
    get cardTemplate() { return this._board.cardTemplate; }
    get selectionBox() { return this._board.selectionBox; }
    get groupTemplate() { return this._board.groupTemplate; }
    get groupContextMenu() { return this._board.groupContextMenu; }
    get canvasContextMenu() { return this._board.canvasContextMenu; }

    get dragState() { return this._board.dragState; }
    set dragState(v) { this._board.dragState = v; }
    get connectState() { return this._board.connectState; }
    set connectState(v) { this._board.connectState = v; }
    get connectorDragState() { return this._board.connectorDragState; }
    set connectorDragState(v) { this._board.connectorDragState = v; }
    get panState() { return this._board.panState; }
    set panState(v) { this._board.panState = v; }
    get resizeState() { return this._board.resizeState; }
    set resizeState(v) { this._board.resizeState = v; }
    get navigatorDragState() { return this._board.navigatorDragState; }
    set navigatorDragState(v) { this._board.navigatorDragState = v; }

    get _deps() { return this._board._deps; }
    get currentBoard() { return this._board.currentBoard; }

    get apiManager() { return this._board.apiManager; }
    get supabaseManager() { return this._board.supabaseManager; }

    get history() { return this._board.history; }
    set history(v) { this._board.history = v; }
    get historyIndex() { return this._board.historyIndex; }
    set historyIndex(v) { this._board.historyIndex = v; }

    showToast(msg, type, duration) { return this._board.showToast(msg, type, duration); }
    showLoadingOverlay() { return this._board.showLoadingOverlay(); }
    hideLoadingOverlay() { return this._board.hideLoadingOverlay(); }
    triggerAutoSave() { return this._board.triggerAutoSave(); }
    immediateSave(showToast) { return this._board.immediateSave(showToast); }
    getCurrentUser() { return this._board.getCurrentUser(); }
    getViewportSize() { return this._board.getViewportSize(); }
    saveToStorage(force) { return this._board.saveToStorage(force); }
    hasEditChanges() { return this._board.hasEditChanges(); }
    saveEditModal() { return this._board.saveEditModal(); }
    createGroup(ids) { return this._board.createGroup(ids); }
    deleteGroup(id) { return this._board.deleteGroup(id); }
    selectGroup(id) { return this._board.selectGroup(id); }
    saveToHistory() { return this._board.saveToHistory(); }
    renderCard(card) { return this._board.renderCard(card); }
    renderGroup(group) { return this._board.renderGroup(group); }
    renderConnection(conn) { return this._board.renderConnection(conn); }
    rerenderCard(card) { return this._board.rerenderCard(card); }
    updateCanvasTransform(data) { return this._board.updateCanvasTransform(data); }
    updateCardSelection() { return this._board.updateCardSelection(); }
    updateConnectionSelection() { return this._board.updateConnectionSelection(); }
    updateGroupSelection() { return this._board.updateGroupSelection(); }
    updateAllConnections() { return this._board.updateAllConnections(); }
    updateNavigator() { return this._board.updateNavigator(); }
    throttledUpdateNavigator() { return this._board.throttledUpdateNavigator(); }
    updateNavigatorCardPositions() { return this._board.updateNavigatorCardPositions(); }
    updateNavigatorViewport() { return this._board.updateNavigatorViewport(); }
    calculateOptimalCardSize(card) { return this._board.calculateOptimalCardSize(card); }
    calculateCardsBounds(cards) { return this._board.calculateCardsBounds(cards); }
    getNearestEdge(cardId, targetCard) { return this._board.getNearestEdge(cardId, targetCard); }
    getCardConnectorPoint(...args) { return this._board.getCardConnectorPoint(...args); }
    createPathData(...args) { return this._board.createPathData(...args); }
    calculateOptimalPosition(...args) { return this._board.calculateOptimalPosition(...args); }
    autoResizeTitleCard(cardId) { return this._board.autoResizeTitleCard(cardId); }
    showContextMenu(cardId, x, y, menu) { return this._board.showContextMenu(cardId, x, y, menu); }
    hideContextMenu(menu) { return this._board.hideContextMenu(menu); }
    showCanvasContextMenu(x, y, menu) { return this._board.showCanvasContextMenu(x, y, menu); }
    hideCanvasContextMenu(menu) { return this._board.hideCanvasContextMenu(menu); }
    getCommonGroupForCards(ids) { return this._board.getCommonGroupForCards(ids); }
    canCreateNewGroup(ids) { return this._board.canCreateNewGroup(ids); }
    getGroupsByCardId(cardId) { return this._board.getGroupsByCardId(cardId); }
    addCardToGroup(cardId, groupId) { return this._board.addCardToGroup(cardId, groupId); }
    removeCardFromGroup(cardId, groupId) { return this._board.removeCardFromGroup(cardId, groupId); }
    updateGroupBounds(groupId) { return this._board.updateGroupBounds(groupId); }
    calculateGroupBounds(group) { return this._board.calculateGroupBounds(group); }
    fitView() { return this._board.fitView(); }
    openEditModal(card) { return this._board.openEditModal(card); }
    closeEditModal() { return this._board.closeEditModal(); }
    clearCanvas() { return this._board.clearCanvas(); }
    exportData() { return this._board.exportData(); }
    importData(data) { return this._board.importData(data); }
    loadFromStorage() { return this._board.loadFromStorage(); }
    forceClearDragState() { return this._board.forceClearDragState(); }
    isOverlapping(...args) { return this._board.isOverlapping(...args); }
    findNonOverlappingPosition(...args) { return this._board.findNonOverlappingPosition(...args); }
    bindCardEvents(el, card) { return this._board.bindCardEvents(el, card); }
    startConnection(fromId, fromPos) { return this._board.startConnection(fromId, fromPos); }
    updateTempConnection(x, y) { return this._board.updateTempConnection(x, y); }
    cancelConnection() { return this._board.cancelConnection(); }
    completeConnection(fromId, toId) { return this._board.completeConnection(fromId, toId); }
    deleteConnection(id) { return this._board.deleteConnection(id); }
    getConnectedGroups(cardId) { return this._board.getConnectedGroups(cardId); }
    selectAllConnectedCards(cardId) { return this._board.selectAllConnectedCards(cardId); }
    findAllConnectedCards(cardId) { return this._board.findAllConnectedCards(cardId); }
    findAllChildCards(cardId) { return this._board.findAllChildCards(cardId); }
    selectAllChildCards(cardId) { return this._board.selectAllChildCards(cardId); }
    createCard(...args) { return this._board.createCard(...args); }
    deleteCard(...args) { return this._board.deleteCard(...args); }
    duplicateCard(...args) { return this._board.duplicateCard(...args); }
    duplicateSelectedCards(...args) { return this._board.duplicateSelectedCards(...args); }
    copySelectedCards(...args) { return this._board.copySelectedCards(...args); }
    pasteCards(...args) { return this._board.pasteCards(...args); }
    selectCard(...args) { return this._board.selectCard(...args); }
    clearSelection(...args) { return this._board.clearSelection(...args); }
    findParentCard(...args) { return this._board.findParentCard(...args); }
    createSiblingCard(...args) { return this._board.createSiblingCard(...args); }
    selectCardByDirection(...args) { return this._board.selectCardByDirection(...args); }
    undo() { return this._board.undo(); }
    redo() { return this._board.redo(); }
    handleAIExpansion(...args) { return this._board.handleAIExpansion(...args); }
    executeAIExpansion(...args) { return this._board.executeAIExpansion(...args); }
    changeCardColor(...args) { return this._board.changeCardColor(...args); }
    changeCardEmoji(...args) { return this._board.changeCardEmoji(...args); }
    toggleCardHighlight(...args) { return this._board.toggleCardHighlight(...args); }
    onKeyDown(...args) { return this._board.onKeyDown(...args); }
    onKeyUp(...args) { return this._board.onKeyUp(...args); }
    onPaste(...args) { return this._board.onPaste(...args); }
    updateAIButtonVisibility(...args) { return this._board.updateAIButtonVisibility(...args); }
    organizeCards(...args) { return this._board.organizeCards(...args); }
    organizeCardsByGrid(...args) { return this._board.organizeCardsByGrid(...args); }
    initDarkMode(...args) { return this._board.initDarkMode(...args); }
    exportToPNG(...args) { return this._board.exportToPNG(...args); }
    uploadImageToStorage(...args) { return this._board.uploadImageToStorage(...args); }
    uploadImageToStorageInBackground(...args) { return this._board.uploadImageToStorageInBackground(...args); }
    compressImage(...args) { return this._board.compressImage(...args); }
    showImportMindmapModal(...args) { return this._board.showImportMindmapModal(...args); }
    hideImportMindmapModal(...args) { return this._board.hideImportMindmapModal(...args); }
    showSaveFailedDialog(...args) { return this._board.showSaveFailedDialog(...args); }
    createAICard(...args) { return this._board.createAICard(...args); }
    createAICardFromContext(...args) { return this._board.createAICardFromContext(...args); }
    createConnection(...args) { return this._board.createConnection(...args); }
    deleteConnection(...args) { return this._board.deleteConnection(...args); }
    showCanvasContextMenu(...args) { return this._board.showCanvasContextMenu(...args); }
    hideCanvasContextMenu(...args) { return this._board.hideCanvasContextMenu(...args); }
    startConnection(...args) { return this._board.startConnection(...args); }
    updateTempConnection(...args) { return this._board.updateTempConnection(...args); }
    cancelConnection(...args) { return this._board.cancelConnection(...args); }
    completeConnection(...args) { return this._board.completeConnection(...args); }
    showContextMenu(...args) { return this._board.showContextMenu(...args); }
    hideContextMenu(...args) { return this._board.hideContextMenu(...args); }
    getConnectedGroups(...args) { return this._board.getConnectedGroups(...args); }
    calculateCardsBounds(...args) { return this._board.calculateCardsBounds(...args); }
    forceClearDragState(...args) { return this._board.forceClearDragState(...args); }
    getViewportSize(...args) { return this._board.getViewportSize(...args); }
    getCurrentUser(...args) { return this._board.getCurrentUser(...args); }
    renderCard(...args) { return this._board.renderCard(...args); }
    rerenderCard(...args) { return this._board.rerenderCard(...args); }
    addCardToGroup(...args) { return this._board.addCardToGroup(...args); }
    removeCardFromGroup(...args) { return this._board.removeCardFromGroup(...args); }
    getGroupsByCardId(...args) { return this._board.getGroupsByCardId(...args); }
    updateGroupBounds(...args) { return this._board.updateGroupBounds(...args); }
    getCommonGroupForCards(...args) { return this._board.getCommonGroupForCards(...args); }
    canCreateNewGroup(...args) { return this._board.canCreateNewGroup(...args); }
}
