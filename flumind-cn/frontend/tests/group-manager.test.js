import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GroupManager } from '../groups/group-manager.js';

describe('GroupManager', () => {
    let groupManager;
    let mockBoard;

    beforeEach(() => {
        mockBoard = {
            cards: [],
            cardGroups: [],
            selectedCards: new Set(),
            connections: [],
            groupIdCounter: 1,
            showToast: vi.fn(),
            saveToStorage: vi.fn(),
            updateAllConnections: vi.fn(),
            cardsLayer: {
                querySelector: vi.fn(() => null),
                querySelectorAll: vi.fn(() => [])
            },
            container: {},
            clearSelection: vi.fn(),
            selectCard: vi.fn()
        };
        groupManager = new GroupManager(mockBoard);
    });

    describe('constructor', () => {
        it('应该正确初始化 board 引用', () => {
            expect(groupManager.board).toBe(mockBoard);
        });
    });

    describe('getGroupsByCardId', () => {
        it('应该返回包含指定卡片的所有分组', () => {
            mockBoard.cardGroups = [
                { id: 'group1', cardIds: ['card1', 'card2'] },
                { id: 'group2', cardIds: ['card2', 'card3'] }
            ];
            
            const groups = groupManager.getGroupsByCardId('card2');
            
            expect(groups.length).toBe(2);
        });

        it('卡片不在任何分组时应返回空数组', () => {
            mockBoard.cardGroups = [
                { id: 'group1', cardIds: ['card1', 'card2'] }
            ];
            
            const groups = groupManager.getGroupsByCardId('card3');
            
            expect(groups.length).toBe(0);
        });
    });

    describe('getGroupByCardId', () => {
        it('应该返回包含指定卡片的第一个分组', () => {
            mockBoard.cardGroups = [
                { id: 'group1', cardIds: ['card1', 'card2'] }
            ];
            
            const group = groupManager.getGroupByCardId('card1');
            
            expect(group).not.toBeNull();
            expect(group.id).toBe('group1');
        });

        it('卡片不在任何分组时应返回 undefined', () => {
            mockBoard.cardGroups = [];
            
            const group = groupManager.getGroupByCardId('card1');
            
            expect(group).toBeUndefined();
        });
    });

    describe('canCreateNewGroup', () => {
        it('少于两张卡片时应返回不允许', () => {
            mockBoard.cards = [{ id: 'card1' }];
            
            const result = groupManager.canCreateNewGroup(['card1']);
            
            expect(result.allowed).toBe(false);
        });

        it('两张及以上卡片时应返回允许', () => {
            mockBoard.cards = [
                { id: 'card1' },
                { id: 'card2' }
            ];
            
            const result = groupManager.canCreateNewGroup(['card1', 'card2']);
            
            expect(result.allowed).toBe(true);
        });
    });
});
