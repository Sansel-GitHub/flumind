/**
 * 防抖管理器：延迟执行函数，只在最后一次调用后执行
 * 
 * 使用方式：
 * import { DebounceManager } from './utils/debounce.js';
 * const manager = new DebounceManager();
 * manager.debounce('myKey', () => console.log('执行'), 300);
 */
class DebounceManager {
    constructor() {
        this.debounceTimers = new Map();
    }
    
    debounce(key, func, delay = 300) {
        if (this.debounceTimers.has(key)) {
            clearTimeout(this.debounceTimers.get(key));
        }
        
        const timer = setTimeout(() => {
            func();
            this.debounceTimers.delete(key);
        }, delay);
        
        this.debounceTimers.set(key, timer);
    }
    
    clear(key) {
        if (this.debounceTimers.has(key)) {
            clearTimeout(this.debounceTimers.get(key));
            this.debounceTimers.delete(key);
        }
    }
    
    clearAll() {
        this.debounceTimers.forEach(timer => clearTimeout(timer));
        this.debounceTimers.clear();
    }
}

export { DebounceManager };
