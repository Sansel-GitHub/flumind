/**
 * 批量操作管理器：管理批量操作状态，暂停和恢复更新
 * 
 * 使用方式：
 * import { BatchManager } from './utils/batch.js';
 * const manager = new BatchManager();
 * manager.startBatch('import');
 * manager.endBatch('import', () => console.log('批量操作完成'));
 */
class BatchManager {
    constructor() {
        this.batchOperations = new Set();
    }
    
    startBatch(operationId) {
        this.batchOperations.add(operationId);
    }
    
    endBatch(operationId, callback) {
        this.batchOperations.delete(operationId);
        if (this.batchOperations.size === 0 && callback) {
            callback();
        }
    }
    
    isBatching() {
        return this.batchOperations.size > 0;
    }
    
    clearAll() {
        this.batchOperations.clear();
    }
}

export { BatchManager };
