/**
 * CardManager 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CardManager } from '../../core/card-manager.js';
import { Events } from '../../core/event-bus.js';
import { EventBus } from '../../core/event-bus.js';

describe('CardManager', () => {
    let cardManager;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        cardManager = new CardManager({ eventBus });
    });

    afterEach(() => {
        cardManager.destroy();
    });

    describe('基本功能', () => {
        it('应该正确创建实例', () => {
            expect(cardManager).toBeInstanceOf(CardManager);
            expect(cardManager.getCards()).toEqual([]);
            expect(cardManager.getCardCount()).toBe(0);
        });

        it('generateId 应该生成唯一 ID', () => {
            const id1 = cardManager.generateId();
            const id2 = cardManager.generateId();
            
            expect(id1).not.toBe(id2);
            expect(id1).toMatch(/^card-\d+-\d+$/);
        });
    });

    describe('添加卡片', () => {
        it('addCard 应该添加卡片', () => {
            const card = cardManager.addCard({ title: '测试卡片', x: 100, y: 200 });
            
            expect(card.title).toBe('测试卡片');
            expect(card.x).toBe(100);
            expect(card.y).toBe(200);
            expect(card.id).toBeDefined();
            expect(cardManager.getCardCount()).toBe(1);
        });

        it('addCard 应该发布 CARD_ADDED 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.CARD_ADDED, callback);
            
            cardManager.addCard({ title: '测试' });
            
            expect(callback).toHaveBeenCalledWith({
                card: expect.objectContaining({ title: '测试' })
            });
        });

        it('addCard skipEvent 应该不发布事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.CARD_ADDED, callback);
            
            cardManager.addCard({ title: '测试' }, { skipEvent: true });
            
            expect(callback).not.toHaveBeenCalled();
        });

        it('addCard 应该使用提供的 ID', () => {
            const card = cardManager.addCard({ id: 'custom-id', title: '测试' });
            
            expect(card.id).toBe('custom-id');
        });

        it('addCard 应该设置默认值', () => {
            const card = cardManager.addCard({});
            
            expect(card.width).toBe(200);
            expect(card.height).toBe(150);
            expect(card.type).toBe('text');
            expect(card.status).toBe('draft');
        });
    });

    describe('删除卡片', () => {
        it('removeCard 应该删除卡片', () => {
            const card = cardManager.addCard({ title: '测试' });
            
            const result = cardManager.removeCard(card.id);
            
            expect(result.success).toBe(true);
            expect(cardManager.getCardCount()).toBe(0);
        });

        it('removeCard 应该发布 CARD_REMOVED 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.CARD_REMOVED, callback);
            
            const card = cardManager.addCard({ title: '测试' });
            cardManager.removeCard(card.id);
            
            expect(callback).toHaveBeenCalled();
        });

        it('removeCard 不存在的卡片应该返回错误', () => {
            const result = cardManager.removeCard('not-exist');
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('卡片不存在');
        });

        it('removeCard 应该从所有分组中移除', () => {
            const card = cardManager.addCard({ title: '测试' });
            cardManager.addGroup({ id: 'group-1', cardIds: [card.id] });
            
            cardManager.removeCard(card.id);
            
            const groups = cardManager.getGroupsByCardId(card.id);
            expect(groups).toHaveLength(0);
        });
    });

    describe('更新卡片', () => {
        it('updateCard 应该更新卡片属性', () => {
            const card = cardManager.addCard({ title: '原标题' });
            
            const result = cardManager.updateCard(card.id, { title: '新标题' });
            
            expect(result.success).toBe(true);
            expect(result.card.title).toBe('新标题');
        });

        it('updateCard 应该发布 CARD_UPDATED 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.CARD_UPDATED, callback);
            
            const card = cardManager.addCard({ title: '测试' });
            cardManager.updateCard(card.id, { title: '新标题' });
            
            expect(callback).toHaveBeenCalledWith({
                card: expect.objectContaining({ title: '新标题' }),
                changes: { title: '新标题' },
                oldValues: { title: '测试' }
            });
        });

        it('updateCard 不存在的卡片应该返回错误', () => {
            const result = cardManager.updateCard('not-exist', { title: '新标题' });
            
            expect(result.success).toBe(false);
        });

        it('updateCard 应该更新 updatedAt', () => {
            const card = cardManager.addCard({ title: '测试' });
            const oldUpdatedAt = card.updatedAt;
            
            cardManager.updateCard(card.id, { title: '新标题' });
            
            expect(card.updatedAt).toBeGreaterThanOrEqual(oldUpdatedAt);
        });
    });

    describe('查询卡片', () => {
        beforeEach(() => {
            cardManager.addCard({ id: 'card-1', type: 'text', status: 'draft' });
            cardManager.addCard({ id: 'card-2', type: 'ai-prompt', status: 'completed' });
            cardManager.addCard({ id: 'card-3', type: 'text', status: 'completed' });
        });

        it('getCard 应该返回指定卡片', () => {
            const card = cardManager.getCard('card-1');
            
            expect(card).toBeDefined();
            expect(card.id).toBe('card-1');
        });

        it('getCard 不存在应该返回 null', () => {
            const card = cardManager.getCard('not-exist');
            
            expect(card).toBeNull();
        });

        it('getCards 应该返回所有卡片副本', () => {
            const cards = cardManager.getCards();
            
            expect(cards).toHaveLength(3);
            cards.push({ id: 'new' });
            expect(cardManager.getCardCount()).toBe(3);
        });

        it('getCardsByType 应该返回指定类型的卡片', () => {
            const cards = cardManager.getCardsByType('text');
            
            expect(cards).toHaveLength(2);
        });

        it('getCardsByStatus 应该返回指定状态的卡片', () => {
            const cards = cardManager.getCardsByStatus('completed');
            
            expect(cards).toHaveLength(2);
        });

        it('findCards 应该使用自定义谓词', () => {
            const cards = cardManager.findCards(c => c.type === 'ai-prompt');
            
            expect(cards).toHaveLength(1);
            expect(cards[0].id).toBe('card-2');
        });

        it('hasCard 应该返回正确结果', () => {
            expect(cardManager.hasCard('card-1')).toBe(true);
            expect(cardManager.hasCard('not-exist')).toBe(false);
        });
    });

    describe('便捷方法', () => {
        it('moveCard 应该更新位置', () => {
            const card = cardManager.addCard({ x: 0, y: 0 });
            
            cardManager.moveCard(card.id, 100, 200);
            
            expect(card.x).toBe(100);
            expect(card.y).toBe(200);
        });

        it('resizeCard 应该更新尺寸', () => {
            const card = cardManager.addCard({ width: 200, height: 150 });
            
            cardManager.resizeCard(card.id, 300, 250);
            
            expect(card.width).toBe(300);
            expect(card.height).toBe(250);
        });

        it('setCardContent 应该更新内容', () => {
            const card = cardManager.addCard({ content: '' });
            
            cardManager.setCardContent(card.id, '新内容');
            
            expect(card.content).toBe('新内容');
        });

        it('duplicateCard 应该复制卡片', () => {
            const original = cardManager.addCard({ title: '原卡片', x: 100, y: 100 });
            
            const result = cardManager.duplicateCard(original.id);
            
            expect(result.success).toBe(true);
            expect(result.card.title).toBe('原卡片');
            expect(result.card.x).toBe(130);
            expect(result.card.y).toBe(130);
            expect(result.card.id).not.toBe(original.id);
            expect(cardManager.getCardCount()).toBe(2);
        });
    });

    describe('分组管理', () => {
        it('addGroup 应该添加分组', () => {
            const group = cardManager.addGroup({ name: '测试分组' });
            
            expect(group.name).toBe('测试分组');
            expect(cardManager.getGroups()).toHaveLength(1);
        });

        it('removeGroup 应该删除分组', () => {
            cardManager.addGroup({ id: 'group-1' });
            
            const result = cardManager.removeGroup('group-1');
            
            expect(result.success).toBe(true);
            expect(cardManager.getGroups()).toHaveLength(0);
        });

        it('addCardToGroup 应该添加卡片到分组', () => {
            const card = cardManager.addCard({});
            cardManager.addGroup({ id: 'group-1' });
            
            const result = cardManager.addCardToGroup(card.id, 'group-1');
            
            expect(result.success).toBe(true);
            const cards = cardManager.getCardsInGroup('group-1');
            expect(cards).toHaveLength(1);
        });

        it('removeCardFromGroup 应该从分组移除卡片', () => {
            const card = cardManager.addCard({});
            cardManager.addGroup({ id: 'group-1', cardIds: [card.id] });
            
            cardManager.removeCardFromGroup(card.id, 'group-1');
            
            const cards = cardManager.getCardsInGroup('group-1');
            expect(cards).toHaveLength(0);
        });

        it('getGroupsByCardId 应该返回卡片所属分组', () => {
            const card = cardManager.addCard({});
            cardManager.addGroup({ id: 'group-1', cardIds: [card.id] });
            cardManager.addGroup({ id: 'group-2', cardIds: [card.id] });
            
            const groups = cardManager.getGroupsByCardId(card.id);
            
            expect(groups).toHaveLength(2);
        });
    });

    describe('数据导入导出', () => {
        it('exportData 应该导出数据', () => {
            cardManager.addCard({ title: '卡片1' });
            cardManager.addCard({ title: '卡片2' });
            cardManager.addGroup({ name: '分组1' });
            
            const data = cardManager.exportData();
            
            expect(data.cards).toHaveLength(2);
            expect(data.groups).toHaveLength(1);
        });

        it('importData 应该导入数据', () => {
            const result = cardManager.importData({
                cards: [{ id: 'card-1', title: '导入卡片' }],
                groups: [{ id: 'group-1', name: '导入分组' }]
            });
            
            expect(result.success).toBe(true);
            expect(result.cardCount).toBe(1);
            expect(result.groupCount).toBe(1);
        });

        it('importData 应该发布 DATA_IMPORTED 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.DATA_IMPORTED, callback);
            
            cardManager.importData({ cards: [{ id: 'card-1' }] });
            
            expect(callback).toHaveBeenCalledWith({
                cardCount: 1,
                groupCount: 0
            });
        });
    });

    describe('清空', () => {
        it('clearAll 应该清空所有卡片和分组', () => {
            cardManager.addCard({ title: '卡片1' });
            cardManager.addCard({ title: '卡片2' });
            cardManager.addGroup({ name: '分组1' });
            
            const result = cardManager.clearAll();
            
            expect(result.success).toBe(true);
            expect(result.count).toBe(2);
            expect(cardManager.getCardCount()).toBe(0);
            expect(cardManager.getGroups()).toHaveLength(0);
        });
    });

    describe('销毁', () => {
        it('destroy 应该清理所有数据', () => {
            cardManager.addCard({ title: '测试' });
            cardManager.addGroup({ name: '分组' });
            
            cardManager.destroy();
            
            expect(cardManager.cards).toEqual([]);
            expect(cardManager.groups).toEqual([]);
        });
    });
});
