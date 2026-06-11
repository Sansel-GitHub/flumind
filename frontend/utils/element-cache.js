/**
 * 元素缓存管理器：缓存频繁查询的DOM元素，避免重复查找
 * 
 * 使用方式：
 * import { ElementCache } from './utils/element-cache.js';
 * const cache = new ElementCache();
 * const element = cache.get('#my-element');
 */
class ElementCache {
    constructor() {
        this.cache = new Map();
    }
    
    get(selector) {
        if (!this.cache.has(selector)) {
            const element = document.querySelector(selector);
            this.cache.set(selector, element);
        }
        return this.cache.get(selector);
    }
    
    clear(selector) {
        this.cache.delete(selector);
    }
    
    clearAll() {
        this.cache.clear();
    }
}

export { ElementCache };
