export class ServiceLocator {
    static _services = new Map();
    static _initialized = false;

    static register(name, instance) {
        if (this._services.has(name)) {
            console.warn(`[ServiceLocator] 服务 "${name}" 已存在，将被覆盖`);
        }
        this._services.set(name, instance);
    }

    static get(name) {
        if (!this._services.has(name)) {
            throw new Error(`[ServiceLocator] 服务 "${name}" 未注册`);
        }
        return this._services.get(name);
    }

    static has(name) {
        return this._services.has(name);
    }

    static remove(name) {
        this._services.delete(name);
    }

    static clear() {
        this._services.clear();
        this._initialized = false;
    }

    static getAll() {
        return Object.fromEntries(this._services);
    }

    static get size() {
        return this._services.size;
    }
}
