import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CardEvents } from '../cards/card-events.js';

describe('CardEvents', () => {
    let cardEvents;
    let mockBoard;

    beforeEach(() => {
        mockBoard = {
            cards: [],
            selectedCards: new Set(),
            connections: [],
            cardGroups: [],
            showToast: vi.fn(),
            selectCard: vi.fn(),
            updateCardSelection: vi.fn(),
            saveToHistory: vi.fn(),
            saveToStorage: vi.fn(),
            updateAllConnections: vi.fn(),
            deleteCard: vi.fn(),
            cardsLayer: {
                querySelector: vi.fn(() => null),
                querySelectorAll: vi.fn(() => [])
            },
            container: {
                classList: { add: vi.fn(), remove: vi.fn() }
            },
            isSpacePressed: false,
            dragState: null,
            resizeState: null
        };
        cardEvents = new CardEvents(mockBoard);
    });

    describe('constructor', () => {
        it('应该正确初始化 board 引用', () => {
            expect(cardEvents.board).toBe(mockBoard);
        });
    });
});
