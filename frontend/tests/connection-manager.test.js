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

    describe('自动连线', () => {
        const source = {x: 103, y: 65};
        const sourceSize = {offsetWidth: 236, offsetHeight: 81};
        const targetSize = {offsetWidth: 302, offsetHeight: 81};

        it.each([
            [862, 78, 'right', 'left'],
            [839, 205, 'right', 'left'],
            [-480, -45, 'left', 'right'],
            [382, 500, 'bottom', 'top'],
            [-230, -400, 'top', 'bottom'],
            [340, 145, 'right', 'left'],
            [98, 147, 'bottom', 'top'],
        ])('目标位于 (%i, %i) 时使用相向端口 %s 和 %s', (x, y, from, to) => {
            const target = {x, y};
            expect(connectionManager.calculateOptimalPosition(source, target, sourceSize, targetSize)).toBe(from);
            expect(connectionManager.calculateOptimalPosition(target, source, targetSize, sourceSize)).toBe(to);
        });

        it.each([
            ['right', 'left', 500, 140],
            ['left', 'right', -3, 65],
            ['bottom', 'top', 12, 200],
            ['top', 'bottom', -80, -2],
            ['right', 'left', 6, 0],
        ])('曲线沿 %s 到 %s 平滑进出且不越过端点', (from, to, dx, dy) => {
            const path = connectionManager.createPathData({x: 0, y: 0}, {x: dx, y: dy}, from, to);
            const points = path.match(/-?[\d.]+/g).map(Number);
            const horizontal = from === 'right' || from === 'left';
            const along = horizontal ? dx : dy;
            const across = horizontal ? dy : dx;
            const [a, b, c, d] = horizontal
                ? [points[2], points[4], points[3], points[5]]
                : [points[3], points[5], points[2], points[4]];
            expect(a / along).toBeGreaterThan(0);
            expect(a / along).toBeLessThanOrEqual(b / along);
            expect(b / along).toBeLessThan(1);
            expect([c, d]).toEqual([0, across]);
        });

        it('在同一点结束时不产生回环', () => {
            const p = {x: 5, y: 8};
            expect(connectionManager.createPathData(p, p, 'right', 'left')).toBe('M 5 8 L 5 8');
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
            expect(mockBoard.connectState.isConnecting).toBe(false);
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
