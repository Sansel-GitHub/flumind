/**
 * 模块名称：ServiceInterfaces
 * 职责：服务接口规范 - 定义服务基类和标准接口
 */

export class BaseService {
    constructor(deps = {}) {
        this.eventBus = deps.eventBus;
        this.config = deps.config;
        this._initialized = false;
    }

    async init() {
        if (this._initialized) {
            return;
        }
        this._initialized = true;
    }

    async destroy() {
        this._initialized = false;
    }

    isInitialized() {
        return this._initialized;
    }
}

export class CRUDService extends BaseService {
    constructor(deps = {}) {
        super(deps);
        this.http = deps.http;
    }

    async create(data) {
        throw new Error('create() 必须由子类实现');
    }

    async read(id) {
        throw new Error('read() 必须由子类实现');
    }

    async update(id, data) {
        throw new Error('update() 必须由子类实现');
    }

    async delete(id) {
        throw new Error('delete() 必须由子类实现');
    }

    async list(options = {}) {
        throw new Error('list() 必须由子类实现');
    }
}

console.log('[ServiceInterfaces] 模块已加载');
