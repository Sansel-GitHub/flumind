import { PermissionChecker } from '../utils/permission-checker.js';

export class CanvasRenderer {
    constructor(board) {
        this.board = board;
        this.container = null;
        this.cardsLayer = null;
        this.connectionsLayer = null;
        this.groupsLayer = null;
        this._lastScale = null;
    }

    init(elements) {
        this.container = elements.container;
        this.cardsLayer = elements.cardsLayer;
        this.connectionsLayer = elements.connectionsLayer;
        this.groupsLayer = elements.groupsLayer;
    }

    updateCanvasTransform(data) {
        const source = data || this.board.canvas;
        const { scale, offsetX, offsetY } = source;
        const transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
        this.cardsLayer.style.transform = transform;
        this.cardsLayer.style.transformOrigin = '0 0';
        this.connectionsLayer.style.transform = transform;
        this.connectionsLayer.style.transformOrigin = '0 0';
        this.groupsLayer.style.transform = transform;
        this.groupsLayer.style.transformOrigin = '0 0';

        if (this._lastScale !== scale) {
            this._lastScale = scale;
            requestAnimationFrame(() => this._forceRepaintCards());
        }

        const baseGridSize = 24;
        const scaledGridSize = baseGridSize * scale;
        this.container.style.backgroundSize = `${scaledGridSize}px ${scaledGridSize}px`;
        this.container.style.backgroundPosition = `${offsetX}px ${offsetY}px`;
        
        let dotOpacity;
        if (scale >= 1) {
            dotOpacity = 1;
        } else if (scale >= 0.5) {
            dotOpacity = 0.3 + (scale - 0.5) * 1.4;
        } else if (scale >= 0.25) {
            dotOpacity = 0.1 + (scale - 0.25) * 0.8;
        } else {
            dotOpacity = Math.max(0.05, scale * 0.4);
        }
        
        const isDarkMode = document.body.classList.contains('dark-mode');
        const dotColor = isDarkMode 
            ? `rgba(58, 58, 62, ${dotOpacity})`
            : `rgba(209, 213, 219, ${dotOpacity})`;
        this.container.style.backgroundImage = `radial-gradient(circle, ${dotColor} 1px, transparent 1px)`;

        this.board.updateNavigatorViewport?.();
    }

    _forceRepaintCards() {
        const cards = this.cardsLayer.querySelectorAll('.card');
        cards.forEach(card => {
            card.style.opacity = '0.9999';
            requestAnimationFrame(() => {
                card.style.opacity = '1';
            });
        });
    }

    showContextMenu(cardId, x, y, contextMenu) {
        this.board.contextMenuCardId = cardId;
        contextMenu.style.display = 'block';
        
        const menuRect = contextMenu.getBoundingClientRect();
        const { width: viewportWidth, height: viewportHeight } = this.board.getViewportSize();
        
        let finalX = x;
        let finalY = y;
        
        if (x + menuRect.width > viewportWidth) {
            finalX = x - menuRect.width;
        }
        
        if (y + menuRect.height > viewportHeight) {
            finalY = y - menuRect.height;
        }
        
        finalX = Math.max(0, finalX);
        finalY = Math.max(0, finalY);
        
        contextMenu.style.left = `${finalX}px`;
        contextMenu.style.top = `${finalY}px`;

        const card = this.board.cards.find(c => c.id === cardId);
        if (card) {
            const currentColor = card.color || 'default';
            contextMenu.querySelectorAll('.color-option-inline').forEach(option => {
                option.classList.toggle('selected', option.dataset.color === currentColor);
            });
            
            const currentEmoji = card.emoji || '';
            contextMenu.querySelectorAll('.emoji-option-inline').forEach(option => {
                option.classList.toggle('selected', option.dataset.emoji === currentEmoji);
            });
        }
        
        this._updateGroupMenuItems(contextMenu);
        this._updateAIMenuItem(contextMenu);
        this._updatePartialExportItem(contextMenu);
    }

