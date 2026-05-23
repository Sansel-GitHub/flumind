/**
 * Card Configs 单元测试
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CardRegistry } from '../../core/card-registry.js';
import { registerAllCards, textCardConfig, imageCardConfig, textImageCardConfig, aiPromptCardConfig, aiResultCardConfig, aiWorkflowCardConfig } from '../../cards/configs/index.js';

describe('Card Configs', () => {
    let registry;

    beforeEach(() => {
        registry = new CardRegistry();
    });

    describe('registerAllCards', () => {
        it('应该注册所有卡片类型', () => {
            registerAllCards(registry);
            
            expect(registry.has('text')).toBe(true);
            expect(registry.has('image')).toBe(true);
            expect(registry.has('text-image')).toBe(true);
            expect(registry.has('ai-prompt')).toBe(true);
            expect(registry.has('ai-result')).toBe(true);
            expect(registry.has('ai-workflow')).toBe(true);
        });

        it('应该返回 registry 实例', () => {
            const result = registerAllCards(registry);
            
            expect(result).toBe(registry);
        });
    });

    describe('textCardConfig', () => {
        it('应该有正确的类型', () => {
            expect(textCardConfig.type).toBe('text');
        });

        it('应该有元数据', () => {
            expect(textCardConfig.metadata.displayName).toBe('文字卡片');
            expect(textCardConfig.metadata.icon).toBe('📝');
        });

        it('应该有 display 和 editor 配置', () => {
            expect(textCardConfig.metadata.display).toBeDefined();
            expect(textCardConfig.metadata.display.showTitle).toBe(true);
            expect(textCardConfig.metadata.display.showContent).toBe(true);
            expect(textCardConfig.metadata.editor).toBeDefined();
        });

        it('应该有 renderer 函数', () => {
            expect(typeof textCardConfig.renderer).toBe('function');
        });

        it('renderer 应该渲染正确的 DOM', () => {
            const container = document.createElement('div');
            const card = { id: 'test-1', type: 'text', title: '测试标题', content: '测试内容', x: 100, y: 200 };
            
            const el = textCardConfig.renderer(card, container, {});
            
            expect(el).toBeDefined();
            expect(el.dataset.id).toBe('test-1');
            expect(el.dataset.type).toBe('text');
            expect(el.querySelector('.card-title').textContent).toBe('测试标题');
            expect(el.querySelector('.card-content').textContent).toBe('测试内容');
        });

        it('validator 应该验证卡片', () => {
            const validCard = { title: '标题', content: '内容' };
            const invalidCard = { title: '', content: '' };
            
            expect(textCardConfig.validator(validCard).valid).toBe(true);
            expect(textCardConfig.validator(invalidCard).valid).toBe(false);
        });

        it('不应该有 executor', () => {
            expect(textCardConfig.executor).toBeNull();
        });
    });

    describe('imageCardConfig', () => {
        it('应该有正确的类型', () => {
            expect(imageCardConfig.type).toBe('image');
        });

        it('应该有 renderer 函数', () => {
            expect(typeof imageCardConfig.renderer).toBe('function');
        });

        it('renderer 应该渲染图片卡片', () => {
            const container = document.createElement('div');
            const card = { id: 'test-2', type: 'image', image: 'https://example.com/image.jpg', x: 0, y: 0 };
            
            const el = imageCardConfig.renderer(card, container, {});
            
            expect(el).toBeDefined();
            expect(el.dataset.id).toBe('test-2');
            expect(el.dataset.type).toBe('image');
            expect(el.getAttribute('data-pure-image')).toBe('true');
        });

        it('validator 应该验证图片', () => {
            const validCard = { image: 'https://example.com/image.jpg' };
            const invalidCard = { image: null };
            
            expect(imageCardConfig.validator(validCard).valid).toBe(true);
            expect(imageCardConfig.validator(invalidCard).valid).toBe(false);
        });
    });

    describe('textImageCardConfig', () => {
        it('应该有正确的类型', () => {
            expect(textImageCardConfig.type).toBe('text-image');
        });

        it('应该有 display 配置', () => {
            expect(textImageCardConfig.metadata.display.showTitle).toBe(true);
            expect(textImageCardConfig.metadata.display.showContent).toBe(true);
            expect(textImageCardConfig.metadata.display.showImage).toBe(true);
        });

        it('renderer 应该渲染图文卡片', () => {
            const container = document.createElement('div');
            const card = { id: 'test-3', type: 'text-image', title: '图文标题', content: '图文内容', image: 'https://example.com/img.jpg', x: 0, y: 0 };
            
            const el = textImageCardConfig.renderer(card, container, {});
            
            expect(el).toBeDefined();
            expect(el.dataset.type).toBe('text-image');
            expect(el.getAttribute('data-has-image')).toBe('true');
        });
    });

    describe('aiPromptCardConfig', () => {
        it('应该有正确的类型', () => {
            expect(aiPromptCardConfig.type).toBe('ai-prompt');
        });

        it('应该有 renderer 函数', () => {
            expect(typeof aiPromptCardConfig.renderer).toBe('function');
        });

        it('应该标记为 runnable', () => {
            expect(aiPromptCardConfig.metadata.runnable).toBe(true);
        });

        it('renderer 应该渲染 AI 卡片元素', () => {
            const container = document.createElement('div');
            const card = { id: 'test-4', type: 'ai-prompt', title: 'AI 提示', content: '写一首诗', x: 0, y: 0 };
            
            const el = aiPromptCardConfig.renderer(card, container, {});
            
            expect(el).toBeDefined();
            expect(el.dataset.type).toBe('ai-prompt');
            expect(el.getAttribute('data-ai-type')).toBe('ai-prompt');
            expect(el.querySelector('.ai-execute-btn')).toBeDefined();
        });

        it('validator 应该验证提示词', () => {
            const validCard = { content: '写一首诗' };
            const invalidCard = { content: '' };
            
            expect(aiPromptCardConfig.validator(validCard).valid).toBe(true);
            expect(aiPromptCardConfig.validator(invalidCard).valid).toBe(false);
        });

        it('executor 应该调用 AI 服务', async () => {
            const mockAiService = {
                executePrompt: vi.fn(() => Promise.resolve({ result: '生成的诗' }))
            };
            
            const card = { id: 'card-3', content: '写一首诗' };
            const result = await aiPromptCardConfig.executor(card, { aiService: mockAiService }, {});
            
            expect(result.success).toBe(true);
            expect(mockAiService.executePrompt).toHaveBeenCalled();
        });

        it('executor 无服务应该返回错误', async () => {
            const card = { id: 'card-3', content: '写一首诗' };
            const result = await aiPromptCardConfig.executor(card, {}, {});
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('AI 服务不可用');
        });
    });

    describe('aiResultCardConfig', () => {
        it('应该有正确的类型', () => {
            expect(aiResultCardConfig.type).toBe('ai-result');
        });

        it('应该有 renderer 函数', () => {
            expect(typeof aiResultCardConfig.renderer).toBe('function');
        });

        it('不应该标记为 runnable', () => {
            expect(aiResultCardConfig.metadata.runnable).toBe(false);
        });

        it('renderer 应该渲染结果卡片', () => {
            const container = document.createElement('div');
            const card = { id: 'test-5', type: 'ai-result', title: 'AI 结果', content: '生成的结果', x: 0, y: 0 };
            
            const el = aiResultCardConfig.renderer(card, container, {});
            
            expect(el).toBeDefined();
            expect(el.dataset.type).toBe('ai-result');
            expect(el.getAttribute('data-ai-type')).toBe('ai-result');
            expect(el.querySelector('.ai-card-status')).toBeDefined();
        });
    });

    describe('aiWorkflowCardConfig', () => {
        it('应该有正确的类型', () => {
            expect(aiWorkflowCardConfig.type).toBe('ai-workflow');
        });

        it('应该有 renderer 函数', () => {
            expect(typeof aiWorkflowCardConfig.renderer).toBe('function');
        });

        it('应该标记为 runnable', () => {
            expect(aiWorkflowCardConfig.metadata.runnable).toBe(true);
        });

        it('renderer 应该渲染工作流步骤', () => {
            const container = document.createElement('div');
            const card = { id: 'test-6', type: 'ai-workflow', title: '工作流', steps: [{ name: '步骤1' }, { name: '步骤2' }], x: 0, y: 0 };
            
            const el = aiWorkflowCardConfig.renderer(card, container, {});
            
            expect(el).toBeDefined();
            expect(el.dataset.type).toBe('ai-workflow');
            expect(el.querySelector('.card-workflow-steps')).toBeDefined();
            expect(el.querySelectorAll('.workflow-step').length).toBe(2);
        });

        it('validator 应该验证步骤', () => {
            const validCard = { steps: [{ prompt: '第一步' }] };
            const emptySteps = { steps: [] };
            const noPrompt = { steps: [{ prompt: '' }] };
            
            expect(aiWorkflowCardConfig.validator(validCard).valid).toBe(true);
            expect(aiWorkflowCardConfig.validator(emptySteps).valid).toBe(false);
            expect(aiWorkflowCardConfig.validator(noPrompt).valid).toBe(false);
        });

        it('executor 应该执行工作流', async () => {
            const mockAiService = {
                executeWorkflow: vi.fn(() => Promise.resolve({ results: [] }))
            };
            
            const card = { id: 'card-4', steps: [{ prompt: '第一步' }] };
            const result = await aiWorkflowCardConfig.executor(card, { aiService: mockAiService }, {});
            
            expect(result.success).toBe(true);
            expect(mockAiService.executeWorkflow).toHaveBeenCalled();
        });
    });

    describe('CardRegistry.render', () => {
        it('应该使用注册的配置渲染卡片', () => {
            registerAllCards(registry);
            const container = document.createElement('div');
            const card = { id: 'test-7', type: 'text', title: '测试', content: '内容', x: 0, y: 0 };
            
            const el = registry.render(card, container, {});
            
            expect(el).toBeDefined();
            expect(el.dataset.id).toBe('test-7');
            expect(el.dataset.type).toBe('text');
        });

        it('未注册类型应该返回 null', () => {
            const container = document.createElement('div');
            const card = { id: 'test-8', type: 'unknown-type', x: 0, y: 0 };
            
            const el = registry.render(card, container, {});
            
            expect(el).toBeNull();
        });
    });
});
