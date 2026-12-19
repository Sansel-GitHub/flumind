/**
 * 模块名称：CanvasEvents
 */

import { 
    calculateBoundingBox, 
    filterStaticCards, 
    filterCardsInRange
} from './snap-system.js';
import { 
    getCardRect, 
    generateReferenceLines 
} from '../utils/card-helpers.js';
import { ServiceLocator } from '../core/service-locator.js';

const COPY_GUARD_MS = 350;

class CanvasEvents {
    constructor(board, { supabaseManager } = {}) {
        this.board = board;
        this._supabaseManager = supabaseManager;
        this.ignoreCopyUntil = 0;
    }

    shouldIgnoreCardCopy(commandKeyDown = false) {
        const { dragState, resizeState } = this.board;
        return dragState.isDragging || resizeState.isResizing ||
            (!commandKeyDown && performance.now() < this.ignoreCopyUntil);
    }

    updateGroupsForCards(cardIds) {
        const { groupManager } = this.board;
        const affected = new Set();
        for (const cardId of cardIds) {
            for (const group of groupManager.getGroupsByCardId(cardId)) affected.add(group.id);
        }
        for (const groupId of affected) groupManager.updateGroupBounds(groupId);
    }

    get supabaseManager() {
        if (this._supabaseManager) return this._supabaseManager;
        if (ServiceLocator.has('api')) return ServiceLocator.get('api');
        return ServiceLocator.has('supabase') ? ServiceLocator.get('supabase') : null;
    }

    onCanvasMouseDown(e) {
        const { 
            isSpacePressed, 
            presentationMode, 
            container, 
            canvas, 
            selectedCards, 
            cards
        } = this.board;
        
        console.log('[鼠标按下] isSpacePressed:', isSpacePressed, 'target:', e.target.className);
        
        if (presentationMode && presentationMode.isActive) {
            const clickedCard = e.target.closest('.card');
            if (!clickedCard) {
                presentationMode.clearFocus();
            }
            
            const clickedButton = e.target.closest('button');
            if (clickedButton) return;
            
            this.board.panState = {
                isPanning: true,
                startX: e.clientX,
                startY: e.clientY,
                initialOffsetX: canvas.offsetX,
                initialOffsetY: canvas.offsetY
            };
            container.classList.add('panning');
            return;
        }

        if (isSpacePressed) {
            console.log('[画布拖动] 空格键平移模式启动');
            e.preventDefault();
            e.stopPropagation();
            this.board.panState = {
                isPanning: true,
                startX: e.clientX,
                startY: e.clientY,
                initialOffsetX: canvas.offsetX,
                initialOffsetY: canvas.offsetY
            };
            container.classList.add('panning');
            return;
        }

        const clickedCard = e.target.closest('.card');
        const clickedConnector = e.target.closest('.connector');
        const clickedResizeHandle = e.target.closest('.card-resize-handle');
        const clickedButton = e.target.closest('button');
        const clickedConnection = e.target.closest('.connection');

        const isInput = e.target.tagName === 'INPUT' ||
                        e.target.tagName === 'TEXTAREA' ||
                        e.target.isContentEditable;

        if (clickedCard && !clickedConnector && !clickedResizeHandle && !isInput) {
            e.preventDefault();
            e.stopPropagation();

            const cardId = clickedCard.dataset.id;
            if (!cardId) return;

            const isShiftPressed = e.shiftKey || e.ctrlKey || e.metaKey;
            const cardIsSelected = selectedCards.has(cardId);

            if (isShiftPressed) {
                if (cardIsSelected) {
                    selectedCards.delete(cardId);
                    this.board.cardOperations.updateCardSelection();
                    if (selectedCards.size === 0) {
                        this.board.notification.show('✅ 已清除选择');
                    } else {
                        this.board.notification.show(`✅ 已取消选择，还有 ${selectedCards.size} 张卡片选中`);
                    }
                } else {
                    selectedCards.add(cardId);
                    this.board.cardOperations.updateCardSelection();
                    this.board.notification.show(`✅ 已选中 ${selectedCards.size} 张卡片`);
                }
                return;
            }

            if (!cardIsSelected) {
                this.board.cardOperations.selectCard(cardId, false);
            }

            const initialPositions = new Map();
            selectedCards.forEach(id => {
                const card = cards.find(c => c.id === id);
                if (card) {
                    initialPositions.set(id, { x: card.x, y: card.y });
                }
            });

            this.board.dragState = {
                isDragging: true,
                startX: e.clientX,
                startY: e.clientY,
                cardId: cardId,
                offsetX: 0,
                offsetY: 0,
                initialPositions: initialPositions
            };

            this.board.dataManager.saveToHistory();

            clickedCard.style.zIndex = 1000;
            return;
        }

        if (clickedConnector || clickedResizeHandle) {
            return;
        }

        if (clickedConnection || clickedButton) {
            return;
        }

        if (!clickedCard && !clickedConnector && !clickedResizeHandle && !clickedButton) {
            if (e.shiftKey) {
                const rect = container.getBoundingClientRect();
                const startX = e.clientX - rect.left;
                const startY = e.clientY - rect.top;

                const worldStartX = (startX - canvas.offsetX) / canvas.scale;
                const worldStartY = (startY - canvas.offsetY) / canvas.scale;

                this.board.isBoxSelecting = true;
                this.board.boxSelectionStart = { x: worldStartX, y: worldStartY };
                this.board.boxSelectionEnd = { x: worldStartX, y: worldStartY };

                const selectionBox = this.board.selectionBox;
                selectionBox.style.display = 'block';
                selectionBox.style.left = `${startX}px`;
                selectionBox.style.top = `${startY}px`;
                selectionBox.style.width = '0px';
                selectionBox.style.height = '0px';
            } else {
                this.board.panState = {
                    isPanning: true,
                    startX: e.clientX,
                    startY: e.clientY,
                    initialOffsetX: canvas.offsetX,
                    initialOffsetY: canvas.offsetY
                };
                container.classList.add('panning');
            }
        }
    }