    _updateGroupMenuItems(contextMenu) {
        const createGroupItem = contextMenu.querySelector('[data-action="create-group"]');
        const ungroupItem = contextMenu.querySelector('[data-action="ungroup"]');
        
        if (!createGroupItem || !ungroupItem) return;
        
        const selectedCardIds = Array.from(this.board.selectedCards);
        const canCreateGroup = this.board.canCreateNewGroup(selectedCardIds);
        const commonGroup = this.board.getCommonGroupForCards(selectedCardIds);
        
        if (commonGroup) {
            createGroupItem.style.display = 'none';
            ungroupItem.style.display = 'flex';
            ungroupItem.classList.remove('disabled');
            ungroupItem.dataset.groupId = commonGroup.id;
        } else {
            createGroupItem.style.display = 'flex';
            ungroupItem.style.display = 'none';
            
            if (canCreateGroup.allowed) {
                createGroupItem.classList.remove('disabled');
                createGroupItem.title = '';
            } else {
                createGroupItem.classList.add('disabled');
                createGroupItem.title = canCreateGroup.reason;
            }
        }
    }

    _updateAIMenuItem(contextMenu) {
        const createAICardItem = contextMenu.querySelector('[data-action="create-ai-card"]');
        if (!createAICardItem) return;
        
        createAICardItem.style.display = 'flex';
    }

    _updatePartialExportItem(contextMenu) {
        const partialExportItem = contextMenu.querySelector('#context-partial-export');
        if (partialExportItem) {
            const shouldShow = this.board.selectedCards.size >= 1;
            partialExportItem.style.display = shouldShow ? 'flex' : 'none';
        }
    }

    hideContextMenu(contextMenu) {
        contextMenu.style.display = 'none';
        this.board.contextMenuCardId = null;
    }

    showCanvasContextMenu(x, y, canvasContextMenu) {
        canvasContextMenu.style.display = 'block';
        
        const menuRect = canvasContextMenu.getBoundingClientRect();
        const { width: viewportWidth, height: viewportHeight } = this.board.getViewportSize();
        
        let finalX = x;
        let finalY = y;
        
        if (x + menuRect.width > viewportWidth) {
            finalX = x - menuRect.width;
        }
        
        if (y + menuRect.height > viewportHeight) {
            finalY = y - menuRect.height;
        }
        
        finalX = Math.max(0, finalX);
        finalY = Math.max(0, finalY);
        
        canvasContextMenu.style.left = `${finalX}px`;
        canvasContextMenu.style.top = `${finalY}px`;
        
        this.board.canvasContextMenuX = x;
        this.board.canvasContextMenuY = y;
    }

    hideCanvasContextMenu(canvasContextMenu) {
        canvasContextMenu.style.display = 'none';
    }

    calculateCardsBounds(cards) {
        if (!cards || cards.length === 0) return null;
        
        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;
        
        cards.forEach(card => {
            minX = Math.min(minX, card.x);
            minY = Math.min(minY, card.y);
            maxX = Math.max(maxX, card.x + card.width);
            maxY = Math.max(maxY, card.y + card.height);
        });
        
        return {
            x: minX,
            y: minY,
            width: maxX - minX,
            height: maxY - minY
        };
    }

    updateCardSelection() {
        const selectedIds = this.board.selectedCards;
        
        this.cardsLayer.querySelectorAll('.card').forEach(cardEl => {
            const cardId = cardEl.dataset.id;
            cardEl.classList.toggle('selected', selectedIds.has(cardId));
        });
    }

    changeCardColor(cardId, color, cardEl) {
        const card = this.board.cards.find(c => c.id === cardId);
        if (!card) return;
        
        card.color = color;
        
        if (cardEl) {
            cardEl.setAttribute('data-color', color);
        }
        
        this.board.triggerAutoSave();
    }

    changeCardEmoji(cardId, emoji, cardEl) {
        const card = this.board.cards.find(c => c.id === cardId);
        if (!card) return;
        
        card.emoji = emoji;
        
        if (cardEl) {
            const existingBadge = cardEl.querySelector('.card-emoji-badge');
            if (existingBadge) existingBadge.remove();
            
            if (emoji) {
                const badge = document.createElement('div');
                badge.className = 'card-emoji-badge';
                badge.textContent = emoji;
                cardEl.appendChild(badge);
            }
        }
        
        this.board.triggerAutoSave();
    }

    toggleCardHighlight(cardId, cardEl) {
        const card = this.board.cards.find(c => c.id === cardId);
        if (!card) return;
        
        card.highlight = !card.highlight;
        
        if (cardEl) {
            cardEl.classList.toggle('highlighted', card.highlight);
        }
        
        const relatedConns = this.board.connections.filter(
            c => c.fromId === cardId || c.toId === cardId
        );
        relatedConns.forEach(conn => this.board.renderConnection(conn));
        
        this.board.triggerAutoSave();
    }
}
