/**
 * AIService 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
// Community distributions omit this optional module. Run the original suite when it is present.
const modules = import.meta.glob('../../services/ai.service.js', { eager: true });
const aiModule = modules['../../services/ai.service.js'];
const AIService = aiModule?.AIService;
import { Events } from '../../core/event-bus.js';
import { EventBus } from '../../core/event-bus.js';

global.fetch = vi.fn();

describe.skipIf(!aiModule)('AIService', () => {
    let aiService;
    let mockAuthService;
    let mockBoardService;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        
        mockAuthService = {
            getCurrentUser: vi.fn(() => ({ id: 'user-1', email: 'test@test.com' })),
            getToken: vi.fn(() => 'test-token')
        };
        
        mockBoardService = {
            getCurrentBoardId: vi.fn(() => 'board-1')
        };
        
        aiService = new AIService({
            authService: mockAuthService,
            boardService: mockBoardService,
            eventBus,
            apiBaseUrl: '/api'
        });
        
        fetch.mockReset();
    });

    afterEach(async () => {
        await aiService.destroy();
    });

    describe('基本功能', () => {
        it('应该正确创建实例', () => {
            expect(aiService).toBeInstanceOf(AIService);
            expect(aiService.abortControllers.size).toBe(0);
        });

        it('isExecuting 应该返回正确状态', () => {
            expect(aiService.isExecuting('card-1')).toBe(false);
            
            aiService.abortControllers.set('card-1', new AbortController());
            expect(aiService.isExecuting('card-1')).toBe(true);
        });

        it('getExecutingCards 应该返回正在执行的卡片', () => {
            expect(aiService.getExecutingCards()).toEqual([]);
            
            aiService.abortControllers.set('card-1', new AbortController());
            aiService.abortControllers.set('card-2', new AbortController());
            
            expect(aiService.getExecutingCards()).toContain('card-1');
            expect(aiService.getExecutingCards()).toContain('card-2');
        });
    });

    describe('执行卡片', () => {
        it('executeCard 应该成功执行', async () => {
            fetch.mockResolvedValue({
                json: () => Promise.resolve({
                    success: true,
                    data: { resultType: 'text', result: 'AI 响应' }
                })
            });
            
            const boardData = {
                cards: [{ id: 'card-1', content: '测试提示词', aiType: 'ai-prompt' }],
                connections: []
            };
            
            const result = await aiService.executeCard('card-1', boardData);
            
            expect(result.success).toBe(true);
            expect(result.data.resultType).toBe('text');
        });

        it('executeCard 应该发布 AI_EXECUTION_STARTED 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.AI_EXECUTION_STARTED, callback);
            
            fetch.mockResolvedValue({
                json: () => Promise.resolve({ success: true, data: {} })
            });
            
            const boardData = {
                cards: [{ id: 'card-1', content: '测试', aiType: 'ai-prompt' }],
                connections: []
            };
            
            await aiService.executeCard('card-1', boardData);
            
            expect(callback).toHaveBeenCalledWith(
                expect.objectContaining({ cardId: 'card-1' })
            );
        });

        it('executeCard 应该发布 AI_EXECUTION_COMPLETED 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.AI_EXECUTION_COMPLETED, callback);
            
            fetch.mockResolvedValue({
                json: () => Promise.resolve({
                    success: true,
                    data: { resultType: 'text', result: '响应' }
                })
            });
            
            const boardData = {
                cards: [{ id: 'card-1', content: '测试', aiType: 'ai-prompt' }],
                connections: []
            };
            
            await aiService.executeCard('card-1', boardData);
            
            expect(callback).toHaveBeenCalled();
        });

        it('executeCard 应该处理找不到卡片', async () => {
            const result = await aiService.executeCard('not-exist', { cards: [] });
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('找不到卡片');
        });

        it('executeCard 应该处理无白板 ID', async () => {
            mockBoardService.getCurrentBoardId.mockReturnValue(null);
            
            const boardData = {
                cards: [{ id: 'card-1', content: '测试', aiType: 'ai-prompt' }],
                connections: []
            };
            
            const result = await aiService.executeCard('card-1', boardData);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('请先创建或加载一个白板');
        });

        it('executeCard 应该处理未登录', async () => {
            mockAuthService.getCurrentUser.mockReturnValue(null);
            
            const boardData = {
                cards: [{ id: 'card-1', content: '测试', aiType: 'ai-prompt' }],
                connections: []
            };
            
            const result = await aiService.executeCard('card-1', boardData);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('请先登录');
        });

        it('executeCard 应该发布 AI_EXECUTION_FAILED 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.AI_EXECUTION_FAILED, callback);
            
            fetch.mockResolvedValue({
                json: () => Promise.resolve({
                    success: false,
                    error: { message: 'AI 错误' }
                })
            });
            
            const boardData = {
                cards: [{ id: 'card-1', content: '测试', aiType: 'ai-prompt' }],
                connections: []
            };
            
            await aiService.executeCard('card-1', boardData);
            
            expect(callback).toHaveBeenCalledWith(
                expect.objectContaining({ error: 'AI 错误' })
            );
        });
    });

    describe('中止执行', () => {
        it('abortExecution 应该返回 true 如果有执行中的卡片', () => {
            aiService.abortControllers.set('card-1', new AbortController());
            
            const result = aiService.abortExecution('card-1');
            
            expect(result).toBe(true);
            expect(aiService.abortControllers.has('card-1')).toBe(false);
        });

        it('abortExecution 无执行中的卡片应该返回 false', () => {
            const result = aiService.abortExecution('not-exist');
            
            expect(result).toBe(false);
        });
    });

    describe('执行工作流', () => {
        it('executeWorkflow 应该成功执行', async () => {
            fetch.mockResolvedValue({
                json: () => Promise.resolve({
                    success: true,
                    data: { result: '工作流结果' }
                })
            });
            
            const result = await aiService.executeWorkflow('test-workflow', { input: 'test' });
            
            expect(result.success).toBe(true);
        });

        it('executeWorkflow 应该处理无白板 ID', async () => {
            mockBoardService.getCurrentBoardId.mockReturnValue(null);
            
            const result = await aiService.executeWorkflow('test-workflow', {});
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('请先创建或加载一个白板');
        });
    });

    describe('销毁', () => {
        it('destroy 应该中止所有执行', async () => {
            aiService.abortControllers.set('card-1', new AbortController());
            aiService.abortControllers.set('card-2', new AbortController());
            
            await aiService.destroy();
            
            expect(aiService.abortControllers.size).toBe(0);
        });
    });
});
