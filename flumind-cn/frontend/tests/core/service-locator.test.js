import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ServiceLocator } from '../../core/service-locator.js';

describe('ServiceLocator', () => {
    beforeEach(() => {
        ServiceLocator.clear();
    });

    afterEach(() => {
        ServiceLocator.clear();
    });

    describe('register', () => {
        it('应该正确注册服务', () => {
            const service = { name: 'test' };
            ServiceLocator.register('test', service);
            
            expect(ServiceLocator.has('test')).toBe(true);
            expect(ServiceLocator.get('test')).toBe(service);
        });

        it('注册已存在的服务应该覆盖', () => {
            const service1 = { name: 'test1' };
            const service2 = { name: 'test2' };
            
            ServiceLocator.register('test', service1);
            ServiceLocator.register('test', service2);
            
            expect(ServiceLocator.get('test')).toBe(service2);
        });
    });

    describe('get', () => {
        it('获取未注册的服务应该抛出错误', () => {
            expect(() => ServiceLocator.get('not-exist')).toThrow('未注册');
        });

        it('应该正确获取已注册的服务', () => {
            const service = { name: 'test' };
            ServiceLocator.register('test', service);
            
            expect(ServiceLocator.get('test')).toBe(service);
        });
    });

    describe('has', () => {
        it('未注册的服务应该返回 false', () => {
            expect(ServiceLocator.has('not-exist')).toBe(false);
        });

        it('已注册的服务应该返回 true', () => {
            ServiceLocator.register('test', {});
            expect(ServiceLocator.has('test')).toBe(true);
        });
    });

    describe('remove', () => {
        it('应该正确移除服务', () => {
            ServiceLocator.register('test', {});
            ServiceLocator.remove('test');
            
            expect(ServiceLocator.has('test')).toBe(false);
        });
    });

    describe('clear', () => {
        it('应该清空所有服务', () => {
            ServiceLocator.register('a', {});
            ServiceLocator.register('b', {});
            
            ServiceLocator.clear();
            
            expect(ServiceLocator.size).toBe(0);
        });
    });

    describe('getAll', () => {
        it('应该返回所有服务', () => {
            ServiceLocator.register('a', { name: 'a' });
            ServiceLocator.register('b', { name: 'b' });
            
            const all = ServiceLocator.getAll();
            
            expect(all.a.name).toBe('a');
            expect(all.b.name).toBe('b');
        });
    });

    describe('size', () => {
        it('应该返回正确的服务数量', () => {
            expect(ServiceLocator.size).toBe(0);
            
            ServiceLocator.register('a', {});
            expect(ServiceLocator.size).toBe(1);
            
            ServiceLocator.register('b', {});
            expect(ServiceLocator.size).toBe(2);
        });
    });
});
