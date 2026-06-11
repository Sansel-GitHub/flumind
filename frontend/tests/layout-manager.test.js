import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LayoutManager } from '../layout/auto-layout.js';

describe('LayoutManager', () => {
    let layoutManager;
    let mockBoard;

    beforeEach(() => {
        mockBoard = {
            cards: [],
            connections: [],
            cardGroups: [],
            selectedCards: new Set(),
            isOrganizing: false,
            showToast: vi.fn(),
            notification: { show: vi.fn() },
            updateAllConnections: vi.fn(),
            saveToStorage: vi.fn(),
            throttledUpdateNavigator: vi.fn(),
            fitView: vi.fn(),
            getConnectedGroups: vi.fn(() => []),
            updateGroupBounds: vi.fn(),
            calculateCardsBounds: vi.fn(() => ({ minX: 0, minY: 0, maxX: 200, maxY: 150 })),
            cardsLayer: {
                querySelector: vi.fn(() => ({
                    offsetWidth: 200,
                    offsetHeight: 150
                }))
            }
        };
        layoutManager = new LayoutManager(mockBoard);
    });

    describe('constructor', () => {
        it('应该正确初始化 board 引用', () => {
            expect(layoutManager.board).toBe(mockBoard);
        });
    });

    describe('organizeCards', () => {
        it('空卡片时应显示提示', () => {
            layoutManager.organizeCards();
            expect(mockBoard.notification.show).toHaveBeenCalledWith('💡 没有卡片可整理');
        });

        it('只有一张卡片时应显示提示', () => {
            mockBoard.cards = [{ id: '1', x: 0, y: 0 }];
            layoutManager.organizeCards();
            expect(mockBoard.notification.show).toHaveBeenCalledWith('💡 只有一张卡片，无需整理');
        });

        it('正在整理时应显示提示', () => {
            mockBoard.cards = [{ id: '1' }, { id: '2' }];
            mockBoard.isOrganizing = true;
            layoutManager.organizeCards();
            expect(mockBoard.notification.show).toHaveBeenCalledWith('⏳ 正在整理中...');
        });
    });

    describe('organizeCardsByGrid', () => {
        it('空卡片时应显示提示', () => {
            layoutManager.organizeCardsByGrid();
            expect(mockBoard.notification.show).toHaveBeenCalledWith('💡 没有卡片可整理');
        });

        it('只有一张卡片时应显示提示', () => {
            mockBoard.cards = [{ id: '1', x: 0, y: 0 }];
            layoutManager.organizeCardsByGrid();
            expect(mockBoard.notification.show).toHaveBeenCalledWith('💡 只有一张卡片，无需整理');
        });
    });
});