    onCanvasMouseMove(e) {
        const { 
            canvas, 
            container, 
            cardsLayer, 
            cards, 
            selectedCards, 
            resizeState, 
            dragState, 
            panState, 
            connectorDragState, 
            snapStateManager
        } = this.board;

        const gesture = resizeState.isResizing ? resizeState : dragState.isDragging ? dragState : null;
        if (gesture && (e.clientX !== gesture.startX || e.clientY !== gesture.startY)) {
            gesture.moved = true;
        }

        if (this.board.isBoxSelecting) {
            const rect = container.getBoundingClientRect();
            const screenX = e.clientX - rect.left;
            const screenY = e.clientY - rect.top;

            const worldX = (screenX - canvas.offsetX) / canvas.scale;
            const worldY = (screenY - canvas.offsetY) / canvas.scale;

            this.board.boxSelectionEnd = { x: worldX, y: worldY };

            const screenStartX = this.board.boxSelectionStart.x * canvas.scale + canvas.offsetX;
            const screenStartY = this.board.boxSelectionStart.y * canvas.scale + canvas.offsetY;

            const left = Math.min(screenStartX, screenX);
            const top = Math.min(screenStartY, screenY);
            const width = Math.abs(screenX - screenStartX);
            const height = Math.abs(screenY - screenStartY);

            const selectionBox = this.board.selectionBox;
            selectionBox.style.left = `${left}px`;
            selectionBox.style.top = `${top}px`;
            selectionBox.style.width = `${width}px`;
            selectionBox.style.height = `${height}px`;

            return;
        }

        if (resizeState.isResizing && resizeState.cardId) {
            e.preventDefault();

            const dx = (e.clientX - resizeState.startX) / canvas.scale;
            const dy = (e.clientY - resizeState.startY) / canvas.scale;

            const card = cards.find(c => c.id === resizeState.cardId);
            if (!card) return;

            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (!cardEl) return;

            let newWidth = resizeState.initialWidth;
            let newHeight = resizeState.initialHeight;

            if (resizeState.hasImage && resizeState.aspectRatio !== null) {
                const minImageWidth = 50;
                if (resizeState.position.includes('right')) {
                    newWidth = Math.max(minImageWidth, resizeState.initialWidth + dx);
                } else if (resizeState.position.includes('left')) {
                    newWidth = Math.max(minImageWidth, resizeState.initialWidth - dx);
                } else {
                    newWidth = resizeState.initialWidth;
                }

                newHeight = newWidth / resizeState.aspectRatio;

                newWidth = Math.round(newWidth);
                newHeight = Math.round(newHeight);

                cardEl.style.width = `${newWidth}px`;
                cardEl.style.height = `${newHeight}px`;
                card.width = newWidth;
                card.height = newHeight;

                if (resizeState.position.includes('left')) {
                    const widthDiff = newWidth - resizeState.initialWidth;
                    card.x = resizeState.initialX - widthDiff;
                    cardEl.style.left = `${card.x}px`;
                }
                if (resizeState.position.includes('top')) {
                    const heightDiff = newHeight - resizeState.initialHeight;
                    card.y = resizeState.initialY - heightDiff;
                    cardEl.style.top = `${card.y}px`;
                }

                const imageContainer = cardEl.querySelector('.card-image-container');
                if (imageContainer && resizeState.initialHeight > 0) {
                    const headerHeight = 40;
                    const contentHeight = 0;
                    const imageHeight = newHeight - headerHeight - contentHeight;
                    imageContainer.style.height = `${Math.max(0, imageHeight)}px`;
                }
            } else {
                const hasContent = cardEl.getAttribute('data-has-content') === 'true';
                
                const minWidth = 80;
                
                if (resizeState.position.includes('right')) {
                    newWidth = Math.max(minWidth, resizeState.initialWidth + dx);
                }
                if (resizeState.position.includes('left')) {
                    newWidth = Math.max(minWidth, resizeState.initialWidth - dx);
                }
                
                if (hasContent) {
                    if (resizeState.position.includes('bottom')) {
                        newHeight = Math.max(100, resizeState.initialHeight + dy);
                    }
                    if (resizeState.position.includes('top')) {
                        newHeight = Math.max(100, resizeState.initialHeight - dy);
                    }
                }

                cardEl.style.width = `${newWidth}px`;
                card.width = newWidth;
                if (hasContent) {
                    cardEl.style.height = `${newHeight}px`;
                    card.height = newHeight;
                }

                if (resizeState.position.includes('left')) {
                    const widthDiff = newWidth - resizeState.initialWidth;
                    card.x = resizeState.initialX - widthDiff;
                    cardEl.style.left = `${card.x}px`;
                }
                if (resizeState.position.includes('top') && hasContent) {
                    const heightDiff = newHeight - resizeState.initialHeight;
                    card.y = resizeState.initialY - heightDiff;
                    cardEl.style.top = `${card.y}px`;
                }
            }

            this.updateGroupsForCards([card.id]);
            this.board.updateAllConnections();
            this.board.updateNavigatorCardPositions();
        }

        if (dragState.isDragging && (dragState.cardId || dragState.isGroupDrag)) {
            e.preventDefault();

            const dx = (e.clientX - dragState.startX) / canvas.scale;
            const dy = (e.clientY - dragState.startY) / canvas.scale;

            let snapOffsetX = 0;
            let snapOffsetY = 0;
            
            const selectedCardRects = [];
            selectedCards.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                if (card && dragState.initialPositions.has(cardId)) {
                    const initialPos = dragState.initialPositions.get(cardId);
                    const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
                    const tempCard = { 
                        id: card.id, 
                        x: initialPos.x + dx, 
                        y: initialPos.y + dy,
                        width: cardEl ? cardEl.offsetWidth : (card.width || 200),
                        height: cardEl ? cardEl.offsetHeight : (card.height === 'auto' ? 100 : (card.height || 100))
                    };
                    selectedCardRects.push(getCardRect(tempCard, cardEl));
                }
            });
            
