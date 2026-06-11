/**
 * 模块名称：CardRegistry
 * 职责：卡片类型注册表 - 统一的卡片渲染、编辑、执行入口
 * 
 * 使用方式：
 * import { CardRegistry } from './core/card-registry.js';
 * 
 * const registry = new CardRegistry();
 * registry.register('text', { renderer: renderTextCard });
 * registry.render(card, container);
 */

import { Events } from './event-bus.js';

export class CardRegistry {
    constructor(deps = {}) {
        this.eventBus = deps.eventBus;
        this.types = new Map();
        this._defaultRenderer = deps.defaultRenderer || null;
    }

    register(type, config) {
        if (!type || typeof type !== 'string') {
            throw new Error('[CardRegistry] 类型必须是字符串');
        }

        const typeConfig = {
            type,
            renderer: config.renderer || null,
            editor: config.editor || null,
            executor: config.executor || null,
            validator: config.validator || null,
            defaultProps: config.defaultProps || {},
            metadata: config.metadata || {}
        };

        this.types.set(type, typeConfig);

        return this;
    }

    unregister(type) {
        return this.types.delete(type);
    }

    has(type) {
        return this.types.has(type);
    }

    get(type) {
        return this.types.get(type) || null;
    }

    getRegisteredTypes() {
        return Array.from(this.types.keys());
    }

    render(card, container, options = {}) {
        const type = card.type || 'text';
        const config = this.types.get(type);

        if (!config || !config.renderer) {
            if (this._defaultRenderer) {
                return this._defaultRenderer(card, container, options);
            }
            console.warn(`[CardRegistry] 未找到类型 "${type}" 的渲染器`);
            return null;
        }

        try {
            return config.renderer(card, container, {
                ...options,
                registry: this,
                defaultProps: config.defaultProps
            });
        } catch (error) {
            console.error(`[CardRegistry] 渲染卡片失败:`, error);
            this._emitError(card, 'render', error);
            return null;
        }
    }

    edit(card, container, options = {}) {
        const type = card.type || 'text';
        const config = this.types.get(type);

        if (!config || !config.editor) {
            console.warn(`[CardRegistry] 未找到类型 "${type}" 的编辑器`);
            return null;
        }

        try {
            return config.editor(card, container, {
                ...options,
                registry: this,
                defaultProps: config.defaultProps
            });
        } catch (error) {
            console.error(`[CardRegistry] 编辑卡片失败:`, error);
            this._emitError(card, 'edit', error);
            return null;
        }
    }

    async execute(card, deps, options = {}) {
        const type = card.type || 'text';
        const config = this.types.get(type);

        if (!config || !config.executor) {
            console.warn(`[CardRegistry] 未找到类型 "${type}" 的执行器`);
            return { success: false, error: '该卡片类型不支持执行' };
        }

        try {
            const result = await config.executor(card, deps, {
                ...options,
                registry: this,
                defaultProps: config.defaultProps
            });

            this._emitExecuted(card, result);

            return result;
        } catch (error) {
            console.error(`[CardRegistry] 执行卡片失败:`, error);
            this._emitError(card, 'execute', error);
            return { success: false, error: error.message };
        }
    }

    validate(card) {
        const type = card.type || 'text';
        const config = this.types.get(type);

        if (!config || !config.validator) {
            return { valid: true };
        }

        try {
            return config.validator(card);
        } catch (error) {
            return { valid: false, error: error.message };
        }
    }

    getMetadata(type) {
        const config = this.types.get(type);
        return config ? { ...config.metadata } : null;
    }

    setDefaultRenderer(renderer) {
        this._defaultRenderer = renderer;
        return this;
    }

    batchRegister(configs) {
        Object.entries(configs).forEach(([type, config]) => {
            this.register(type, config);
        });
        return this;
    }

    _emitExecuted(card, result) {
        if (this.eventBus) {
            this.eventBus.emit(Events.CARD_EXECUTED, {
                cardId: card.id,
                type: card.type,
                result
            });
        }
    }

    _emitError(card, operation, error) {
        if (this.eventBus) {
            this.eventBus.emit(Events.ERROR_OCCURRED, {
                cardId: card.id,
                type: card.type,
                operation,
                error: error.message
            });
        }
    }

    destroy() {
        this.types.clear();
    }
}

export default CardRegistry;

console.log('[CardRegistry] 模块已加载');
