/**
 * @module ai-animation.test.js
 * @description AIAnimation 单元测试
 * @入口 AIAnimation
 * @核心能力 测试 AI 执行动画效果管理
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AIAnimation } from '../../ai/animation/ai-animation.js';

describe('AIAnimation', () => {
    let mockCardEl;
    let mockConnEl;

    beforeEach(() => {
        mockCardEl = {
            classList: {
                add: vi.fn(),
                remove: vi.fn()
            },
            querySelector: vi.fn()
        };

        mockConnEl = {
            classList: {
                add: vi.fn(),
                remove: vi.fn(),
                contains: vi.fn(() => true)
            }
        };

        vi.spyOn(document, 'querySelector').mockImplementation((selector) => {
            if (selector.startsWith('[data-id="card-1"]')) {
                return mockCardEl;
            }
            return null;
        });

        vi.spyOn(document, 'querySelectorAll').mockImplementation((selector) => {
            if (selector.startsWith('[data-connection-id="conn-1"]')) {
                return [mockConnEl];
            }
            return [];
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('start', () => {
        it('应该给卡片添加 ai-target 类', () => {
            AIAnimation.start('card-1', []);

            expect(mockCardEl.classList.add).toHaveBeenCalledWith('ai-target');
        });

        it('应该给连接线添加 ai-active 类', () => {
            const connections = [{ id: 'conn-1', to: 'card-1' }];

            AIAnimation.start('card-1', connections);

            expect(mockConnEl.classList.add).toHaveBeenCalledWith('ai-active');
        });

        it('应该只给目标卡片的连接线添加类', () => {
            const connections = [
                { id: 'conn-1', to: 'card-1' },
                { id: 'conn-2', to: 'card-2' }
            ];

            AIAnimation.start('card-1', connections);

            expect(mockConnEl.classList.add).toHaveBeenCalledTimes(1);
        });
    });

    describe('stop', () => {
        it('应该移除卡片的 ai-target 类', () => {
            AIAnimation.stop('card-1', []);

            expect(mockCardEl.classList.remove).toHaveBeenCalledWith('ai-target');
        });

        it('应该移除连接线的 ai-active 类', () => {
            const connections = [{ id: 'conn-1', to: 'card-1' }];

            AIAnimation.stop('card-1', connections);

            expect(mockConnEl.classList.remove).toHaveBeenCalledWith('ai-active');
        });
    });

    describe('updateStatus', () => {
        it('应该更新状态指示器', () => {
            const mockStatusIndicator = {
                className: 'ai-status-indicator',
                classList: { add: vi.fn() }
            };

            const mockExecuteBtn = {
                innerHTML: '▶',
                title: '执行',
                dataset: {}
            };

            mockCardEl.querySelector = vi.fn((selector) => {
                if (selector === '.ai-status-indicator') return mockStatusIndicator;
                if (selector === '.ai-execute-btn') return mockExecuteBtn;
                return null;
            });

            AIAnimation.updateStatus('card-1', 'executing');

            expect(mockStatusIndicator.classList.add).toHaveBeenCalledWith('status-executing');
        });

        it('应该更新执行按钮', () => {
            const mockExecuteBtn = {
                innerHTML: '▶',
                title: '执行',
                dataset: {}
            };

            mockCardEl.querySelector = vi.fn((selector) => {
                if (selector === '.ai-status-indicator') return null;
                if (selector === '.ai-execute-btn') return mockExecuteBtn;
                return null;
            });

            AIAnimation.updateStatus('card-1', 'executing');

            expect(mockExecuteBtn.innerHTML).toBe('<i class="ri-stop-fill"></i>');
            expect(mockExecuteBtn.dataset.mode).toBe('stop');
        });
    });
});
