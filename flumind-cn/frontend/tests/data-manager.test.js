/**
 * @module data-manager.test.js
 * @description DataManager 单元测试
 * @入口 DataManager
 * @核心能力 测试数据存储和历史管理
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DataManager } from '../data/data-manager.js';

describe('DataManager', () => {
    let dataManager;
    let mockBoard;
    let mockCoreHistory;

    beforeEach(() => {
        mockCoreHistory = {
            save: vi.fn(),
            undo: vi.fn(() => ({ success: false, error: '无法撤销' })),
            redo: vi.fn(() => ({ success: false, error: '无法重做' })),
            canUndo: vi.fn(() => false),
            canRedo: vi.fn(() => false),
            clear: vi.fn(),
            getHistorySize: vi.fn(() => ({ undo: 0, redo: 0, total: 0 }))
        };

        mockBoard = {
            cards: [],
            connections: [],
            cardGroups: [],
            coreHistory: mockCoreHistory,
            showToast: vi.fn(),
            notification: { show: vi.fn() },
            updateAllConnections: vi.fn(),
            throttledUpdateNavigator: vi.fn(),
            fitView: vi.fn(),
            canvas: { offsetX: 0, offsetY: 0, scale: 1 },
            container: {},
            cardsLayer: {
                querySelectorAll: vi.fn(() => []),
                innerHTML: ''
            },
            connectionsLayer: {
                innerHTML: ''
            },
            groupsLayer: {
                innerHTML: ''
            }
        };
        dataManager = new DataManager(mockBoard);
    });

    describe('constructor', () => {
        it('应该正确初始化 board 引用', () => {
            expect(dataManager.board).toBe(mockBoard);
        });
    });

    describe('saveToHistory', () => {
        it('应该委托给 coreHistory.save', () => {
            mockBoard.cards = [{ id: 'card1', x: 0, y: 0 }];
            mockBoard.connections = [];

            dataManager.saveToHistory();

            expect(mockCoreHistory.save).toHaveBeenCalledWith(
                expect.objectContaining({
                    cards: expect.any(Array),
                    connections: expect.any(Array),
                    cardGroups: expect.any(Array),
                    canvas: expect.any(Object)
                }),
                { skipEvent: true }
            );
        });
    });

    describe('undo', () => {
        it('没有历史记录时应该显示提示', () => {
            dataManager.undo();
            expect(mockBoard.notification.show).toHaveBeenCalledWith('💡 已是最早状态');
        });
    });

    describe('redo', () => {
        it('没有重做记录时应该显示提示', () => {
            dataManager.redo();
            expect(mockBoard.notification.show).toHaveBeenCalledWith('💡 已是最新状态');
        });
    });
});
