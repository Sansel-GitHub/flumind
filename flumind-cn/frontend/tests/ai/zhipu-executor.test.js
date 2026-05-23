/**
 * @module zhipu-executor.test.js
 * @description ZhipuExecutor 单元测试
 * @入口 ZhipuExecutor
 * @核心能力 测试智谱 AI 执行器的验证、执行、错误处理
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ZhipuExecutor } from '../../ai/executors/zhipu-executor.js';

const createMockCardEl = () => ({
    classList: { 
        add: vi.fn(), 
        remove: vi.fn(),
        contains: vi.fn(() => false)
    },
    replaceWith: vi.fn()
});

describe('ZhipuExecutor', () => {
    let executor;
    let mockBoard;
    let mockApiManager;

    beforeEach(() => {
        vi.clearAllMocks();
        
        global.fetch = vi.fn();
        global.localStorage = {
            getItem: vi.fn((key) => {
                if (key === 'auth_token') return 'test-token';
                return null;
            })
        };
        
        mockApiManager = {
            currentBoardId: 'board-1',
            currentUser: { id: 'user-1', email: 'test@test.com' },
            saveCurrentBoard: vi.fn()
        };
        
        mockBoard = {
            cards: [],
            connections: [],
            cardsLayer: { querySelector: vi.fn() },
            _aiAbortControllers: new Map(),
            showToast: vi.fn(),
            notification: { show: vi.fn() },
            saveToStorage: vi.fn(),
            dataManager: { saveToStorage: vi.fn() },
            throttledUpdateNavigator: vi.fn(),
            canvasNavigator: { throttledUpdateNavigator: vi.fn(), fitView: vi.fn() },
            fitView: vi.fn(),
            autoResizeTitleCard: vi.fn(),
            renderCard: vi.fn(() => createMockCardEl()),
            canvasRenderer: { renderCard: vi.fn(() => createMockCardEl()), rerenderCard: vi.fn() },
            rerenderCard: vi.fn(),
            bindCardEvents: vi.fn(),
            cardEvents: { bindCardEvents: vi.fn() },
            createCard: vi.fn((x, y, data) => ({
                id: 'result-card-' + Date.now(),
                ...data
            })),
            cardOperations: { createCard: vi.fn((x, y, data) => ({ id: 'result-card-' + Date.now(), ...data })) },
            createConnection: vi.fn(),
            connectionManager: { createConnection: vi.fn() },
            coreCards: { addCard: vi.fn() }
        };
        
        executor = new ZhipuExecutor({ 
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
                content: '测试提示词'
            };
            
            const result = await executor.validate(card);
            expect(result.valid).toBe(true);
        });

        it('缺少 aiType 应该验证失败', async () => {
            const card = {
                id: 'card-1',
                content: '测试提示词'
            };
            
            const result = await executor.validate(card);
            expect(result.valid).toBe(false);
            expect(result.error).toBe('缺少 AI 类型');
        });
    });

    describe('execute()', () => {
        it('应该成功执行文生文', async () => {
            const card = {
                id: 'card-1',
                aiType: 'ai-prompt',
                content: '写一首诗'
            };
            mockBoard.cards.push(card);
            
            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);
            
            fetch.mockResolvedValue({
                json: () => Promise.resolve({
                    success: true,
                    data: {
                        resultType: 'text',
                        result: '春风吹绿柳枝头...'
                    }
                })
            });
            
            const result = await executor.execute(card);
            
            expect(result.success).toBe(true);
            expect(card.aiStatus).toBe('completed');
            expect(card.aiResult).toBe('春风吹绿柳枝头...');
        });

        it('缺少 boardId 应该返回错误', async () => {
            executor._deps.apiManager = { currentBoardId: null };
            
            const card = {
                id: 'card-1',
                aiType: 'ai-prompt',
                content: '测试'
            };
            
            const result = await executor.execute(card);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('缺少 boardId');
        });

        it('multi-cards 结果应该创建新卡片', async () => {
            const card = {
                id: 'card-1',
                aiType: 'ai-prompt',
                content: '生成提示词',
                x: 100,
                y: 100,
                width: 280
            };
            mockBoard.cards.push(card);
            
            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);
            
            mockBoard.cardOperations.createCard = vi.fn((x, y, data) => ({
                id: 'new-card-' + Date.now(),
                ...data
            }));
            mockBoard.renderCard = vi.fn(() => createMockCardEl());
            mockBoard.connectionManager.renderConnection = vi.fn();
            mockBoard.coreCards = {
                addCard: vi.fn((card) => { mockBoard.cards.push(card); }),
                cards: mockBoard.cards,
                getCard: vi.fn()
            };
            
            fetch.mockResolvedValue({
                json: () => Promise.resolve({
                    success: true,
                    data: {
                        resultType: 'multi-cards',
                        pendingCards: [
                            { title: '提示词1', content: '内容1' },
                            { title: '提示词2', content: '内容2' }
                        ],
                        pendingConnections: []
                    }
                })
            });
            
            const result = await executor.execute(card);
            
            expect(result.success).toBe(true);
            expect(card.aiMetadata.resultType).toBe('multi-cards');
            expect(card.aiMetadata.cardsCount).toBe(2);
        });
    });

    describe('collectUpstreamText()', () => {
        it('应该收集上游文字卡片', () => {
            const card1 = { id: 'card-1', title: '标题1', content: '内容1', x: 0, y: 0 };
            const card2 = { id: 'card-2', title: '标题2', content: '内容2', x: 100, y: 0, image: 'url' };
            const targetCard = { id: 'target', aiType: 'ai-prompt' };
            
            mockBoard.cards.push(card1, card2, targetCard);
            mockBoard.connections.push(
                { from: 'card-1', to: 'target' },
                { from: 'card-2', to: 'target' }
            );
            
            const texts = executor.collectUpstreamText('target');
            
            expect(texts.length).toBe(1);
            expect(texts[0]).toContain('标题1');
        });

        it('没有上游卡片应该返回空数组', () => {
            const texts = executor.collectUpstreamText('non-existent');
            expect(texts).toEqual([]);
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
            
            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);
            
            const abortError = new Error('Aborted');
            abortError.name = 'AbortError';
            
            fetch.mockRejectedValue(abortError);
            
            const result = await executor.execute(card);
            
            expect(result.success).toBe(false);
            expect(result.aborted).toBe(true);
        });

        it('API 错误应该正确处理', async () => {
            const card = {
                id: 'card-1',
                aiType: 'ai-prompt',
                content: '测试'
            };
            mockBoard.cards.push(card);
            
            fetch.mockResolvedValue({
                json: () => Promise.resolve({
                    success: false,
                    error: { message: '执行失败' }
                })
            });
            
            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);
            
            const result = await executor.execute(card);
            
            expect(result.success).toBe(false);
            expect(mockCardEl.classList.remove).toHaveBeenCalledWith('ai-target');
        });
    });
});
