/**
 * HttpClient 单元测试
 */

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { HttpClient } from '../../api/http-client.js';

describe('HttpClient', () => {
    let http;
    let mockFetch;

    beforeEach(() => {
        http = new HttpClient('http://localhost:3000/api');
        mockFetch = vi.fn();
        global.fetch = mockFetch;
        window.localStorage.store = {};
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('构造函数', () => {
        test('应该正确设置 baseURL', () => {
            expect(http.baseURL).toBe('http://localhost:3000/api');
        });
    });

    describe('Token 管理', () => {
        test('getToken 应该从 localStorage 获取 token', () => {
            window.localStorage.setItem('auth_token', 'test-token');
            expect(http.getToken()).toBe('test-token');
        });

        test('getToken 应该在无 token 时返回 null', () => {
            expect(http.getToken()).toBeNull();
        });

        test('setToken 应该正确设置 token', () => {
            http.setToken('new-token');
            expect(window.localStorage.getItem('auth_token')).toBe('new-token');
        });

        test('setToken(null) 应该删除 token', () => {
            window.localStorage.setItem('auth_token', 'old-token');
            http.setToken(null);
            expect(window.localStorage.getItem('auth_token')).toBeNull();
        });
    });

    describe('请求构建', () => {
        test('应该正确构建 GET 请求 URL', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({ data: 'test' })
            });

            await http.get('/users');

            expect(mockFetch).toHaveBeenCalledWith(
                'http://localhost:3000/api/users',
                expect.objectContaining({
                    method: 'GET',
                    headers: expect.objectContaining({
                        'Content-Type': 'application/json'
                    })
                })
            );
        });

        test('应该正确设置 Authorization header', async () => {
            http.setToken('my-auth-token');
            mockFetch.mockResolvedValueOnce({
                ok: true,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({ data: 'test' })
            });

            await http.get('/users');

            expect(mockFetch).toHaveBeenCalledWith(
                expect.any(String),
                expect.objectContaining({
                    headers: expect.objectContaining({
                        'Authorization': 'Bearer my-auth-token'
                    })
                })
            );
        });

        test('无 token 时不应该设置 Authorization header', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({ data: 'test' })
            });

            await http.get('/users');

            const callArgs = mockFetch.mock.calls[0][1];
            expect(callArgs.headers).not.toHaveProperty('Authorization');
        });
    });

    describe('HTTP 方法', () => {
        test('GET 请求应该正确发送', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({ users: [] })
            });

            const result = await http.get('/users');

            expect(result).toEqual({ users: [] });
            expect(mockFetch).toHaveBeenCalledWith(
                expect.any(String),
                expect.objectContaining({ method: 'GET' })
            );
        });

        test('POST 请求应该正确发送数据', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({ id: 1 })
            });

            const result = await http.post('/users', { name: 'test' });

            expect(result).toEqual({ id: 1 });
            expect(mockFetch).toHaveBeenCalledWith(
                expect.any(String),
                expect.objectContaining({
                    method: 'POST',
                    body: JSON.stringify({ name: 'test' })
                })
            );
        });

        test('PUT 请求应该正确发送数据', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({ updated: true })
            });

            const result = await http.put('/users/1', { name: 'updated' });

            expect(result).toEqual({ updated: true });
            expect(mockFetch).toHaveBeenCalledWith(
                expect.any(String),
                expect.objectContaining({
                    method: 'PUT',
                    body: JSON.stringify({ name: 'updated' })
                })
            );
        });

        test('DELETE 请求应该正确发送', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({ deleted: true })
            });

            const result = await http.delete('/users/1');

            expect(result).toEqual({ deleted: true });
            expect(mockFetch).toHaveBeenCalledWith(
                expect.any(String),
                expect.objectContaining({ method: 'DELETE' })
            );
        });
    });

    describe('错误处理', () => {
        test('应该正确处理 HTTP 错误响应', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: false,
                status: 401,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({ error: 'Unauthorized' })
            });

            await expect(http.get('/users')).rejects.toThrow('Unauthorized');
        });

        test('应该正确处理嵌套错误消息', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: false,
                status: 400,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({ error: { message: 'Validation failed' } })
            });

            await expect(http.get('/users')).rejects.toThrow('Validation failed');
        });

        test('应该正确处理非 JSON 响应', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                status: 200,
                headers: { get: () => 'text/html' },
                text: () => Promise.resolve('<html>Error</html>')
            });

            await expect(http.get('/users')).rejects.toThrow('服务器错误 (200)');
        });

        test('应该正确处理 502 网关错误', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                status: 502,
                headers: { get: () => 'text/html' },
                text: () => Promise.resolve('<html>Bad Gateway</html>')
            });

            await expect(http.get('/users')).rejects.toThrow('AI 请求超时，请稍后重试');
        });

        test('应该正确处理 504 网关超时', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                status: 504,
                headers: { get: () => 'text/html' },
                text: () => Promise.resolve('<html>Gateway Timeout</html>')
            });

            await expect(http.get('/users')).rejects.toThrow('AI 请求超时，请稍后重试');
        });

        test('AI 接口错误应该直接抛出', async () => {
            const originalError = new Error('AI Error');
            mockFetch.mockRejectedValueOnce(originalError);

            await expect(http.post('/ai/generate', { prompt: 'test' })).rejects.toThrow('AI Error');
        });
    });

    describe('自定义选项', () => {
        test('应该支持自定义 headers', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                headers: { get: () => 'application/json' },
                json: () => Promise.resolve({})
            });

            await http.get('/users', { headers: { 'X-Custom': 'value' } });

            const callArgs = mockFetch.mock.calls[0][1];
            expect(callArgs.headers['X-Custom']).toBe('value');
        });
    });
});
