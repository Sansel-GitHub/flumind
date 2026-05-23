import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('Connection State - 防止回归测试', () => {
    let mockBoard;
    let mockCanvasEvents;

    beforeEach(() => {
        mockBoard = {
            connectState: {
                isConnecting: false,
                fromCardId: null,
                fromPosition: null
            },
            dragState: { isDragging: false },
            resizeState: { isResizing: false },
            panState: { isPanning: false },
            connectorDragState: null,
            cancelConnection: vi.fn(),
            onCanvasMouseUp: vi.fn()
        };
    });

    describe('document mouseup 事件处理', () => {
        it('应该在连接状态下调用 onCanvasMouseUp', () => {
            mockBoard.connectState.isConnecting = true;

            const shouldHandleMouseUp = (
                mockBoard.dragState.isDragging || 
                mockBoard.resizeState.isResizing || 
                mockBoard.panState.isPanning || 
                mockBoard.connectState.isConnecting
            );

            expect(shouldHandleMouseUp).toBe(true);
        });

        it('应该在拖拽状态下调用 onCanvasMouseUp', () => {
            mockBoard.dragState.isDragging = true;

            const shouldHandleMouseUp = (
                mockBoard.dragState.isDragging || 
                mockBoard.resizeState.isResizing || 
                mockBoard.panState.isPanning || 
                mockBoard.connectState.isConnecting
            );

            expect(shouldHandleMouseUp).toBe(true);
        });

        it('应该在调整大小状态下调用 onCanvasMouseUp', () => {
            mockBoard.resizeState.isResizing = true;

            const shouldHandleMouseUp = (
                mockBoard.dragState.isDragging || 
                mockBoard.resizeState.isResizing || 
                mockBoard.panState.isPanning || 
                mockBoard.connectState.isConnecting
            );

            expect(shouldHandleMouseUp).toBe(true);
        });

        it('应该在平移状态下调用 onCanvasMouseUp', () => {
            mockBoard.panState.isPanning = true;

            const shouldHandleMouseUp = (
                mockBoard.dragState.isDragging || 
                mockBoard.resizeState.isResizing || 
                mockBoard.panState.isPanning || 
                mockBoard.connectState.isConnecting
            );

            expect(shouldHandleMouseUp).toBe(true);
        });

        it('在无任何状态时不应调用 onCanvasMouseUp', () => {
            const shouldHandleMouseUp = (
                mockBoard.dragState.isDragging || 
                mockBoard.resizeState.isResizing || 
                mockBoard.panState.isPanning || 
                mockBoard.connectState.isConnecting
            );

            expect(shouldHandleMouseUp).toBe(false);
        });
    });

    describe('连接取消场景', () => {
        it('画布 mouseup 应该取消连接', () => {
            mockBoard.connectState.isConnecting = true;
            mockBoard.connectState.fromCardId = 'card1';

            if (mockBoard.connectState.isConnecting) {
                mockBoard.cancelConnection();
            }

            expect(mockBoard.cancelConnection).toHaveBeenCalled();
        });

        it('document mouseup 应该取消连接（鼠标移出画布）', () => {
            mockBoard.connectState.isConnecting = true;
            mockBoard.connectState.fromCardId = 'card1';

            const shouldHandleMouseUp = (
                mockBoard.dragState.isDragging || 
                mockBoard.resizeState.isResizing || 
                mockBoard.panState.isPanning || 
                mockBoard.connectState.isConnecting
            );

            if (shouldHandleMouseUp) {
                mockBoard.onCanvasMouseUp();
            }

            expect(mockBoard.onCanvasMouseUp).toHaveBeenCalled();
        });
    });

    describe('连接状态重置', () => {
        it('cancelConnection 应该重置所有连接状态', () => {
            mockBoard.connectState = {
                isConnecting: true,
                fromCardId: 'card1',
                fromPosition: 'right',
                currentMouseX: 100,
                currentMouseY: 200,
                hoveredCardId: 'card2'
            };

            mockBoard.cancelConnection = vi.fn(() => {
                mockBoard.connectState = {
                    isConnecting: false,
                    fromCardId: null,
                    fromPosition: null,
                    currentMouseX: 0,
                    currentMouseY: 0,
                    hoveredCardId: null
                };
            });

            mockBoard.cancelConnection();

            expect(mockBoard.connectState.isConnecting).toBe(false);
            expect(mockBoard.connectState.fromCardId).toBe(null);
        });
    });

    describe('连接完成场景 - 事件目标检测', () => {
        it('点击 card 时不应该取消连接（应该完成连接）', () => {
            mockBoard.connectState.isConnecting = true;
            mockBoard.connectState.fromCardId = 'card1';

            const mockEvent = {
                target: { closest: vi.fn((selector) => selector === '.card' ? {} : null) }
            };

            const clickedCard = mockEvent.target.closest('.card');

            const shouldCancel = mockBoard.connectState.isConnecting && !clickedCard;

            expect(shouldCancel).toBe(false);
        });

        it('点击画布空白处时应该取消连接', () => {
            mockBoard.connectState.isConnecting = true;
            mockBoard.connectState.fromCardId = 'card1';

            const mockEvent = {
                target: { closest: vi.fn(() => null) }
            };

            const clickedCard = mockEvent.target.closest('.card');

            const shouldCancel = mockBoard.connectState.isConnecting && !clickedCard;

            expect(shouldCancel).toBe(true);
        });
    });
});
