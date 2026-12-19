/**
 * 模块名称：CardOperations
 * 职责：卡片操作业务逻辑
 * 
 * 包含方法：
 * - createCard: 创建卡片
 * - deleteCard: 删除卡片
 * - duplicateCard: 复制卡片
 * - duplicateSelectedCards: 批量复制
 * - copySelectedCards: 复制到剪贴板
 * - pasteCards: 粘贴卡片
 * - selectCard: 选中卡片
 * - clearSelection: 清除选择
 * - findAllConnectedCards: 查找连接卡片
 * - findAllChildCards: 查找子卡片
 * - findParentCard: 查找父卡片
 */

import { CardStatus } from '../constants/card-status.js';
import { getCardType } from '../constants/card-types.js';
import { CardUtils } from '../utils/card-utils.js';

export class CardOperations {
    constructor(board) {
        this.board = board;
    }

    calculateOptimalCardSize(content) {
        return CardUtils.calculateOptimalCardSize(content);
    }

    findNonOverlappingPosition(x, y, width = 250, height = 200) {
        const newRect = { x, y, width, height };
        
        if (!this.hasOverlapWithAny(newRect)) {
            return { x, y };
        }

        const maxIterations = 50;
        for (let iteration = 0; iteration < maxIterations; iteration++) {
            const separationVector = this.calculateSeparationVector(newRect);
            
            if (separationVector.x === 0 && separationVector.y === 0) {
                break;
            }

            const movement = Math.sqrt(separationVector.x ** 2 + separationVector.y ** 2);
            const minMovement = 1;
            
            if (movement < minMovement) {
                break;
            }

            newRect.x += separationVector.x;
            newRect.y += separationVector.y;
        }

        if (this.hasOverlapWithAny(newRect)) {
            // Coincident centers and opposing forces can leave the new card on top of an old one.
            const rightEdges = this.board.cards.map(c => c.x + (c.width || 250) + 24).sort((a, b) => a - b);
            for (const nextX of rightEdges) {
                if (nextX < x) continue;
                newRect.x = nextX;
                if (!this.hasOverlapWithAny(newRect)) break;
            }
        }
        return { x: newRect.x, y: newRect.y };
    }

    hasOverlapWithAny(rect) {
        for (const card of this.board.cards) {
            const cardRect = {
                x: card.x,
                y: card.y,
                width: card.width || 250,
                height: card.height === 'auto' ? 150 : (card.height || 150)
            };
            
            if (this.isOverlapping(rect, cardRect, 0)) {
                return true;
            }
        }
        return false;
    }

    isOverlapping(rect1, rect2, padding = 0) {
        return !(rect1.x + rect1.width + padding < rect2.x ||
                 rect2.x + rect2.width + padding < rect1.x ||
                 rect1.y + rect1.height + padding < rect2.y ||
                 rect2.y + rect2.height + padding < rect1.y);
    }

    calculateSeparationVector(rect) {
        let overlapCount = 0;
        let totalSeparationX = 0;
        let totalSeparationY = 0;

        for (const card of this.board.cards) {
            const cardRect = {
                x: card.x,
                y: card.y,
                width: card.width || 250,
                height: card.height === 'auto' ? 150 : (card.height || 150)
            };

            const overlap = this.getOverlapAmount(rect, cardRect);
            
            if (overlap.x > 0 && overlap.y > 0) {
                overlapCount++;

                const centerX1 = rect.x + rect.width / 2;
                const centerY1 = rect.y + rect.height / 2;
                const centerX2 = cardRect.x + cardRect.width / 2;
                const centerY2 = cardRect.y + cardRect.height / 2;

                const dx = centerX1 - centerX2;
                const dy = centerY1 - centerY2;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance > 0) {
                    const normalizedDx = dx / distance;
                    const normalizedDy = dy / distance;
                    
                    totalSeparationX += normalizedDx * Math.min(overlap.x, 20);
                    totalSeparationY += normalizedDy * Math.min(overlap.y, 20);
                }
            }
        }

