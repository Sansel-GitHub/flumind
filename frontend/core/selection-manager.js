/**
 * 模块名称：SelectionManager
 * 职责：选择状态管理 - 单选、多选、全选
 * 
 * 使用方式：
 * import { SelectionManager } from './core/selection-manager.js';
 * 
 * const selection = new SelectionManager({ eventBus });
 * selection.select('card-1');
 * selection.getSelection();
 */

import { Events } from './event-bus.js';

export class SelectionManager {
    constructor(deps = {}) {
        this.eventBus = deps.eventBus;
        this.selectedIds = new Set();
        this._lastSelectedId = null;
    }

    select(id, options = {}) {
        const mode = options.mode || 'replace';
        
        if (mode === 'replace') {
            this.selectedIds.clear();
            this.selectedIds.add(id);
        } else if (mode === 'add') {
            this.selectedIds.add(id);
        } else if (mode === 'toggle') {
            if (this.selectedIds.has(id)) {
                this.selectedIds.delete(id);
            } else {
                this.selectedIds.add(id);
            }
        }

        this._lastSelectedId = id;

        if (!options.skipEvent) {
            this._emitSelectionChanged();
        }

        return this.getSelection();
    }

    deselect(id, options = {}) {
        this.selectedIds.delete(id);

        if (this._lastSelectedId === id) {
            this._lastSelectedId = null;
        }

        if (!options.skipEvent) {
            this._emitSelectionChanged();
        }

        return this.getSelection();
    }

    toggle(id, options = {}) {
        if (this.selectedIds.has(id)) {
            return this.deselect(id, options);
        } else {
            return this.select(id, { ...options, mode: 'add' });
        }
    }

    selectAll(ids, options = {}) {
        ids.forEach(id => this.selectedIds.add(id));

        if (!options.skipEvent) {
            this._emitSelectionChanged();
        }

        return this.getSelection();
    }

    clearSelection(options = {}) {
        const hadSelection = this.selectedIds.size > 0;
        this.selectedIds.clear();
        this._lastSelectedId = null;

        if (hadSelection && !options.skipEvent) {
            this._emitSelectionCleared();
        }

        return [];
    }

    getSelection() {
        return Array.from(this.selectedIds);
    }

    getSelectionCount() {
        return this.selectedIds.size;
    }

    isSelected(id) {
        return this.selectedIds.has(id);
    }

    hasSelection() {
        return this.selectedIds.size > 0;
    }

    getLastSelected() {
        return this._lastSelectedId;
    }

    getFirstSelected() {
        if (this.selectedIds.size === 0) return null;
        return this.selectedIds.values().next().value;
    }

    selectRange(fromId, toId, allIds, options = {}) {
        const fromIndex = allIds.indexOf(fromId);
        const toIndex = allIds.indexOf(toId);

        if (fromIndex === -1 || toIndex === -1) {
            return this.getSelection();
        }

        const start = Math.min(fromIndex, toIndex);
        const end = Math.max(fromIndex, toIndex);

        this.selectedIds.clear();

        for (let i = start; i <= end; i++) {
            this.selectedIds.add(allIds[i]);
        }

        this._lastSelectedId = toId;

        if (!options.skipEvent) {
            this._emitSelectionChanged();
        }

        return this.getSelection();
    }

    selectByPredicate(ids, predicate, options = {}) {
        this.selectedIds.clear();

        ids.forEach(id => {
            if (predicate(id)) {
                this.selectedIds.add(id);
            }
        });

        if (!options.skipEvent) {
            this._emitSelectionChanged();
        }

        return this.getSelection();
    }

    _emitSelectionChanged() {
        if (this.eventBus) {
            this.eventBus.emit(Events.SELECTION_CHANGED, {
                selection: this.getSelection(),
                count: this.selectedIds.size
            });
        }
    }

    _emitSelectionCleared() {
        if (this.eventBus) {
            this.eventBus.emit(Events.SELECTION_CLEARED, {});
        }
    }

    destroy() {
        this.selectedIds.clear();
        this._lastSelectedId = null;
    }
}

export default SelectionManager;

console.log('[SelectionManager] 模块已加载');
