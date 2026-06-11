import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConnectionManager } from '../connections/connection-manager.js';

describe('ConnectionManager', () => {
    let connectionManager;
    let mockBoard;

    beforeEach(() => {
        mockBoard = {
            connections: [],
            cards: [],
            connectState: {
                isConnecting: false,
                fromCardId: null,
                fromPosition: null
            },
            connectorDragState: null,
            cardsLayer: {
                querySelector: vi.fn(() => ({
                    classList: { add: vi.fn(), remove: vi.fn() }
                }))
            },
            connectionsLayer: {
                querySelectorAll: vi.fn(() => []),
                querySelector: vi.fn(() => null),
                appendChild: vi.fn()
            },
            saveToStorage: vi.fn(),
            showToast: vi.fn(),
            clearSelection: vi.fn(),
            updateConnectionSelection: vi.fn(),
            dataManager: { saveToStorage: vi.fn() },
            canvasNavigator: { throttledUpdateNavigator: vi.fn() },
            notification: { show: vi.fn() },
            connIdCounter: 0,
            lineStyle: 'bezier'
        };
        connectionManager = new ConnectionManager(mockBoard);
    });

    describe('constructor', () => {
        it('应该正确初始化 board 引用', () => {
            expect(connectionManager.board).toBe(mockBoard);
        });
    });

    describe('startConnection', () => {
        it('应该设置连接状态', () => {
            connectionManager.startConnection('card1', 'right');
            expect(mockBoard.connectState.isConnecting).toBe(true);
            expect(mockBoard.connectState.fromCardId).toBe('card1');
            expect(mockBoard.connectState.fromPosition).toBe('right');
        });
    });

    describe('cancelConnection', () => {
        it('应该重置连接状态', () => {
            mockBoard.connectState = {
                isConnecting: true,
                fromCardId: 'card1',
                fromPosition: 'right',
                currentMouseX: 100,
                currentMouseY: 100,
                hoveredCardId: 'card2'
            };

            connectionManager.cancelConnection();

            expect(mockBoard.connectState.isConnecting).toBe(false);
            expect(mockBoard.connectState.fromCardId).toBe(null);
            expect(mockBoard.connectState.fromPosition).toBe(null);
        });

        it('应该清除 connectorDragState', () => {
            mockBoard.connectorDragState = {
                isDragging: true,
                cardId: 'card1'
            };

            connectionManager.cancelConnection();

            expect(mockBoard.connectorDragState).toBe(null);
        });

        it('应该移除临时连接线', () => {
            const mockTempLine = { remove: vi.fn() };
            mockBoard.connectionsLayer.querySelector = vi.fn(() => mockTempLine);

            connectionManager.cancelConnection();

            expect(mockTempLine.remove).toHaveBeenCalled();
        });
    });

    describe('completeConnection', () => {
        beforeEach(() => {
            mockBoard.cards = [
                { id: 'card1', x: 0, y: 0 },
                { id: 'card2', x: 200, y: 0 }
            ];
            mockBoard.throttledUpdateNavigator = vi.fn();
        });

        it('应该创建新连接', () => {
            mockBoard.connectState = {
                isConnecting: true,
                fromCardId: 'card1',
                fromPosition: 'right'
            };

            const createConnectionSpy = vi.spyOn(connectionManager, 'createConnection');
            
            connectionManager.completeConnection('card2', 'left');

            expect(createConnectionSpy).toHaveBeenCalled();
        });

        it('不应该创建自连接', () => {
            mockBoard.connectState = {
                isConnecting: true,
                fromCardId: 'card1',
                fromPosition: 'right'
            };

            const createConnectionSpy = vi.spyOn(connectionManager, 'createConnection');
            
            connectionManager.completeConnection('card1', 'left');

            expect(createConnectionSpy).not.toHaveBeenCalled();
        });

        it('不应该创建重复连接', () => {
            mockBoard.connections = [{ from: 'card1', to: 'card2' }];
            mockBoard.connectState = {
                isConnecting: true,
                fromCardId: 'card1',
                fromPosition: 'right'
            };

            const createConnectionSpy = vi.spyOn(connectionManager, 'createConnection');
            
            connectionManager.completeConnection('card2', 'left');

            expect(createConnectionSpy).not.toHaveBeenCalled();
        });

        it('完成后应该调用 cancelConnection 重置状态', () => {
            mockBoard.connectState = {
                isConnecting: true,
                fromCardId: 'card1',
                fromPosition: 'right'
            };

            connectionManager.completeConnection('card2', 'left');

            expect(mockBoard.connectState.isConnecting).toBe(false);
        });
    });
});
