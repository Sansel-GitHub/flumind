/**
 * 节流管理器：控制函数调用频率，避免短时间内重复执行
 * 
 * 使用方式：
 * import { ThrottleManager } from './utils/throttle.js';
 * const manager = new ThrottleManager();
 * manager.throttle('myKey', () => console.log('执行'), 100);
 */
class ThrottleManager {
    constructor() {
        this.throttleTimers = new Map();
    }
    
    throttle(key, func, delay = 100) {
        if (this.throttleTimers.has(key)) {
            clearTimeout(this.throttleTimers.get(key));
        }
        
        const timer = setTimeout(() => {
            func();
            this.throttleTimers.delete(key);
        }, delay);
        
        this.throttleTimers.set(key, timer);
    }
    
    clear(key) {
        if (this.throttleTimers.has(key)) {
            clearTimeout(this.throttleTimers.get(key));
            this.throttleTimers.delete(key);
        }
    }
    
    clearAll() {
        this.throttleTimers.forEach(timer => clearTimeout(timer));
        this.throttleTimers.clear();
    }
}

export { ThrottleManager };
