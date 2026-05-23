/**
 * @module siliconflow-executor.test.js
 * @description SiliconFlowExecutor 单元测试
 * @入口 SiliconFlowExecutor
 * @核心能力 测试硅基流动 AI 执行器的验证、执行、错误处理
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SiliconFlowExecutor } from '../../ai/executors/siliconflow-executor.js';

const createMockCardEl = () => ({
    classList: { 
        add: vi.fn(), 
        remove: vi.fn(),
        contains: vi.fn(() => false)
    },
    replaceWith: vi.fn()
});

describe('SiliconFlowExecutor', () => {
    let executor;
    let mockBoard;
    let mockApiManager;

    beforeEach(() => {
        mockBoard = {
            cards: [
                { id: 'card-1', content: '分析这张图片', aiType: 'ai-prompt' },
                { id: 'card-2', image: 'https://example.com/image.jpg' }
            ],
            connections: [
                { id: 'conn-1', from: 'card-2', to: 'card-1' }
            ],
            _aiAbortControllers: new Map(),
            showToast: vi.fn(),
            notification: { show: vi.fn() },
            rerenderCard: vi.fn(),
            canvasRenderer: { renderCard: vi.fn(() => createMockCardEl()), rerenderCard: vi.fn() },
            renderCard: vi.fn(() => createMockCardEl()),
            bindCardEvents: vi.fn(),
            cardEvents: { bindCardEvents: vi.fn() },
            saveToStorage: vi.fn(),
            dataManager: { saveToStorage: vi.fn() },
            throttledUpdateNavigator: vi.fn(),
            canvasNavigator: { throttledUpdateNavigator: vi.fn(), fitView: vi.fn() },
            fitView: vi.fn(),
            createCard: vi.fn((x, y, data) => ({
                id: 'result-card-' + Date.now(),
                ...data
            })),
            cardOperations: { createCard: vi.fn((x, y, data) => ({ id: 'result-card-' + Date.now(), ...data })) },
            createConnection: vi.fn(),
            connectionManager: { createConnection: vi.fn() },
            coreCards: { addCard: vi.fn() }
        };

        mockApiManager = {
            currentBoardId: 'board-1',
            currentUser: { id: 'user-1' },
            saveCurrentBoard: vi.fn().mockResolvedValue(undefined)
        };

        executor = new SiliconFlowExecutor({
            board: mockBoard,
            apiManager: mockApiManager
        });

        global.localStorage = {
            getItem: vi.fn().mockReturnValue('test-token')
        };
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('validate', () => {
        it('应该验证有效的卡片', async () => {
            const card = { id: 'card-1', aiType: 'ai-prompt' };
            const result = await executor.validate(card);

            expect(result.valid).toBe(true);
        });

        it('应该拒绝无效的卡片', async () => {
            const result = await executor.validate(null);

            expect(result.valid).toBe(false);
            expect(result.error).toBe('卡片不存在');
        });

        it('应该拒绝没有 AI 类型的卡片', async () => {
            const card = { id: 'card-1' };
            const result = await executor.validate(card);

            expect(result.valid).toBe(false);
            expect(result.error).toBe('缺少 AI 类型');
        });

        it('应该拒绝没有上游图片的卡片', async () => {
            mockBoard.connections = [];
            const card = { id: 'card-1', aiType: 'ai-prompt' };
            const result = await executor.validate(card);

            expect(result.valid).toBe(false);
            expect(result.error).toBe('图像识别需要上游图片卡片');
        });
    });

    describe('collectUpstreamImages', () => {
        it('应该收集上游图片', () => {
            const images = executor.collectUpstreamImages('card-1');

            expect(images).toHaveLength(1);
            expect(images[0].url).toBe('https://example.com/image.jpg');
            expect(images[0].cardId).toBe('card-2');
        });
    });

    describe('execute', () => {
        it('应该拒绝没有 boardId 的情况', async () => {
            mockApiManager.currentBoardId = null;
            const card = { id: 'card-1', aiType: 'ai-prompt' };

            const result = await executor.execute(card);

            expect(result.success).toBe(false);
            expect(result.error).toBe('缺少 boardId');
        });

        it('应该正确处理成功响应', async () => {
            global.fetch = vi.fn().mockResolvedValue({
                json: () => Promise.resolve({
                    success: true,
                    data: {
                        resultType: 'text',
                        result: '这是一张图片的描述'
                    }
                })
            });

            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);

            const card = mockBoard.cards[0];
            const result = await executor.execute(card);

            expect(result.success).toBe(true);
            expect(card.aiStatus).toBe('completed');
        });

        it('应该正确处理错误响应', async () => {
            global.fetch = vi.fn().mockResolvedValue({
                json: () => Promise.resolve({
                    success: false,
                    error: { message: 'API 错误' }
                })
            });

            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);

            const card = mockBoard.cards[0];
            const result = await executor.execute(card);

            expect(result.success).toBe(false);
            expect(card.aiStatus).toBe('error');
        });
    });
});
