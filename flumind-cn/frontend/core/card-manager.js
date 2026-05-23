/**
 * 模块名称：CardManager
 * 职责：卡片 CRUD 操作、卡片查询、卡片分组
 * 
 * 使用方式：
 * import { CardManager } from './core/card-manager.js';
 * 
 * const cardManager = new CardManager({ eventBus, cardRegistry });
 * cardManager.addCard({ title: '新卡片', x: 100, y: 100 });
 */

import { Events } from './event-bus.js';

export class CardManager {
    constructor(deps = {}) {
        this.eventBus = deps.eventBus;
        this.cardRegistry = deps.cardRegistry;
        this.cards = [];
        this.groups = [];
        this._idCounter = 0;
    }

    generateId() {
        return 'card-' + Date.now() + '-' + (++this._idCounter);
    }

    addCard(cardData, options = {}) {
        const card = {
            id: cardData.id || this.generateId(),
            title: cardData.title || '',
            content: cardData.content || '',
            x: cardData.x ?? 0,
            y: cardData.y ?? 0,
            width: cardData.width ?? 200,
            height: cardData.height ?? 150,
            type: cardData.type || 'text',
            status: cardData.status || 'draft',
            createdAt: cardData.createdAt || Date.now(),
            updatedAt: Date.now(),
            ...cardData
        };

        this.cards.push(card);

        if (!options.skipEvent) {
            this._emitCardAdded(card);
        }

        return card;
    }

    removeCard(cardId, options = {}) {
        const index = this.cards.findIndex(c => c.id === cardId);
        if (index === -1) {
            return { success: false, error: '卡片不存在' };
        }

        const [removedCard] = this.cards.splice(index, 1);

        this._removeCardFromAllGroups(cardId);

        if (!options.skipEvent) {
            this._emitCardRemoved(removedCard);
        }

        return { success: true, card: removedCard };
    }

    updateCard(cardId, updates, options = {}) {
        const card = this.cards.find(c => c.id === cardId);
        if (!card) {
            return { success: false, error: '卡片不存在' };
        }

        const oldValues = {};
        Object.keys(updates).forEach(key => {
            oldValues[key] = card[key];
            card[key] = updates[key];
        });

        card.updatedAt = Date.now();

        if (!options.skipEvent) {
            this._emitCardUpdated(card, updates, oldValues);
        }

        return { success: true, card };
    }

    getCard(cardId) {
        return this.cards.find(c => c.id === cardId) || null;
    }

    getCards() {
        return [...this.cards];
    }

    getCardsByType(type) {
        return this.cards.filter(c => c.type === type);
    }

    getCardsByStatus(status) {
        return this.cards.filter(c => c.status === status);
    }

    findCards(predicate) {
        return this.cards.filter(predicate);
    }

    findCardById(cardId) {
        return this.cards.find(c => c.id === cardId);
    }

    getCardCount() {
        return this.cards.length;
    }

    hasCard(cardId) {
        return this.cards.some(c => c.id === cardId);
    }

    moveCard(cardId, x, y, options = {}) {
        return this.updateCard(cardId, { x, y }, options);
    }

    resizeCard(cardId, width, height, options = {}) {
        return this.updateCard(cardId, { width, height }, options);
    }

    setCardContent(cardId, content, options = {}) {
        return this.updateCard(cardId, { content }, options);
    }

    setCardTitle(cardId, title, options = {}) {
        return this.updateCard(cardId, { title }, options);
    }

    duplicateCard(cardId, options = {}) {
        const original = this.getCard(cardId);
        if (!original) {
            return { success: false, error: '卡片不存在' };
        }

        const newCard = this.addCard({
            ...original,
            id: undefined,
            x: original.x + 30,
            y: original.y + 30,
            createdAt: undefined,
            updatedAt: undefined
        }, options);

        return { success: true, card: newCard };
    }

    clearAll(options = {}) {
        const removedCards = [...this.cards];
        this.cards = [];
        this.groups = [];

        if (!options.skipEvent) {
            removedCards.forEach(card => {
                this._emitCardRemoved(card);
            });
        }

        return { success: true, count: removedCards.length };
    }

    addGroup(groupData, options = {}) {
        const group = {
            id: groupData.id || 'group-' + Date.now(),
            name: groupData.name || '',
            cardIds: groupData.cardIds || [],
            color: groupData.color || '#3b82f6',
            createdAt: groupData.createdAt || Date.now(),
            ...groupData
        };

        this.groups.push(group);

        if (!options.skipEvent) {
            this.eventBus?.emit(Events.GROUP_ADDED, { group });
        }

        return group;
    }

    removeGroup(groupId, options = {}) {
        const index = this.groups.findIndex(g => g.id === groupId);
        if (index === -1) {
            return { success: false, error: '分组不存在' };
        }

        const [removedGroup] = this.groups.splice(index, 1);

        if (!options.skipEvent) {
            this.eventBus?.emit(Events.GROUP_REMOVED, { group: removedGroup });
        }

        return { success: true, group: removedGroup };
    }

    addCardToGroup(cardId, groupId) {
        const group = this.groups.find(g => g.id === groupId);
        if (!group) {
            return { success: false, error: '分组不存在' };
        }

        if (!group.cardIds.includes(cardId)) {
            group.cardIds.push(cardId);
        }

        return { success: true };
    }

    removeCardFromGroup(cardId, groupId) {
        const group = this.groups.find(g => g.id === groupId);
        if (!group) {
            return { success: false, error: '分组不存在' };
        }

        group.cardIds = group.cardIds.filter(id => id !== cardId);

        return { success: true };
    }

    _removeCardFromAllGroups(cardId) {
        this.groups.forEach(group => {
            group.cardIds = group.cardIds.filter(id => id !== cardId);
        });
    }

    getGroups() {
        return [...this.groups];
    }

    getGroupsByCardId(cardId) {
        return this.groups.filter(g => g.cardIds.includes(cardId));
    }

    getCardsInGroup(groupId) {
        const group = this.groups.find(g => g.id === groupId);
        if (!group) return [];

        return this.cards.filter(c => group.cardIds.includes(c.id));
    }

    exportData() {
        return {
            cards: this.cards.map(c => ({ ...c })),
            groups: this.groups.map(g => ({ ...g }))
        };
    }

    importData(data, options = {}) {
        if (data.cards) {
            this.cards = data.cards.map(c => ({ ...c }));
        }
        if (data.groups) {
            this.groups = data.groups.map(g => ({ ...g }));
        }

        if (!options.skipEvent) {
            this.eventBus?.emit(Events.DATA_IMPORTED, { 
                cardCount: this.cards.length,
                groupCount: this.groups.length
            });
        }

        return { 
            success: true, 
            cardCount: this.cards.length,
            groupCount: this.groups.length
        };
    }

    _emitCardAdded(card) {
        if (this.eventBus) {
            this.eventBus.emit(Events.CARD_ADDED, { card });
        }
    }

    _emitCardRemoved(card) {
        if (this.eventBus) {
            this.eventBus.emit(Events.CARD_REMOVED, { card });
        }
    }

    _emitCardUpdated(card, changes, oldValues) {
        if (this.eventBus) {
            this.eventBus.emit(Events.CARD_UPDATED, { card, changes, oldValues });
        }
    }

    destroy() {
        this.cards = [];
        this.groups = [];
        this._idCounter = 0;
    }
}

export default CardManager;

console.log('[CardManager] 模块已加载');
