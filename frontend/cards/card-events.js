import { ServiceLocator } from '../core/service-locator.js';

class CardEvents {
    constructor(board) {
        this.board = board;
    }

    bindCardEvents(cardEl, cardData) {
        const connectors = cardEl.querySelectorAll('.connector');
        const resizeHandles = cardEl.querySelectorAll('.card-resize-handle');
        const cardHeader = cardEl.querySelector('.card-header');
        const cardContent = cardEl.querySelector('.card-content');
        const imageContainer = cardEl.querySelector('.card-image-container');

        const isPureImageCard = cardEl.getAttribute('data-pure-image') === 'true';

        this.bindResizeHandles(cardEl, cardData, resizeHandles);
        this.bindCardHeaderDrag(cardEl, cardData, cardHeader);
        
        if (isPureImageCard && imageContainer) {
            this.bindImageContainerDrag(cardEl, cardData, imageContainer);
        }
        
        if (cardContent) {
            this.bindCardContentDrag(cardEl, cardData, cardContent);
        }
        
        this.bindCardDoubleClick(cardEl, cardData);
        
        this.bindCardConnection(cardEl, cardData);
        
        this.bindConnectorEvents(cardEl, cardData, connectors);
        this.bindCardContextMenu(cardEl, cardData);
    }

    bindResizeHandles(cardEl, cardData, resizeHandles) {
        resizeHandles.forEach(handle => {
            handle.addEventListener('mousedown', (e) => {
                if (e.button !== 0 || this.board.isSpacePressed || this.board.presentationMode?.isActive) return;
                e.stopPropagation();
                e.preventDefault();

                const readOnlyMode = ServiceLocator.has('readOnlyMode') ? ServiceLocator.get('readOnlyMode') : null;
                if (readOnlyMode && readOnlyMode.isReadOnly) {
                    return;
                }

                const currentWidth = cardEl.offsetWidth || 250;
                const currentHeight = cardEl.offsetHeight || 150;

                const hasImage = cardData.image ? true : false;
                const aspectRatio = cardData.imageAspectRatio || (hasImage ? (currentWidth / currentHeight) : null);

                this.board.resizeState = {
                    isResizing: true,
                    startX: e.clientX,
                    startY: e.clientY,
                    cardId: cardData.id,
                    position: handle.dataset.position,
                    initialWidth: currentWidth,
                    initialHeight: currentHeight,
                    initialX: cardData.x,
                    initialY: cardData.y,
                    hasImage: hasImage,
                    aspectRatio: aspectRatio
                };
                
                this.board.container.style.setProperty('--resize-cursor', getComputedStyle(handle).cursor);
                this.board.container.classList.add('resizing');
            });
        });
    }

