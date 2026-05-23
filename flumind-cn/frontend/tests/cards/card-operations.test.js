/**
 * @module card-operations.test
 * @description CardOperations 核心方法测试
 * @入口 describe('CardOperations')
 * @核心能力 验证卡片操作的核心逻辑
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CardOperations } from '../../cards/card-operations.js';

describe('CardOperations', () => {
    let cardOperations;
    let mockBoard;

    beforeEach(() => {
        mockBoard = {
            cards: [],
            cardIdCounter: 1,
            coreCards: {
                addCard: vi.fn((card) => {
                    mockBoard.cards.push(card);
                }),
                removeCard: vi.fn((cardId) => {
                    mockBoard.cards = mockBoard.cards.filter(c => c.id !== cardId);
                })
            },
            coreSelection: {
                clearSelection: vi.fn(),
                setSelection: vi.fn(),
                deselect: vi.fn()
            },
            renderCard: vi.fn(),
            dataManager: {
                saveToStorage: vi.fn()
            },
            batchManager: {
                startBatch: vi.fn(),
                endBatch: vi.fn((name, callback) => callback && callback())
            },
            notification: {
                show: vi.fn()
            },
            cardsLayer: {
                querySelector: vi.fn(),
                querySelectorAll: vi.fn(() => [])
            },
            connections: [],
            connectionManager: {
                getConnectionsForCard: vi.fn(() => []),
                updateConnectionSelection: vi.fn()
            },
            groupManager: {
                getGroupsByCardId: vi.fn(() => []),
                updateGroupSelection: vi.fn()
            },
            selectedCards: new Set(),
            selectedConnection: null,
            selectedGroup: null,
            isSingleGroupMode: false,
            canvas: {
                scale: 1,
                offsetX: 0,
                offsetY: 0
            },
            showToast: vi.fn(),
            updateCardSelection: vi.fn(),
            triggerAutoSave: vi.fn(),
            throttledUpdateNavigator: vi.fn()
        };

        cardOperations = new CardOperations(mockBoard);
    });

    describe('createCard', () => {
        it('应该创建一个新卡片', () => {
            const card = cardOperations.createCard(100, 100);

            expect(card).toBeDefined();
            expect(card.id).toBe('card-1');
            expect(card.x).toBe(100);
            expect(card.y).toBe(100);
            expect(mockBoard.coreCards.addCard).toHaveBeenCalled();
            expect(mockBoard.renderCard).toHaveBeenCalled();
        });

        it('应该使用传入的选项创建卡片', () => {
            const card = cardOperations.createCard(200, 200, {
                title: '测试标题',
                content: '测试内容',
                color: 'blue',
                width: 300,
                height: 200
            });

            expect(card.title).toBe('测试标题');
            expect(card.content).toBe('测试内容');
            expect(card.color).toBe('blue');
            expect(card.width).toBe(300);
            expect(card.height).toBe(200);
        });

        it('当 skipSave 为 true 时不应该保存', () => {
            cardOperations.createCard(100, 100, { skipSave: true });

            expect(mockBoard.dataManager.saveToStorage).not.toHaveBeenCalled();
        });

        it('默认应该保存到存储', () => {
            cardOperations.createCard(100, 100);

            expect(mockBoard.dataManager.saveToStorage).toHaveBeenCalled();
        });
    });

    describe('deleteCard', () => {
        it('应该删除存在的卡片', () => {
            const card = { id: 'card-1', x: 100, y: 100 };
            mockBoard.cards.push(card);
            mockBoard.cardsLayer.querySelector.mockReturnValue({
                remove: vi.fn()
            });

            cardOperations.deleteCard('card-1');

            expect(mockBoard.coreCards.removeCard).toHaveBeenCalledWith('card-1', { skipEvent: true });
        });
    });

    describe('isOverlapping', () => {
        it('应该检测重叠的矩形', () => {
            const rect1 = { x: 0, y: 0, width: 100, height: 100 };
            const rect2 = { x: 50, y: 50, width: 100, height: 100 };

            expect(cardOperations.isOverlapping(rect1, rect2)).toBe(true);
        });

        it('应该检测不重叠的矩形', () => {
            const rect1 = { x: 0, y: 0, width: 100, height: 100 };
            const rect2 = { x: 200, y: 200, width: 100, height: 100 };

            expect(cardOperations.isOverlapping(rect1, rect2)).toBe(false);
        });

        it('应该考虑 padding 参数', () => {
            const rect1 = { x: 0, y: 0, width: 100, height: 100 };
            const rect2 = { x: 110, y: 110, width: 100, height: 100 };

            expect(cardOperations.isOverlapping(rect1, rect2, 20)).toBe(true);
            expect(cardOperations.isOverlapping(rect1, rect2, 0)).toBe(false);
        });
    });

    describe('findNonOverlappingPosition', () => {
        it('没有重叠时应该返回原位置', () => {
            const pos = cardOperations.findNonOverlappingPosition(100, 100);

            expect(pos.x).toBe(100);
            expect(pos.y).toBe(100);
        });

        it('有重叠时应该尝试寻找新位置', () => {
            mockBoard.cards.push({
                id: 'existing-card',
                x: 100,
                y: 100,
                width: 250,
                height: 200
            });

            const pos = cardOperations.findNonOverlappingPosition(150, 150);

            expect(pos).toBeDefined();
            expect(typeof pos.x).toBe('number');
            expect(typeof pos.y).toBe('number');
        });
    });

    describe('calculateOptimalCardSize', () => {
        it('短内容应该返回有效尺寸', () => {
            const size = cardOperations.calculateOptimalCardSize('短文本');

            expect(size.width).toBeGreaterThan(0);
            expect(size.height).toBeGreaterThan(0);
        });

        it('长内容应该返回较大尺寸', () => {
            const longContent = '这是一段很长的文本内容，'.repeat(20);
            const shortSize = cardOperations.calculateOptimalCardSize('短文本');
            const longSize = cardOperations.calculateOptimalCardSize(longContent);

            expect(longSize.width).toBeGreaterThanOrEqual(shortSize.width);
        });
    });

    describe('getOverlapAmount', () => {
        it('应该计算重叠量', () => {
            const rect1 = { x: 0, y: 0, width: 100, height: 100 };
            const rect2 = { x: 50, y: 50, width: 100, height: 100 };

            const overlap = cardOperations.getOverlapAmount(rect1, rect2);

            expect(overlap.x).toBe(50);
            expect(overlap.y).toBe(50);
        });

        it('不重叠时应该返回 0', () => {
            const rect1 = { x: 0, y: 0, width: 100, height: 100 };
            const rect2 = { x: 200, y: 200, width: 100, height: 100 };

            const overlap = cardOperations.getOverlapAmount(rect1, rect2);

            expect(overlap.x).toBe(0);
            expect(overlap.y).toBe(0);
        });
    });
});
