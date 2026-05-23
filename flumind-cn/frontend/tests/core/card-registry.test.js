/**
 * CardRegistry 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CardRegistry } from '../../core/card-registry.js';
import { Events } from '../../core/event-bus.js';
import { EventBus } from '../../core/event-bus.js';

describe('CardRegistry', () => {
    let registry;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        registry = new CardRegistry({ eventBus });
    });

    afterEach(() => {
        registry.destroy();
    });

    describe('基本功能', () => {
        it('应该正确创建实例', () => {
            expect(registry).toBeInstanceOf(CardRegistry);
            expect(registry.getRegisteredTypes()).toEqual([]);
        });

        it('register 应该注册卡片类型', () => {
            registry.register('text', { renderer: vi.fn() });
            
            expect(registry.has('text')).toBe(true);
            expect(registry.getRegisteredTypes()).toContain('text');
        });

        it('register 应该返回 this 支持链式调用', () => {
            const result = registry.register('text', {});
            
            expect(result).toBe(registry);
        });

        it('unregister 应该注销卡片类型', () => {
            registry.register('text', {});
            registry.unregister('text');
            
            expect(registry.has('text')).toBe(false);
        });

        it('get 应该返回类型配置', () => {
            registry.register('text', { 
                renderer: vi.fn(),
                metadata: { name: '文本卡片' }
            });
            
            const config = registry.get('text');
            
            expect(config.type).toBe('text');
            expect(config.metadata.name).toBe('文本卡片');
        });

        it('get 不存在的类型应该返回 null', () => {
            const config = registry.get('not-exist');
            
            expect(config).toBeNull();
        });
    });

    describe('渲染', () => {
        it('render 应该调用渲染器', () => {
            const renderer = vi.fn();
            registry.register('text', { renderer });
            
            const card = { id: 'card-1', type: 'text' };
            const container = document.createElement('div');
            
            registry.render(card, container);
            
            expect(renderer).toHaveBeenCalledWith(card, container, expect.objectContaining({
                registry,
                defaultProps: {}
            }));
        });

        it('render 未注册类型应该使用默认渲染器', () => {
            const defaultRenderer = vi.fn();
            registry.setDefaultRenderer(defaultRenderer);
            
            const card = { id: 'card-1', type: 'unknown' };
            const container = document.createElement('div');
            
            registry.render(card, container);
            
            expect(defaultRenderer).toHaveBeenCalled();
        });

        it('render 无渲染器应该返回 null', () => {
            registry.register('text', {});
            
            const card = { id: 'card-1', type: 'text' };
            const container = document.createElement('div');
            
            const result = registry.render(card, container);
            
            expect(result).toBeNull();
        });

        it('render 渲染器抛出错误应该返回 null', () => {
            const renderer = vi.fn(() => { throw new Error('渲染错误'); });
            registry.register('text', { renderer });
            
            const card = { id: 'card-1', type: 'text' };
            const container = document.createElement('div');
            
            const result = registry.render(card, container);
            
            expect(result).toBeNull();
        });

        it('render 默认卡片类型应该是 text', () => {
            const renderer = vi.fn();
            registry.register('text', { renderer });
            
            const card = { id: 'card-1' };
            const container = document.createElement('div');
            
            registry.render(card, container);
            
            expect(renderer).toHaveBeenCalled();
        });
    });

    describe('编辑', () => {
        it('edit 应该调用编辑器', () => {
            const editor = vi.fn();
            registry.register('text', { editor });
            
            const card = { id: 'card-1', type: 'text' };
            const container = document.createElement('div');
            
            registry.edit(card, container);
            
            expect(editor).toHaveBeenCalled();
        });

        it('edit 无编辑器应该返回 null', () => {
            registry.register('text', {});
            
            const card = { id: 'card-1', type: 'text' };
            const container = document.createElement('div');
            
            const result = registry.edit(card, container);
            
            expect(result).toBeNull();
        });
    });

    describe('执行', () => {
        it('execute 应该调用执行器', async () => {
            const executor = vi.fn(() => Promise.resolve({ success: true }));
            registry.register('ai-prompt', { executor });
            
            const card = { id: 'card-1', type: 'ai-prompt' };
            const deps = {};
            
            const result = await registry.execute(card, deps);
            
            expect(result.success).toBe(true);
        });

        it('execute 无执行器应该返回错误', async () => {
            registry.register('text', {});
            
            const card = { id: 'card-1', type: 'text' };
            const deps = {};
            
            const result = await registry.execute(card, deps);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('该卡片类型不支持执行');
        });

        it('execute 应该发布 CARD_EXECUTED 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.CARD_EXECUTED, callback);
            
            const executor = vi.fn(() => Promise.resolve({ success: true, data: '结果' }));
            registry.register('ai-prompt', { executor });
            
            const card = { id: 'card-1', type: 'ai-prompt' };
            await registry.execute(card, {});
            
            expect(callback).toHaveBeenCalledWith({
                cardId: 'card-1',
                type: 'ai-prompt',
                result: { success: true, data: '结果' }
            });
        });

        it('execute 执行器抛出错误应该返回错误结果', async () => {
            const executor = vi.fn(() => Promise.reject(new Error('执行失败')));
            registry.register('ai-prompt', { executor });
            
            const card = { id: 'card-1', type: 'ai-prompt' };
            
            const result = await registry.execute(card, {});
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('执行失败');
        });
    });

    describe('验证', () => {
        it('validate 应该调用验证器', () => {
            const validator = vi.fn(() => ({ valid: true }));
            registry.register('text', { validator });
            
            const card = { id: 'card-1', type: 'text' };
            
            const result = registry.validate(card);
            
            expect(result.valid).toBe(true);
        });

        it('validate 无验证器应该返回 valid: true', () => {
            registry.register('text', {});
            
            const card = { id: 'card-1', type: 'text' };
            
            const result = registry.validate(card);
            
            expect(result.valid).toBe(true);
        });

        it('validate 验证器抛出错误应该返回 invalid', () => {
            const validator = vi.fn(() => { throw new Error('验证失败'); });
            registry.register('text', { validator });
            
            const card = { id: 'card-1', type: 'text' };
            
            const result = registry.validate(card);
            
            expect(result.valid).toBe(false);
            expect(result.error).toBe('验证失败');
        });
    });

    describe('元数据', () => {
        it('getMetadata 应该返回元数据', () => {
            registry.register('text', {
                metadata: { name: '文本卡片', icon: 'text' }
            });
            
            const metadata = registry.getMetadata('text');
            
            expect(metadata.name).toBe('文本卡片');
            expect(metadata.icon).toBe('text');
        });

        it('getMetadata 不存在的类型应该返回 null', () => {
            const metadata = registry.getMetadata('not-exist');
            
            expect(metadata).toBeNull();
        });
    });

    describe('批量注册', () => {
        it('batchRegister 应该批量注册类型', () => {
            registry.batchRegister({
                text: { renderer: vi.fn() },
                image: { renderer: vi.fn() },
                'ai-prompt': { renderer: vi.fn() }
            });
            
            expect(registry.getRegisteredTypes()).toHaveLength(3);
        });

        it('batchRegister 应该返回 this', () => {
            const result = registry.batchRegister({});
            
            expect(result).toBe(registry);
        });
    });

    describe('销毁', () => {
        it('destroy 应该清空所有类型', () => {
            registry.register('text', {});
            registry.register('image', {});
            
            registry.destroy();
            
            expect(registry.getRegisteredTypes()).toEqual([]);
        });
    });
});