        if (overlapCount > 0) {
            return {
                x: totalSeparationX / overlapCount,
                y: totalSeparationY / overlapCount
            };
        }

        return { x: 0, y: 0 };
    }

    getOverlapAmount(rect1, rect2) {
        const xOverlap = Math.max(0, Math.min(rect1.x + rect1.width, rect2.x + rect2.width) - Math.max(rect1.x, rect2.x));
        const yOverlap = Math.max(0, Math.min(rect1.y + rect1.height, rect2.y + rect2.height) - Math.max(rect1.y, rect2.y));
        
        return { x: xOverlap, y: yOverlap };
    }

    createCard(x, y, options = {}) {
        if (!options.skipSmartPosition) {
            const cardWidth = options.width || 250;
            const cardHeight = options.height === 'auto' ? 200 : (options.height || 200);
            const optimalPos = this.findNonOverlappingPosition(x, y, cardWidth, cardHeight);
            x = optimalPos.x;
            y = optimalPos.y;
        }

        if (options.content && options.content.length > 50 && !options.width && !options.height) {
            const optimalSize = this.calculateOptimalCardSize(options.content);
            options.width = optimalSize.width;
            options.height = optimalSize.height;
        }

        const id = `card-${this.board.cardIdCounter++}`;
        const card = {
            id: id,
            type: options.type || null,
            title: options.title || '',
            content: options.content || '',
            image: options.image || null,
            x: x,
            y: y,
            width: options.width || 160,
            height: options.height || 'auto',
            color: options.color || 'default',
            size: options.size || 'medium',
            emoji: options.emoji || '',
            status: options.status || CardStatus.DRAFT,
            aiType: options.aiType || null,
            aiConfig: options.aiConfig || null,
            aiStatus: options.aiStatus || 'draft',
            aiResult: options.aiResult || null,
            aiMetadata: options.aiMetadata || null
        };
        
        if (!card.type) {
            card.type = getCardType(card);
        }

        const stored = this.board.coreCards.addCard(card, { skipEvent: true }) ?? card;
        this.board.renderCard(stored);
        
        if (!options.skipSave) {
            this.board.dataManager.saveToStorage();
        }

        return stored;
    }

    deleteCard(cardId) {
        const card = this.board.cards.find(c => c.id === cardId);
        const cardEl = this.board.cardsLayer.querySelector(`[data-id="${cardId}"]`);
        
        const imageUrl = card && card.image
            ? (Array.isArray(card.image) ? card.image[0] : card.image)
            : null;

        if (imageUrl && typeof imageUrl === 'string' && imageUrl.startsWith('blob:')) {
            const isUploading = cardEl && cardEl.classList.contains('uploading');
            const hasError = cardEl && cardEl.classList.contains('upload-error');
            
            if (isUploading && !hasError) {
                this.board.notification.show('⏳ 图片上传中，请稍候...');
                return;
            }
            if (imageUrl.startsWith('blob:')) {
                try {
                    URL.revokeObjectURL(imageUrl);
                    console.log('[Delete] 已释放 blob URL:', imageUrl);
                } catch (e) {}
            }
        }

        this.board.connections = this.board.connections.filter(conn => {
            if (conn.from === cardId || conn.to === cardId) {
                conn.element?.remove();
                conn.hitbox?.remove();
                return false;
            }
            return true;
        });

        this.board.cards = this.board.cards.filter(c => c.id !== cardId);
        this.board.coreCards.removeCard(cardId, { skipEvent: true });
        if (cardEl) cardEl.remove();

        this.board.selectedCards.delete(cardId);
        this.board.coreSelection.deselect(cardId, { skipEvent: true });

        const groups = this.board.groupManager.getGroupsByCardId(cardId);
        groups.forEach(group => {
            this.board.groupManager.removeCardFromGroup(cardId, group.id);
        });

        this.board.dataManager.saveToStorage(true);
        this.board.notification.show('🗑️ 已删除');
        this.board.triggerAutoSave();
        this.board.throttledUpdateNavigator();
    }

    duplicateCard(cardId) {
        const originalCard = this.board.cards.find(c => c.id === cardId);
        if (!originalCard) return;

        let newCard;
        try {
            const cardCopy = JSON.parse(JSON.stringify(originalCard));
            newCard = {
                ...cardCopy,
                id: 'card-' + this.board.cardIdCounter++,
                x: originalCard.x + 30,
                y: originalCard.y + 30
            };
        } catch (err) {
            console.error('[Duplicate] 深拷贝失败:', err);
            newCard = {
                ...originalCard,
                id: 'card-' + this.board.cardIdCounter++,
                x: originalCard.x + 30,
                y: originalCard.y + 30
            };
        }

        this.board.coreCards.addCard(newCard, { skipEvent: true });
        this.board.renderCard(newCard);
        this.selectCard(newCard.id);
        this.board.dataManager.saveToStorage();
        this.board.triggerAutoSave();
        this.board.throttledUpdateNavigator();
        this.board.notification.show('📋 已复制');

        return newCard.id;
    }

    duplicateSelectedCards() {
        if (this.board.selectedCards.size === 0) {
            this.board.notification.show('⚠️ 请先选择卡片');
            return;
        }

        this.board.batchManager.startBatch('duplicateCards');

        const newCardIds = [];
        let offsetX = 0;
        let offsetY = 0;

        this.board.selectedCards.forEach(cardId => {
            const originalCard = this.board.cards.find(c => c.id === cardId);
            if (!originalCard) return;

            let newCard;
            try {
                const cardCopy = JSON.parse(JSON.stringify(originalCard));
                newCard = {
                    ...cardCopy,
                    id: 'card-' + this.board.cardIdCounter++,
                    x: originalCard.x + 30 + offsetX,
                    y: originalCard.y + 30 + offsetY
                };
            } catch (err) {
                newCard = {
                    ...originalCard,
                    id: 'card-' + this.board.cardIdCounter++,
                    x: originalCard.x + 30 + offsetX,
                    y: originalCard.y + 30 + offsetY
                };
            }

            this.board.coreCards.addCard(newCard, { skipEvent: true });
            this.board.renderCard(newCard);
            newCardIds.push(newCard.id);

            offsetX += 20;
            offsetY += 20;
        });

        this.clearSelection();
        newCardIds.forEach(id => this.selectCard(id, true));

        this.board.dataManager.saveToStorage();
        this.board.triggerAutoSave();

        this.board.batchManager.endBatch('duplicateCards', () => {
            this.board.updateNavigator();
        });

        this.board.notification.show(`📋 已复制 ${newCardIds.length} 张卡片`);
    }

    copySelectedCards() {
        if (this.board.selectedCards.size === 0) {
            this.board.notification.show('⚠️ 请先选择卡片');
            return;
        }

        this.board.clipboard = [...this.board.selectedCards].map(cardId => {
            const card = this.board.cards.find(c => c.id === cardId);
            if (!card) return null;
            
            try {
                return JSON.parse(JSON.stringify(card));
            } catch (err) {
                return { ...card };
            }
        }).filter(card => card !== null);

        this.board.clipboardCount = this.board.clipboard.length;
        this.board.clipboardTimestamp = Date.now();
        
        const summary = this.board.clipboard.map(c => [c.title, c.content].filter(Boolean).join('\n')).join('\n');
        if (!this.board.apiManager?.localDesktop) navigator.clipboard?.writeText(summary || 'Flumind').catch(() => {});
        
        this.board.notification.show(`📋 已复制 ${this.board.clipboardCount} 张卡片`);
        return summary || 'Flumind';
    }

    pasteCards() {
        if (!this.board.clipboard || this.board.clipboardCount === 0) {
            this.board.notification.show('⚠️ 剪贴板为空');
            return;
        }

        this.board.batchManager.startBatch('pasteCards');

        const newCardIds = [];
        let offsetX = 0;
        let offsetY = 0;

        this.board.clipboard.forEach(cardData => {
            const newCard = {
                ...cardData,
                id: 'card-' + this.board.cardIdCounter++,
                x: cardData.x + 50 + offsetX,
                y: cardData.y + 50 + offsetY
            };

            this.board.coreCards.addCard(newCard, { skipEvent: true });
            this.board.renderCard(newCard);
            newCardIds.push(newCard.id);

            offsetX += 30;
            offsetY += 30;
        });

        this.clearSelection();
        newCardIds.forEach(id => this.selectCard(id, true));

        this.board.dataManager.saveToStorage();
        this.board.triggerAutoSave();

        this.board.batchManager.endBatch('pasteCards', () => {
            this.board.updateNavigator();
        });

        this.board.notification.show(`📌 已粘贴 ${newCardIds.length} 张卡片`);
    }

    findAllConnectedCards(startCardId) {
        const connected = new Set();
        const queue = [startCardId];
        const visited = new Set();

        while (queue.length > 0) {
            const currentId = queue.shift();
            if (visited.has(currentId)) continue;
            visited.add(currentId);
            connected.add(currentId);

            this.board.connections.forEach(conn => {
                let nextId = null;
                if (conn.from === currentId) {
                    nextId = conn.to;
                } else if (conn.to === currentId) {
                    nextId = conn.from;
                }

                if (nextId && !visited.has(nextId)) {
                    queue.push(nextId);
                }
            });
        }

        return Array.from(connected);
    }

    findAllChildCards(startCardId) {
        const children = new Set();
        const queue = [startCardId];
        const visited = new Set();

        while (queue.length > 0) {
            const currentId = queue.shift();
            if (visited.has(currentId)) continue;
            visited.add(currentId);
            children.add(currentId);

            this.board.connections.forEach(conn => {
                if (conn.from === currentId && !visited.has(conn.to)) {
                    queue.push(conn.to);
                }
            });
        }

        return Array.from(children);
    }

    findParentCard(cardId) {
        const incomingConnections = this.board.connections.filter(conn => conn.to === cardId);
        
        if (incomingConnections.length === 0) {
            return null;
        }

        const parentConnection = incomingConnections[0];
        return this.board.cards.find(c => c.id === parentConnection.from) || null;
    }

    selectCard(cardId, addToSelection = false) {
        if (!addToSelection) {
            this.clearSelection();
        }

        if (this.board.selectedCards.has(cardId)) {
            this.board.selectedCards.delete(cardId);
            this.board.coreSelection.deselect(cardId, { skipEvent: true });
        } else {
            this.board.selectedCards.add(cardId);
            this.board.coreSelection.select(cardId, { skipEvent: true, mode: 'add' });
        }

        this.updateCardSelection();
    }

    clearSelection() {
        this.board.selectedCards.clear();
        this.board.coreSelection.clearSelection({ skipEvent: true });
        this.board.selectedConnection = null;
        this.board.selectedGroup = null;
        this.board.isSingleGroupMode = false;
        this.updateCardSelection();
        this.board.connectionManager.updateConnectionSelection();
        this.board.groupManager.updateGroupSelection();
    }

    updateCardSelection() {
        this.board.cardsLayer.querySelectorAll('.card').forEach(cardEl => {
            const cardId = cardEl.dataset.id;
            const isSelected = this.board.selectedCards.has(cardId);
            cardEl.classList.toggle('selected', isSelected);
        });
    }

    selectAllConnectedCards(cardId) {
        this.clearSelection();
        const connectedCardIds = this.findAllConnectedCards(cardId);

        connectedCardIds.forEach(id => {
            this.board.selectedCards.add(id);
            const cardEl = this.board.cardsLayer.querySelector(`[data-id="${id}"]`);
            if (cardEl) {
                cardEl.classList.add('selected');
            }
        });

        this.board.notification.show(`🔗 已选中 ${connectedCardIds.length} 张连接的卡片`);
    }

    selectAllChildCards(cardId) {
        this.clearSelection();
        const childCardIds = this.findAllChildCards(cardId);

        childCardIds.forEach(id => {
            this.board.selectedCards.add(id);
            const cardEl = this.board.cardsLayer.querySelector(`[data-id="${id}"]`);
            if (cardEl) {
                cardEl.classList.add('selected');
            }
        });

        this.board.notification.show(`🌳 已选中 ${childCardIds.length} 张子节点卡片`);
    }

    selectCardByDirection(direction) {
        if (this.board.selectedCards.size !== 1) {
            return;
        }

        const currentCardId = [...this.board.selectedCards][0];
        const currentCard = this.board.cards.find(c => c.id === currentCardId);
        if (!currentCard) return;

        const currentCardEl = this.board.cardsLayer.querySelector(`[data-id="${currentCardId}"]`);
        const currentWidth = currentCardEl ? currentCardEl.offsetWidth : (currentCard.width || 200);
        const currentHeight = currentCardEl ? currentCardEl.offsetHeight : 150;
        const currentCenterX = currentCard.x + currentWidth / 2;
        const currentCenterY = currentCard.y + currentHeight / 2;

        let candidates = [];
        
        switch (direction) {
            case 'ArrowUp':
                candidates = this.board.cards.filter(c => {
                    if (c.id === currentCardId) return false;
                    const cardEl = this.board.cardsLayer.querySelector(`[data-id="${c.id}"]`);
                    const height = cardEl ? cardEl.offsetHeight : 150;
                    const centerY = c.y + height / 2;
                    return centerY < currentCenterY;
                });
                break;
                
            case 'ArrowDown':
                candidates = this.board.cards.filter(c => {
                    if (c.id === currentCardId) return false;
                    const cardEl = this.board.cardsLayer.querySelector(`[data-id="${c.id}"]`);
                    const height = cardEl ? cardEl.offsetHeight : 150;
                    const centerY = c.y + height / 2;
                    return centerY > currentCenterY;
                });
                break;
                
            case 'ArrowLeft':
                candidates = this.board.cards.filter(c => {
                    if (c.id === currentCardId) return false;
                    const cardEl = this.board.cardsLayer.querySelector(`[data-id="${c.id}"]`);
                    const width = cardEl ? cardEl.offsetWidth : (c.width || 200);
                    const centerX = c.x + width / 2;
                    return centerX < currentCenterX;
                });
                break;
                
            case 'ArrowRight':
                candidates = this.board.cards.filter(c => {
                    if (c.id === currentCardId) return false;
                    const cardEl = this.board.cardsLayer.querySelector(`[data-id="${c.id}"]`);
                    const width = cardEl ? cardEl.offsetWidth : (c.width || 200);
                    const centerX = c.x + width / 2;
                    return centerX > currentCenterX;
                });
                break;
        }

        if (candidates.length === 0) {
            return;
        }

        const candidatesWithDistance = candidates.map(card => {
            const cardEl = this.board.cardsLayer.querySelector(`[data-id="${card.id}"]`);
            const width = cardEl ? cardEl.offsetWidth : (card.width || 200);
            const height = cardEl ? cardEl.offsetHeight : 150;
            const centerX = card.x + width / 2;
            const centerY = card.y + height / 2;
            
            const deltaX = centerX - currentCenterX;
            const deltaY = centerY - currentCenterY;
            
            let distance;
            if (direction === 'ArrowUp' || direction === 'ArrowDown') {
                const yDistance = Math.abs(deltaY);
                const xOffset = Math.abs(deltaX);
                distance = yDistance + xOffset * 0.3;
            } else {
                const xDistance = Math.abs(deltaX);
                const yOffset = Math.abs(deltaY);
                distance = xDistance + yOffset * 0.3;
            }
            
            return { card, distance };
        });

        candidatesWithDistance.sort((a, b) => a.distance - b.distance);
        const nearestCard = candidatesWithDistance[0].card;

        this.selectCard(nearestCard.id);
    }

    createSiblingCard() {
        if (this.board.selectedCards.size !== 1) {
            if (this.board.selectedCards.size === 0) {
                this.board.notification.show('💡 请先选中一张卡片');
            } else {
                this.board.notification.show('💡 只能选中一张卡片使用此功能');
            }
            return;
        }

        const cardId = [...this.board.selectedCards][0];
        const currentCard = this.board.cards.find(c => c.id === cardId);
        if (!currentCard) return;

        const parentCard = this.findParentCard(cardId);

        if (parentCard) {
            const parentCardEl = this.board.cardsLayer.querySelector(`[data-id="${parentCard.id}"]`);
            const parentWidth = parentCardEl ? parentCardEl.offsetWidth : 250;
            
            const currentCardEl = this.board.cardsLayer.querySelector(`[data-id="${cardId}"]`);
            const currentHeight = currentCardEl ? currentCardEl.offsetHeight : 150;
            const verticalSpacing = 50;
            
            const newX = parentCard.x + parentWidth + 90;
            const newY = currentCard.y + currentHeight + verticalSpacing;

            const parentColor = parentCard.color || 'default';

            const newCard = this.createCard(newX, newY, {
                title: '',
                content: '',
                color: parentColor
            });

            this.board.connectionManager.createConnection(
                parentCard.id,
                newCard.id,
                'right',
                'left'
            );

            const parentGroups = this.board.groupManager.getGroupsByCardId(parentCard.id);
            if (parentGroups.length > 0) {
                parentGroups.forEach(group => {
                    this.board.groupManager.addCardToGroup(newCard.id, group.id);
                });
            }

            this.selectCard(newCard.id);
            this.board.notification.show('✨ 已创建同级节点');
        } else {
            const { width: viewportWidth, height: viewportHeight } = this.board.getViewportSize();
            const centerX = (-this.board.canvas.offsetX + viewportWidth / 2) / this.board.canvas.scale - 125;
            const centerY = (-this.board.canvas.offsetY + viewportHeight / 2) / this.board.canvas.scale - 100;

            const newCard = this.createCard(centerX, centerY, {
                title: '',
                content: ''
            });

            this.selectCard(newCard.id);
            this.board.notification.show('✨ 已创建新卡片（当前为根节点）');
        }
    }

    getNearestEdge(cardEl, event) {
        const rect = cardEl.getBoundingClientRect();

        const containerRect = this.board.container.getBoundingClientRect();
        const mouseX = (event.clientX - containerRect.left - this.board.canvas.offsetX) / this.board.canvas.scale;
        const mouseY = (event.clientY - containerRect.top - this.board.canvas.offsetY) / this.board.canvas.scale;

        const cardLeft = parseFloat(cardEl.style.left);
        const cardTop = parseFloat(cardEl.style.top);
        const cardRight = cardLeft + rect.width;
        const cardBottom = cardTop + rect.height;

        const distToLeft = Math.abs(mouseX - cardLeft);
        const distToRight = Math.abs(mouseX - cardRight);
        const distToTop = Math.abs(mouseY - cardTop);
        const distToBottom = Math.abs(mouseY - cardBottom);

        const minDist = Math.min(distToLeft, distToRight, distToTop, distToBottom);

        if (minDist === distToLeft) return 'left';
        if (minDist === distToRight) return 'right';
        if (minDist === distToTop) return 'top';
        return 'bottom';
    }
}
