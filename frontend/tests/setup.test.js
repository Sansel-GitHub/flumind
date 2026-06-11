import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('测试框架验证', () => {
    it('Vitest 基本功能正常', () => {
        expect(1 + 1).toBe(2);
    });

    it('模拟函数正常工作', () => {
        const mockFn = vi.fn();
        mockFn('hello');
        expect(mockFn).toHaveBeenCalledWith('hello');
    });

    it('window 模拟正常', () => {
        expect(window.innerWidth).toBe(1920);
        window.localStorage.setItem('test', 'value');
        expect(window.localStorage.getItem('test')).toBe('value');
    });
});
