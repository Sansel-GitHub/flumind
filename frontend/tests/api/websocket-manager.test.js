/**
 * WebSocketManager 模块单元测试
 */

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { WebSocketManager } from '../../api/websocket-manager.js';

describe('WebSocketManager', () => {
    let wsManager;
    let mockGetToken;
    let mockGetBoard;
    let mockShowToast;

    beforeEach(() => {
        mockGetToken = vi.fn(() => 'test-token');
        mockGetBoard = vi.fn(() => null);
        mockShowToast = vi.fn();
        
        wsManager = new WebSocketManager({
            getToken: mockGetToken,
            getBoard: mockGetBoard,
            showToast: mockShowToast,
            maxReconnectAttempts: 3,
            reconnectDelay: 100
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        wsManager.disconnect();
    });

    describe('构造函数', () => {
        test('应该正确初始化', () => {
            expect(wsManager.isConnected).toBe(false);
            expect(wsManager.reconnectAttempts).toBe(0);
            expect(wsManager.subscribedBoards).toBeInstanceOf(Set);
            expect(wsManager.eventHandlers).toBeInstanceOf(Map);
        });

        test('应该使用自定义配置', () => {
            expect(wsManager.maxReconnectAttempts).toBe(3);
            expect(wsManager.reconnectDelay).toBe(100);
        });
    });

    describe('事件系统', () => {
        test('应该正确添加事件监听器', () => {
            const handler = vi.fn();
            wsManager.on('test', handler);
            
            expect(wsManager.eventHandlers.has('test')).toBe(true);
            expect(wsManager.eventHandlers.get('test')).toContain(handler);
        });

        test('应该正确移除事件监听器', () => {
            const handler = vi.fn();
            wsManager.on('test', handler);
            wsManager.off('test', handler);
            
            expect(wsManager.eventHandlers.get('test')).not.toContain(handler);
        });

        test('应该正确触发事件', () => {
            const handler = vi.fn();
            wsManager.on('test', handler);
            wsManager.emit('test', { data: 'test' });
            
            expect(handler).toHaveBeenCalledWith({ data: 'test' });
        });

        test('触发不存在的事件应该不报错', () => {
            expect(() => wsManager.emit('nonexistent', {})).not.toThrow();
        });

        test('事件处理器错误不应该影响其他处理器', () => {
            const errorHandler = vi.fn(() => { throw new Error('test error'); });
            const normalHandler = vi.fn();
            
            wsManager.on('test', errorHandler);
            wsManager.on('test', normalHandler);
            wsManager.emit('test', {});
            
            expect(normalHandler).toHaveBeenCalled();
        });
    });

    describe('subscribeToBoard', () => {
        test('未连接时应该添加到订阅列表', () => {
            wsManager.subscribeToBoard('board-1');
            
            expect(wsManager.subscribedBoards.has('board-1')).toBe(true);
        });

        test('重复订阅应该只保留一个', () => {
            wsManager.subscribeToBoard('board-1');
            wsManager.subscribeToBoard('board-1');
            
            expect(wsManager.subscribedBoards.size).toBe(1);
        });
    });

    describe('unsubscribeFromBoard', () => {
        test('应该从订阅列表移除', () => {
            wsManager.subscribeToBoard('board-1');
            wsManager.unsubscribeFromBoard('board-1');
            
            expect(wsManager.subscribedBoards.has('board-1')).toBe(false);
        });
    });

    describe('send', () => {
        test('未连接时不应该发送消息', () => {
            const consoleSpy = vi.spyOn(console, 'warn');
            wsManager.send({ type: 'test' });
            
            expect(consoleSpy).toHaveBeenCalled();
        });
    });

    describe('disconnect', () => {
        test('应该正确断开连接', () => {
            wsManager.isConnected = true;
            wsManager.heartbeatInterval = 123;
            wsManager.disconnect();
            
            expect(wsManager.isConnected).toBe(false);
            expect(wsManager.ws).toBeNull();
            expect(wsManager.heartbeatInterval).toBeNull();
        });
    });

    describe('_handleMessage', () => {
        test('应该处理 connection_established 消息', () => {
            expect(() => wsManager._handleMessage({
                type: 'connection_established',
                data: { clientId: 'client-123' }
            })).not.toThrow();
        });

        test('应该处理 workflow_progress 消息', () => {
            const handler = vi.fn();
            wsManager.on('workflowProgress', handler);
            
            wsManager._handleMessage({
                type: 'workflow_progress',
                data: { boardId: 'board-1', progress: { progress: 50 } }
            });
            
            expect(handler).toHaveBeenCalled();
        });

        test('应该处理 workflow_status_change 消息', () => {
            const handler = vi.fn();
            wsManager.on('workflowStatusChange', handler);
            
            wsManager._handleMessage({
                type: 'workflow_status_change',
                data: { boardId: 'board-1', status: { status: 'running' } }
            });
            
            expect(handler).toHaveBeenCalled();
        });

        test('应该处理 card_execution 消息', () => {
            const handler = vi.fn();
            wsManager.on('cardExecution', handler);
            
            wsManager._handleMessage({
                type: 'card_execution',
                data: { boardId: 'board-1', cardId: 'card-1', status: 'executing' }
            });
            
            expect(handler).toHaveBeenCalled();
        });

        test('应该处理 workflow_card_ready 消息', () => {
            const handler = vi.fn();
            wsManager.on('workflowCardReady', handler);
            
            mockGetBoard.mockReturnValue({
                cards: [],
                connections: [],
                cardsLayer: { querySelector: vi.fn() },
                renderCard: vi.fn(),
                throttledUpdateNavigator: vi.fn(),
                saveToStorage: vi.fn()
            });
            
            wsManager._handleMessage({
                type: 'workflow_card_ready',
                data: {
                    boardId: 'board-1',
                    workflowCardId: 'wf-1',
                    cards: [],
                    connections: [],
                    directionIndex: 1,
                    directionName: 'test'
                }
            });
            
            expect(handler).toHaveBeenCalled();
        });

        test('应该处理 workflow_completed 消息', () => {
            const handler = vi.fn();
            wsManager.on('workflowCompleted', handler);
            
            wsManager._handleMessage({
                type: 'workflow_completed',
                data: {
                    boardId: 'board-1',
                    workflowCardId: 'wf-1',
                    totalCards: 5
                }
            });
            
            expect(handler).toHaveBeenCalled();
            expect(mockShowToast).toHaveBeenCalled();
        });

        test('应该处理 workflow_error 消息', () => {
            const handler = vi.fn();
            wsManager.on('workflowError', handler);
            
            mockGetBoard.mockReturnValue({
                cards: [{ id: 'wf-1', aiStatus: 'running' }],
                rerenderCard: vi.fn()
            });
            
            wsManager._handleMessage({
                type: 'workflow_error',
                data: {
                    boardId: 'board-1',
                    workflowCardId: 'wf-1',
                    error: 'Test error'
                }
            });
            
            expect(handler).toHaveBeenCalled();
            expect(mockShowToast).toHaveBeenCalled();
        });

        test('应该处理 ai_debug_log 消息', () => {
            const handler = vi.fn();
            wsManager.on('ai_debug_log', handler);
            
            wsManager._handleMessage({
                type: 'ai_debug_log',
                data: { log: 'test' }
            });
            
            expect(handler).toHaveBeenCalled();
        });

        test('应该处理未知消息类型', () => {
            const consoleSpy = vi.spyOn(console, 'warn');
            wsManager._handleMessage({
                type: 'unknown_type',
                data: {}
            });
            
            expect(consoleSpy).toHaveBeenCalled();
        });
    });

    describe('cancelWorkflow', () => {
        test('应该正确调用', () => {
            wsManager.send = vi.fn();
            wsManager.cancelWorkflow('board-1');
            
            expect(wsManager.send).toHaveBeenCalledWith({
                type: 'workflow_control',
                data: { boardId: 'board-1', action: 'cancel' }
            });
        });
    });

    describe('getWorkflowStatus', () => {
        test('应该正确调用', () => {
            wsManager.send = vi.fn();
            wsManager.getWorkflowStatus('board-1');
            
            expect(wsManager.send).toHaveBeenCalledWith({
                type: 'workflow_control',
                data: { boardId: 'board-1', action: 'get_status' }
            });
        });
    });
});
