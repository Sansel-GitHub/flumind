/**
 * SelectionManager 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SelectionManager } from '../../core/selection-manager.js';
import { Events } from '../../core/event-bus.js';
import { EventBus } from '../../core/event-bus.js';

describe('SelectionManager', () => {
    let selectionManager;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        selectionManager = new SelectionManager({ eventBus });
    });

    afterEach(() => {
        selectionManager.destroy();
    });

    describe('基本功能', () => {
        it('应该正确创建实例', () => {
            expect(selectionManager).toBeInstanceOf(SelectionManager);
            expect(selectionManager.getSelection()).toEqual([]);
            expect(selectionManager.getSelectionCount()).toBe(0);
        });

        it('hasSelection 应该返回正确结果', () => {
            expect(selectionManager.hasSelection()).toBe(false);
            
            selectionManager.select('card-1');
            
            expect(selectionManager.hasSelection()).toBe(true);
        });
    });

    describe('选择操作', () => {
        it('select 应该选择单个项目', () => {
            selectionManager.select('card-1');
            
            expect(selectionManager.isSelected('card-1')).toBe(true);
            expect(selectionManager.getSelectionCount()).toBe(1);
        });

        it('select 默认应该替换选择', () => {
            selectionManager.select('card-1');
            selectionManager.select('card-2');
            
            expect(selectionManager.isSelected('card-1')).toBe(false);
            expect(selectionManager.isSelected('card-2')).toBe(true);
        });

        it('select mode=add 应该添加选择', () => {
            selectionManager.select('card-1');
            selectionManager.select('card-2', { mode: 'add' });
            
            expect(selectionManager.isSelected('card-1')).toBe(true);
            expect(selectionManager.isSelected('card-2')).toBe(true);
        });

        it('select mode=toggle 应该切换选择', () => {
            selectionManager.select('card-1');
            selectionManager.select('card-1', { mode: 'toggle' });
            
            expect(selectionManager.isSelected('card-1')).toBe(false);
            
            selectionManager.select('card-1', { mode: 'toggle' });
            
            expect(selectionManager.isSelected('card-1')).toBe(true);
        });

        it('select 应该发布 SELECTION_CHANGED 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.SELECTION_CHANGED, callback);
            
            selectionManager.select('card-1');
            
            expect(callback).toHaveBeenCalledWith({
                selection: ['card-1'],
                count: 1
            });
        });

        it('select skipEvent 应该不发布事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.SELECTION_CHANGED, callback);
            
            selectionManager.select('card-1', { skipEvent: true });
            
            expect(callback).not.toHaveBeenCalled();
        });
    });

    describe('取消选择', () => {
        it('deselect 应该取消选择', () => {
            selectionManager.select('card-1');
            selectionManager.deselect('card-1');
            
            expect(selectionManager.isSelected('card-1')).toBe(false);
        });

        it('deselect 应该发布 SELECTION_CHANGED 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.SELECTION_CHANGED, callback);
            
            selectionManager.select('card-1', { skipEvent: true });
            selectionManager.deselect('card-1');
            
            expect(callback).toHaveBeenCalled();
        });

        it('toggle 应该切换选择状态', () => {
            selectionManager.toggle('card-1');
            expect(selectionManager.isSelected('card-1')).toBe(true);
            
            selectionManager.toggle('card-1');
            expect(selectionManager.isSelected('card-1')).toBe(false);
        });
    });

    describe('批量选择', () => {
        it('selectAll 应该选择所有项目', () => {
            selectionManager.selectAll(['card-1', 'card-2', 'card-3']);
            
            expect(selectionManager.getSelectionCount()).toBe(3);
        });

        it('clearSelection 应该清空选择', () => {
            selectionManager.select('card-1');
            selectionManager.clearSelection();
            
            expect(selectionManager.getSelectionCount()).toBe(0);
        });

        it('clearSelection 应该发布 SELECTION_CLEARED 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.SELECTION_CLEARED, callback);
            
            selectionManager.select('card-1');
            selectionManager.clearSelection();
            
            expect(callback).toHaveBeenCalled();
        });

        it('clearSelection 空选择不应该发布事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.SELECTION_CLEARED, callback);
            
            selectionManager.clearSelection();
            
            expect(callback).not.toHaveBeenCalled();
        });
    });

    describe('范围选择', () => {
        it('selectRange 应该选择范围内的项目', () => {
            const allIds = ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'];
            
            selectionManager.selectRange('card-2', 'card-4', allIds);
            
            expect(selectionManager.isSelected('card-1')).toBe(false);
            expect(selectionManager.isSelected('card-2')).toBe(true);
            expect(selectionManager.isSelected('card-3')).toBe(true);
            expect(selectionManager.isSelected('card-4')).toBe(true);
            expect(selectionManager.isSelected('card-5')).toBe(false);
        });

        it('selectRange 应该支持反向范围', () => {
            const allIds = ['card-1', 'card-2', 'card-3'];
            
            selectionManager.selectRange('card-3', 'card-1', allIds);
            
            expect(selectionManager.getSelectionCount()).toBe(3);
        });
    });

    describe('谓词选择', () => {
        it('selectByPredicate 应该根据谓词选择', () => {
            const allIds = ['card-1', 'card-2', 'card-3'];
            
            selectionManager.selectByPredicate(allIds, id => id.endsWith('1') || id.endsWith('2'));
            
            expect(selectionManager.isSelected('card-1')).toBe(true);
            expect(selectionManager.isSelected('card-2')).toBe(true);
            expect(selectionManager.isSelected('card-3')).toBe(false);
        });
    });

    describe('获取选择', () => {
        it('getSelection 应该返回选择数组', () => {
            selectionManager.select('card-1');
            selectionManager.select('card-2', { mode: 'add' });
            
            const selection = selectionManager.getSelection();
            
            expect(selection).toContain('card-1');
            expect(selection).toContain('card-2');
        });

        it('getLastSelected 应该返回最后选择的项目', () => {
            selectionManager.select('card-1');
            selectionManager.select('card-2', { mode: 'add' });
            
            expect(selectionManager.getLastSelected()).toBe('card-2');
        });

        it('getFirstSelected 应该返回第一个选择的项目', () => {
            selectionManager.select('card-1');
            selectionManager.select('card-2', { mode: 'add' });
            
            expect(selectionManager.getFirstSelected()).toBe('card-1');
        });

        it('getFirstSelected 空选择应该返回 null', () => {
            expect(selectionManager.getFirstSelected()).toBeNull();
        });
    });

    describe('销毁', () => {
        it('destroy 应该清空所有状态', () => {
            selectionManager.select('card-1');
            
            selectionManager.destroy();
            
            expect(selectionManager.getSelection()).toEqual([]);
            expect(selectionManager.getLastSelected()).toBeNull();
        });
    });
});
