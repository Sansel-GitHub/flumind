import { describe, it, expect, vi, beforeEach } from 'vitest';
import { KeyboardManager } from '../interaction/keyboard-manager.js';

describe('KeyboardManager', () => {
    let keyboardManager;
    let mockBoard;

    beforeEach(() => {
        mockBoard = {
            selectedCards: new Set(),
            cards: [],
            connections: [],
            isSpacePressed: false,
            presentationMode: null,
            showToast: vi.fn(),
            saveToStorage: vi.fn(),
            saveToHistory: vi.fn(),
            undo: vi.fn(),
            redo: vi.fn(),
            deleteSelectedCards: vi.fn(),
            copySelectedCards: vi.fn(),
            pasteCards: vi.fn(),
            selectCard: vi.fn(),
            clearSelection: vi.fn(),
            createCard: vi.fn(),
            closeEditModal: vi.fn(),
            closeImportMindmapModal: vi.fn(),
            container: {
                focus: vi.fn(),
                classList: {
                    add: vi.fn(),
                    remove: vi.fn(),
                    toggle: vi.fn(),
                    contains: vi.fn(() => false)
                }
            }
        };
        keyboardManager = new KeyboardManager(mockBoard);
    });

    describe('constructor', () => {
        it('应该正确初始化 board 引用', () => {
            expect(keyboardManager.board).toBe(mockBoard);
        });
    });

    describe('onKeyDown', () => {
        it('空格键应设置 isSpacePressed 为 true', () => {
            const event = {
                key: ' ',
                code: 'Space',
                preventDefault: vi.fn(),
                target: { tagName: 'DIV' }
            };
            keyboardManager.onKeyDown(event);
            expect(mockBoard.isSpacePressed).toBe(true);
        });

        it('Escape 键应清除选择', () => {
            mockBoard.selectedCards.add('card1');
            const event = {
                key: 'Escape',
                preventDefault: vi.fn(),
                target: { tagName: 'DIV' }
            };
            keyboardManager.onKeyDown(event);
            expect(mockBoard.clearSelection).toHaveBeenCalled();
        });
    });
});
