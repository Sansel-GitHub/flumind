/**
 * @module setup.js
 * @description 测试环境设置
 * @入口 全局初始化
 * @核心能力 提供 localStorage mock、window mock、timer mock
 */

import { vi } from 'vitest';

const localStorageMock = {
    store: {},
    getItem(key) {
        return this.store[key] || null;
    },
    setItem(key, value) {
        this.store[key] = value;
    },
    removeItem(key) {
        delete this.store[key];
    },
    clear() {
        this.store = {};
    },
    get length() {
        return Object.keys(this.store).length;
    },
    key(index) {
        const keys = Object.keys(this.store);
        return keys[index] || null;
    }
};

global.localStorage = localStorageMock;
global.window = {
    innerWidth: 1920,
    innerHeight: 1080,
    location: {
        href: 'http://localhost:3000',
        origin: 'http://localhost:3000',
        pathname: '/',
        search: ''
    },
    localStorage: localStorageMock,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
};

const originalCreateElement = document.createElement.bind(document);
document.getElementById = vi.fn(() => null);
document.querySelector = vi.fn(() => null);
document.querySelectorAll = vi.fn(() => []);

global.console = {
    ...console,
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
};

global.requestAnimationFrame = vi.fn((cb) => setTimeout(cb, 16));
global.cancelAnimationFrame = vi.fn((id) => clearTimeout(id));

vi.useFakeTimers();
