/**
 * @module base-executor.test.js
 * @description BaseExecutor 单元测试
 * @入口 BaseExecutor
 * @核心能力 测试 AI 执行器基类的核心功能
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BaseExecutor } from '../../ai/executors/base-executor.js';

const createMockCardEl = () => ({
    classList: { 
        add: vi.fn(), 
        remove: vi.fn(),
        contains: vi.fn(() => false)
    },
    replaceWith: vi.fn()
});

describe('BaseExecutor', () => {
    let executor;
    let mockBoard;

    beforeEach(() => {
        mockBoard = {
            cards: [],
            connections: [],
            _aiAbortControllers: new Map(),
            showToast: vi.fn(),
            saveToStorage: vi.fn(),
            renderCard: vi.fn(() => createMockCardEl()),
            bindCardEvents: vi.fn()
        };
        
        executor = new BaseExecutor({ board: mockBoard });
    });

    describe('构造函数', () => {
        it('应该正确初始化', () => {
            expect(executor.board).toBe(mockBoard);
            expect(executor.eventBus).toBeUndefined();
        });

        it('应该接受依赖注入', () => {
            const eventBus = { emit: vi.fn() };
            const executorWithDeps = new BaseExecutor({ 
                board: mockBoard, 
                eventBus 
            });
            
            expect(executorWithDeps.eventBus).toBe(eventBus);
        });
    });

    describe('execute()', () => {
        it('应该抛出错误（子类必须实现）', async () => {
            await expect(executor.execute({ id: 'card-1' }))
                .rejects.toThrow('execute() must be implemented by subclass');
        });
    });

    describe('validate()', () => {
        it('卡片存在时应该返回 valid: true', async () => {
            const result = await executor.validate({ id: 'card-1' });
            expect(result).toEqual({ valid: true });
        });

        it('卡片不存在时应该返回 valid: false', async () => {
            const result = await executor.validate(null);
            expect(result.valid).toBe(false);
            expect(result.error).toBe('卡片不存在');
        });
    });

    describe('abort()', () => {
        it('应该中止指定卡片的执行', async () => {
            const controller = new AbortController();
            mockBoard._aiAbortControllers.set('card-1', controller);
            
            const result = await executor.abort('card-1');
            
            expect(result).toBe(true);
            expect(controller.signal.aborted).toBe(true);
            expect(mockBoard._aiAbortControllers.has('card-1')).toBe(false);
        });

        it('卡片没有执行时应该返回 false', async () => {
            const result = await executor.abort('non-existent');
            expect(result).toBe(false);
        });
    });

    describe('updateCardStatus()', () => {
        it('应该更新卡片状态', () => {
            const card = { id: 'card-1', aiStatus: 'draft' };
            mockBoard.cards.push(card);
            
            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);
            
            executor.updateCardStatus('card-1', 'executing');
            
            expect(card.aiStatus).toBe('executing');
            expect(mockBoard.renderCard).toHaveBeenCalledWith(card);
        });

        it('应该设置错误信息', () => {
            const card = { id: 'card-1', aiStatus: 'draft' };
            mockBoard.cards.push(card);
            
            executor.updateCardStatus('card-1', 'error', '执行失败');
            
            expect(card.aiStatus).toBe('error');
            expect(card.aiMetadata.error).toBe('执行失败');
        });
    });

    describe('动画控制', () => {
        it('startAnimation 应该添加 CSS 类到卡片元素', () => {
            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);
            
            executor.startAnimation('card-1');
            expect(mockCardEl.classList.add).toHaveBeenCalledWith('ai-target');
        });

        it('stopAnimation 应该移除卡片元素的 CSS 类', () => {
            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);
            
            executor.stopAnimation('card-1');
            expect(mockCardEl.classList.remove).toHaveBeenCalledWith('ai-target');
        });
    });

    describe('showToast()', () => {
        it('应该调用 board.showToast', () => {
            executor.showToast('测试消息');
            expect(mockBoard.showToast).toHaveBeenCalledWith('测试消息');
        });
    });

    describe('createAbortController()', () => {
        it('应该创建并存储 AbortController', () => {
            const controller = executor.createAbortController('card-1');
            
            expect(controller).toBeInstanceOf(AbortController);
            expect(mockBoard._aiAbortControllers.get('card-1')).toBe(controller);
        });
    });

    describe('buildMetadata()', () => {
        it('应该构建元数据对象', () => {
            const result = {
                data: {
                    resultType: 'text',
                    metadata: {
                        usage: { total_tokens: 100 },
                        executionTime: 500
                    }
                }
            };
            
            const metadata = executor.buildMetadata(result, 500);
            
            expect(metadata.tokensUsed).toBe(100);
            expect(metadata.executionTime).toBe(500);
            expect(metadata.resultType).toBe('text');
            expect(metadata.error).toBeNull();
        });
    });

    describe('handleError()', () => {
        it('应该处理错误并更新状态', () => {
            const card = { id: 'card-1', aiStatus: 'executing' };
            mockBoard.cards.push(card);
            
            const mockCardEl = createMockCardEl();
            vi.spyOn(document, 'querySelector').mockReturnValue(mockCardEl);
            
            const error = new Error('测试错误');
            executor.handleError('card-1', error, '默认错误');
            
            expect(mockCardEl.classList.remove).toHaveBeenCalledWith('ai-target');
            expect(card.aiStatus).toBe('error');
            expect(card.aiMetadata.error).toBe('测试错误');
            expect(mockBoard.showToast).toHaveBeenCalledWith('❌ 测试错误');
        });
    });
});
