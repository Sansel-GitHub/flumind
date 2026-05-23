/**
 * @module jimeng-executor.test.js
 * @description JimengExecutor 单元测试
 * @入口 JimengExecutor
 * @核心能力 测试火山引擎即梦 AI 执行器的验证、执行、图片生成
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JimengExecutor } from '../../ai/executors/jimeng-executor.js';

global.fetch = vi.fn();
global.localStorage = {
    getItem: vi.fn(() => 'test-token')
};

const createMockCardEl = () => ({
    classList: { 
        add: vi.fn(), 
        remove: vi.fn(),
        contains: vi.fn(() => false)
    },
    replaceWith: vi.fn()
});

describe('JimengExecutor', () => {
    let executor;
    let mockBoard;
    let mockApiManager;

    beforeEach(() => {
        vi.clearAllMocks();
        
        mockApiManager = {
            currentBoardId: 'board-1',
            currentUser: { id: 'user-1', email: 'test@test.com' },
            saveCurrentBoard: vi.fn()
        };
        
        mockBoard = {
            cards: [],
            connections: [],
            _aiAbortControllers: new Map(),
            showToast: vi.fn(),
            notification: { show: vi.fn() },
            saveToStorage: vi.fn(),
            createCard: vi.fn((x, y, data) => ({
                id: 'new-card-' + Date.now(),
                ...data
            })),
            createConnection: vi.fn(),
            renderCard: vi.fn(() => createMockCardEl()),
            renderConnection: vi.fn(),
            bindCardEvents: vi.fn(),
            cardOperations: { createCard: vi.fn((x, y, data) => ({ id: 'new-card-' + Date.now(), ...data })) },
            connectionManager: { createConnection: vi.fn() },
            canvasRenderer: { renderCard: vi.fn(() => createMockCardEl()), rerenderCard: vi.fn() },
            cardEvents: { bindCardEvents: vi.fn() },
            canvasNavigator: { throttledUpdateNavigator: vi.fn(), fitView: vi.fn() },
            dataManager: { saveToStorage: vi.fn() },
            imageUrlToJpegBase64: vi.fn(() => Promise.resolve({
                base64: 'data:image/jpeg;base64,test',
                mimeType: 'image/jpeg'
            }))
        };
        
        executor = new JimengExecutor({ 
            board: mockBoard,
            apiManager: mockApiManager
        });
        
        fetch.mockReset();
    });

    describe('validate()', () => {
        it('AI 卡片应该验证通过', async () => {
            const card = {
                id: 'card-1',
                aiType: 'ai-prompt',
                content: '生成一张图片'
            };
            
            const result = await executor.validate(card);
            expect(result.valid).toBe(true);
        });

        it('缺少 aiType 应该验证失败', async () => {
            const card = { id: 'card-1', content: '测试' };
            
            const result = await executor.validate(card);
            expect(result.valid).toBe(false);
            expect(result.error).toBe('缺少 AI 类型');
        });
    });

    describe('execute()', () => {
        it('应该成功执行文生图', async () => {
            const card = {
                id: 'card-1',
                aiType: 'ai-prompt',
                content: '生成一张风景图'
            };
            mockBoard.cards.push(card);
            
            fetch.mockResolvedValue({
                json: () => Promise.resolve({
                    success: true,
                    data: {
                        resultType: 'image',
                        result: 'https://example.com/image.jpg'
                    }
                })
            });
            
            const result = await executor.execute(card);
            
            expect(result.success).toBe(true);
            expect(mockBoard.notification.show).toHaveBeenCalledWith('🖼️ AI 图片生成成功');
        });

        it('多图结果应该显示选择面板', async () => {
            const card = {
                id: 'card-1',
                aiType: 'ai-prompt',
                content: '生成多张图片'
            };
            mockBoard.cards.push(card);
            
            fetch.mockResolvedValue({
                json: () => Promise.resolve({
                    success: true,
                    data: {
                        resultType: 'images',
                        result: [
                            'https://example.com/image1.jpg',
                            'https://example.com/image2.jpg'
                        ]
                    }
                })
            });
            
            const result = await executor.execute(card);
            
            expect(result.success).toBe(true);
            expect(mockBoard.notification.show).toHaveBeenCalledWith('🖼️ AI 生成了 2 张图片，请选择');
        });
    });

    describe('collectUpstreamImages()', () => {
        it('应该收集上游图片卡片', async () => {
            const imageCard = {
                id: 'card-1',
                image: 'https://example.com/upstream.jpg',
                x: 0, y: 0
            };
            const targetCard = { id: 'target', aiType: 'ai-prompt' };
            
            mockBoard.cards.push(imageCard, targetCard);
            mockBoard.connections.push({ from: 'card-1', to: 'target' });
            
            const images = await executor.collectUpstreamImages('target');
            
            expect(images.length).toBe(1);
            expect(images[0].url).toBe('https://example.com/upstream.jpg');
        });

        it('没有上游图片应该返回空数组', async () => {
            const images = await executor.collectUpstreamImages('non-existent');
            expect(images).toEqual([]);
        });
    });

    describe('createImageResultCard()', () => {
        it('应该创建图片卡片并连接', () => {
            const sourceCard = {
                id: 'card-1',
                x: 100,
                y: 100,
                width: 280
            };
            mockBoard.cards.push(sourceCard);
            
            const imageCard = executor.createImageResultCard('card-1', 'https://example.com/result.jpg');
            
            expect(imageCard).toBeDefined();
            expect(mockBoard.cardOperations.createCard).toHaveBeenCalled();
            expect(mockBoard.connectionManager.createConnection).toHaveBeenCalled();
        });
    });

    describe('错误处理', () => {
        it('中止执行应该返回 aborted: true', async () => {
            const card = {
                id: 'card-1',
                aiType: 'ai-prompt',
                content: '测试'
            };
            mockBoard.cards.push(card);
            
            const abortError = new Error('Aborted');
            abortError.name = 'AbortError';
            
            fetch.mockRejectedValue(abortError);
            
            const result = await executor.execute(card);
            
            expect(result.success).toBe(false);
            expect(result.aborted).toBe(true);
        });
    });
});