    bindCardHeaderDrag(cardEl, cardData, cardHeader) {
        const { presentationMode, selectedCards, cards, dragState, container } = this.board;
        
        cardHeader.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;

            if (presentationMode && presentationMode.isActive) {
                return;
            }

            const readOnlyMode = ServiceLocator.has('readOnlyMode') ? ServiceLocator.get('readOnlyMode') : null;
            if (readOnlyMode && readOnlyMode.isReadOnly) {
                return;
            }

            if (e.target.classList.contains('connector')) return;
            if (e.target.classList.contains('card-resize-handle')) return;

            if (this.board.isSpacePressed) {
                return;
            }

            e.stopPropagation();

            window.getSelection().removeAllRanges();

            const isShiftPressed = e.shiftKey || e.ctrlKey || e.metaKey;
            const cardIsSelected = selectedCards.has(cardData.id);

            if (isShiftPressed) {
                if (cardIsSelected) {
                    selectedCards.delete(cardData.id);
                    this.board.cardOperations.updateCardSelection();
                    if (selectedCards.size === 0) {
                        this.board.notification.show('✅ 已清除选择');
                    } else {
                        this.board.notification.show(`✅ 已取消选择，还有 ${selectedCards.size} 张卡片选中`);
                    }
                } else {
                    selectedCards.add(cardData.id);
                    this.board.cardOperations.updateCardSelection();
                    this.board.notification.show(`✅ 已选中 ${selectedCards.size} 张卡片`);
                }
                return;
            }

            e.preventDefault();

            if (!cardIsSelected) {
                this.board.cardOperations.selectCard(cardData.id, false);
            } else if (this.board.selectedGroup) {
                this.board.cardOperations.selectCard(cardData.id, false);
            }

            const initialPositions = new Map();
            selectedCards.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                if (card) {
                    initialPositions.set(cardId, { x: card.x, y: card.y });
                }
            });

            this.board.dragState = {
                isDragging: true,
                startX: e.clientX,
                startY: e.clientY,
                cardId: cardData.id,
                offsetX: 0,
                offsetY: 0,
                initialPositions: initialPositions
            };

            this.board.dataManager.saveToHistory();

            cardEl.style.zIndex = 1000;
        });
    }

    bindImageContainerDrag(cardEl, cardData, imageContainer) {
        const { presentationMode, selectedCards, cards } = this.board;
        
        imageContainer.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;

            if (presentationMode && presentationMode.isActive) {
                return;
            }

            const readOnlyMode = ServiceLocator.has('readOnlyMode') ? ServiceLocator.get('readOnlyMode') : null;
            if (readOnlyMode && readOnlyMode.isReadOnly) {
                return;
            }

            if (e.target.classList.contains('connector')) return;
            if (e.target.classList.contains('card-resize-handle')) return;

            if (this.board.isSpacePressed) {
                return;
            }

            e.stopPropagation();
            e.preventDefault();

            window.getSelection().removeAllRanges();

            const isShiftPressed = e.shiftKey || e.ctrlKey || e.metaKey;
            const cardIsSelected = selectedCards.has(cardData.id);

            if (isShiftPressed) {
                if (cardIsSelected) {
                    selectedCards.delete(cardData.id);
                    this.board.cardOperations.updateCardSelection();
                } else {
                    selectedCards.add(cardData.id);
                    this.board.cardOperations.updateCardSelection();
                }
                return;
            }

            if (!cardIsSelected) {
                this.board.cardOperations.selectCard(cardData.id, false);
            }

            const initialPositions = new Map();
            selectedCards.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                if (card) {
                    initialPositions.set(cardId, { x: card.x, y: card.y });
                }
            });

            this.board.dragState = {
                isDragging: true,
                startX: e.clientX,
                startY: e.clientY,
                cardId: cardData.id,
                offsetX: 0,
                offsetY: 0,
                initialPositions: initialPositions
            };

            this.board.dataManager.saveToHistory();

            cardEl.style.zIndex = 1000;
        });
    }

    bindCardContentDrag(cardEl, cardData, cardContent) {
        const { presentationMode, selectedCards, cards } = this.board;
        
        cardContent.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;

            if (presentationMode && presentationMode.isActive) {
                return;
            }

            if (this.board.isSpacePressed) {
                return;
            }

            if (e.target.tagName === 'A' && e.target.classList.contains('card-link')) {
                return;
            }

            e.stopPropagation();

            const isShiftPressed = e.shiftKey || e.ctrlKey || e.metaKey;
            const cardIsSelected = selectedCards.has(cardData.id);

            if (isShiftPressed) {
                if (cardIsSelected) {
                    selectedCards.delete(cardData.id);
                    this.board.cardOperations.updateCardSelection();
                    if (selectedCards.size === 0) {
                        this.board.notification.show('✅ 已清除选择');
                    } else {
                        this.board.notification.show(`✅ 已取消选择，还有 ${selectedCards.size} 张卡片选中`);
                    }
                } else {
                    selectedCards.add(cardData.id);
                    this.board.cardOperations.updateCardSelection();
                    this.board.notification.show(`✅ 已选中 ${selectedCards.size} 张卡片`);
                }
                return;
            }

            if (!cardIsSelected) {
                this.board.cardOperations.selectCard(cardData.id, false);
            } else if (this.board.selectedGroup) {
                this.board.cardOperations.selectCard(cardData.id, false);
            }

            const initialPositions = new Map();
            selectedCards.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                if (card) {
                    initialPositions.set(cardId, { x: card.x, y: card.y });
                }
            });

            this.board.dragState = {
                isDragging: true,
                startX: e.clientX,
                startY: e.clientY,
                cardId: cardData.id,
                offsetX: 0,
                offsetY: 0,
                initialPositions: initialPositions
            };

            this.board.dataManager.saveToHistory();

            cardEl.style.zIndex = 1000;
        });
    }

    bindCardDoubleClick(cardEl, cardData) {
        const { presentationMode } = this.board;
        
        cardEl.addEventListener('dblclick', (e) => {
            if (presentationMode && presentationMode.isActive) {
                return;
            }
            
            const readOnlyMode = ServiceLocator.has('readOnlyMode') ? ServiceLocator.get('readOnlyMode') : null;
            if (readOnlyMode && readOnlyMode.isReadOnly) {
                return;
            }
            
            e.preventDefault();
            e.stopPropagation();
            this.board.editModalHandler.openEditModal(cardData.id);
        });
    }

    bindCardConnection(cardEl, cardData) {
        cardEl.addEventListener('mouseup', (e) => {
            const { connectState } = this.board;
            
            if (connectState.isConnecting) {
                if (e.target.classList.contains('connector')) return;
                if (e.target.classList.contains('card-resize-handle')) return;

                e.stopPropagation();
                const position = this.board.getNearestEdge(cardEl, e);
                this.board.completeConnection(cardData.id, position);
            }
        });
    }

    bindConnectorEvents(cardEl, cardData, connectors) {
        connectors.forEach(connector => {
            connector.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                if (e.button !== 0 || this.board.presentationMode?.isActive) return;
                e.preventDefault();

                const readOnlyMode = ServiceLocator.has('readOnlyMode') ? ServiceLocator.get('readOnlyMode') : null;
                if (readOnlyMode && readOnlyMode.isReadOnly) {
                    return;
                }

                this.board.connectorDragState = {
                    isDragging: false,
                    startX: e.clientX,
                    startY: e.clientY,
                    cardId: cardData.id,
                    position: connector.dataset.position
                };
            });

            connector.addEventListener('mouseup', (e) => {
                const { connectState } = this.board;
                
                e.stopPropagation();

                if (connectState.isConnecting) {
                    this.board.completeConnection(cardData.id, connector.dataset.position);
                }

                this.board.connectorDragState = null;
            });
        });
    }

    bindCardContextMenu(cardEl, cardData) {
        const { presentationMode, selectedCards } = this.board;
        
        cardEl.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();

            if (presentationMode && presentationMode.isActive) {
                return;
            }

            const readOnlyMode = ServiceLocator.has('readOnlyMode') ? ServiceLocator.get('readOnlyMode') : null;
            if (readOnlyMode && readOnlyMode.isReadOnly) {
                return;
            }

            if (!selectedCards.has(cardData.id)) {
                selectedCards.add(cardData.id);
                this.board.cardOperations.updateCardSelection();
            }

            this.board.showContextMenu(cardData.id, e.clientX, e.clientY);
        });
    }
}

export { CardEvents };