            if (selectedCardRects.length > 0) {
                const boundingBox = calculateBoundingBox(selectedCardRects);
                
                const staticCards = filterStaticCards(cards, selectedCards);
                
                const staticCardRects = staticCards.map(card => {
                    const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
                    return getCardRect(card, cardEl);
                });
                
                const nearbyCards = filterCardsInRange(staticCardRects, boundingBox, 500);
                
                const referenceLines = generateReferenceLines(nearbyCards);
                
                const currentPos = { x: boundingBox.left, y: boundingBox.top };
                const snapResult = snapStateManager.update(
                    currentPos, 
                    boundingBox, 
                    referenceLines, 
                    canvas.scale
                );
                
                snapOffsetX = snapResult.x - boundingBox.left;
                snapOffsetY = snapResult.y - boundingBox.top;
            }

            selectedCards.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                if (card && dragState.initialPositions.has(cardId)) {
                    const initialPos = dragState.initialPositions.get(cardId);
                    card.x = initialPos.x + dx + snapOffsetX;
                    card.y = initialPos.y + dy + snapOffsetY;

                    const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
                    if (cardEl) {
                        cardEl.style.left = `${card.x}px`;
                        cardEl.style.top = `${card.y}px`;
                    }
                }
            });

            this.board.updateAllConnections();

            this.updateGroupsForCards(selectedCards);

            this.board.updateNavigatorCardPositions();
        }

        if (panState.isPanning) {
            this.board.canvas.offsetX = panState.initialOffsetX + (e.clientX - panState.startX);
            this.board.canvas.offsetY = panState.initialOffsetY + (e.clientY - panState.startY);
            this.board.updateCanvasTransform();
        }

        if (connectorDragState && !connectorDragState.isDragging) {
            const dx = e.clientX - connectorDragState.startX;
            const dy = e.clientY - connectorDragState.startY;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance > 5) {
                connectorDragState.isDragging = true;
                this.board.startConnection(connectorDragState.cardId, connectorDragState.position);
            }
        }

        // startConnection 会替换整个 connectState，拖出节点的第一帧也要绘制。
        if (this.board.connectState.isConnecting) {
            this.board.updateTempConnection(e.clientX, e.clientY);
        }
    }

    onCanvasMouseUp(e) {
        const { 
            resizeState, 
            dragState, 
            cardsLayer, 
            cards, 
            container, 
            selectedCards,
            connectState
        } = this.board;

        const wasResizing = resizeState && resizeState.isResizing;
        const resizedCardId = wasResizing ? resizeState.cardId : null;

        const clickedConnector = e.target.closest('.connector');
        const clickedCard = e.target.closest('.card');

        if (connectState.isConnecting && !clickedCard) {
            this.board.cancelConnection();
        }

        const wasDragging = dragState.isDragging;
        const wasPanning = this.board.panState.isPanning;
        if (wasDragging || wasResizing) {
            // 即使拖回原点也可能在松手后收到复制请求。普通点选可立即复制。
            const gesture = wasResizing ? resizeState : dragState;
            const macDesktop = this.supabaseManager?.localDesktop && navigator.platform.startsWith('Mac');
            this.ignoreCopyUntil = gesture.moved && macDesktop
                ? performance.now() + COPY_GUARD_MS : 0;
        }
        this.board.forceClearDragState();

        if (this.board.connectorDragState && !this.board.connectorDragState.isDragging) {
            this.board.connectorDragState = null;
        }

        if (this.board.isBoxSelecting) {
            this.board.isBoxSelecting = false;

            this.board.selectionBox.style.display = 'none';

            const left = Math.min(this.board.boxSelectionStart.x, this.board.boxSelectionEnd.x);
            const right = Math.max(this.board.boxSelectionStart.x, this.board.boxSelectionEnd.x);
            const top = Math.min(this.board.boxSelectionStart.y, this.board.boxSelectionEnd.y);
            const bottom = Math.max(this.board.boxSelectionStart.y, this.board.boxSelectionEnd.y);

            let selectedCount = 0;

            cards.forEach(card => {
                const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
                if (!cardEl) return;

                const cardWidth = cardEl.offsetWidth;
                const cardHeight = cardEl.offsetHeight;

                const cardCenterX = card.x + cardWidth / 2;
                const cardCenterY = card.y + cardHeight / 2;

                const inBox = cardCenterX >= left && cardCenterX <= right &&
                             cardCenterY >= top && cardCenterY <= bottom;

                if (inBox) {
                    selectedCards.add(card.id);
                    selectedCount++;
                }
            });

            this.board.cardOperations.updateCardSelection();

            this.board._skipNextClickClear = true;

            return;
        }

        if (wasResizing) {
            const card = cards.find(c => c.id === resizedCardId);
            if (card) {
                card.manuallyResized = true;
            }
            
            if (resizedCardId) {
                this.updateGroupsForCards([resizedCardId]);
                const cardEl = cardsLayer.querySelector(`[data-id="${resizedCardId}"]`);
                if (cardEl) {
                    const isPureImage = cardEl.getAttribute('data-pure-image') === 'true';
                    const hasImage = cardEl.getAttribute('data-has-image') === 'true';
                    
                    if (!isPureImage && hasImage) {
                        const imageContainer = cardEl.querySelector('.card-image-container');
                        const headerEl = cardEl.querySelector('.card-header');
                        const contentEl = cardEl.querySelector('.card-content');
                        
                        if (imageContainer) {
                            setTimeout(() => {
                                const cardHeight = cardEl.offsetHeight;
                                const headerHeight = headerEl ? headerEl.offsetHeight : 40;
                                const contentHeight = contentEl && contentEl.style.display !== 'none' ? contentEl.offsetHeight : 0;
                                const imageHeight = cardHeight - headerHeight - contentHeight;
                                imageContainer.style.height = `${Math.max(0, imageHeight)}px`;
                            }, 0);
                        }
                    }
                }
            }

            this.board.throttledUpdateNavigator();

            this.board.dataManager.saveToStorage();
            if (this.supabaseManager) {
                this.supabaseManager.triggerAutoSave();
            }
        }

        if (wasDragging) {
            this.updateGroupsForCards(selectedCards);

            this.board.throttledUpdateNavigator();
            this.board.dataManager.saveToStorage();
        }

        if (wasPanning) {
            this.board.triggerAutoSave();
            container.classList.remove('panning');
        }
    }

    onCanvasWheel(e) {
        const { container, canvas } = this.board;
        
        e.preventDefault();

        container.classList.add('zooming');
        
        if (this.board.zoomEndTimer) {
            clearTimeout(this.board.zoomEndTimer);
        }
        
        this.board.zoomEndTimer = setTimeout(() => {
            container.classList.remove('zooming');
            this.board.triggerAutoSave();
        }, 150);

        const rect = container.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const canvasX = (mouseX - canvas.offsetX) / canvas.scale;
        const canvasY = (mouseY - canvas.offsetY) / canvas.scale;

        let zoomFactor;
        
        if (e.ctrlKey) {
            zoomFactor = 1 - e.deltaY * 0.01;
        } else {
            zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        }
        
        zoomFactor = Math.max(0.8, Math.min(1.2, zoomFactor));
        
        const newScale = Math.max(0.1, Math.min(3, canvas.scale * zoomFactor));

        this.board.canvas.scale = newScale;
        this.board.canvas.offsetX = mouseX - canvasX * newScale;
        this.board.canvas.offsetY = mouseY - canvasY * newScale;

        this.board.updateCanvasTransform();
        this.board.updateNavigatorViewport();
    }

    onCanvasClick(e) {
        const { panState } = this.board;
        
        const clickedCard = e.target.closest('.card');
        const clickedConnector = e.target.closest('.connector');
        const clickedResizeHandle = e.target.closest('.card-resize-handle');
        const clickedButton = e.target.closest('button');
        const clickedNavigator = e.target.closest('#canvas-navigator');
        const clickedConnection = e.target.closest('.connection');
        const clickedGroup = e.target.closest('.card-group');

        if (clickedCard || clickedConnector || clickedResizeHandle || clickedButton || clickedNavigator || clickedConnection || clickedGroup) {
            return;
        }

        if (this.board._skipNextClickClear) {
            this.board._skipNextClickClear = false;
            return;
        }

        if (panState.isPanning) {
            const dx = e.clientX - panState.startX;
            const dy = e.clientY - panState.startY;
            const dragDistance = Math.sqrt(dx * dx + dy * dy);

            if (dragDistance > 5) {
                return;
            }
        }

        if (this.supabaseManager) {
            const sidebar = document.getElementById('boards-sidebar');
            if (sidebar && sidebar.classList.contains('show')) {
                this.supabaseManager.closeBoardsSidebar();
            }
        }

        this.board.cardOperations.clearSelection();
    }

    onCanvasContextMenu(e) {
        e.preventDefault();
        if (this.board.presentationMode?.isActive) return;

        const clickedCard = e.target.closest('.card');
        const clickedConnector = e.target.closest('.connector');
        const clickedResizeHandle = e.target.closest('.card-resize-handle');
        const clickedButton = e.target.closest('button');
        const clickedNavigator = e.target.closest('#canvas-navigator');
        const clickedConnection = e.target.closest('.connection');

        if (clickedCard || clickedConnector || clickedResizeHandle || clickedButton || clickedNavigator || clickedConnection) {
            return;
        }

        this.board.showCanvasContextMenu(e.clientX, e.clientY);
    }

    onCanvasDoubleClick(e) {
        if (this.board.presentationMode?.isActive) {
            e.preventDefault();
            return;
        }

        const { container, canvas } = this.board;
        
        const clickedCard = e.target.closest('.card');
        const clickedConnector = e.target.closest('.connector');
        const clickedResizeHandle = e.target.closest('.card-resize-handle');
        const clickedButton = e.target.closest('button');
        const clickedNavigator = e.target.closest('#canvas-navigator');
        const clickedConnection = e.target.closest('.connection');

        if (clickedCard || clickedConnector || clickedResizeHandle || clickedButton || clickedNavigator || clickedConnection) {
            return;
        }

        const rect = container.getBoundingClientRect();
        const canvasX = (e.clientX - rect.left - canvas.offsetX) / canvas.scale;
        const canvasY = (e.clientY - rect.top - canvas.offsetY) / canvas.scale;

        this.board.cardOperations.createCard(canvasX, canvasY);
    }
}

export { CanvasEvents };
