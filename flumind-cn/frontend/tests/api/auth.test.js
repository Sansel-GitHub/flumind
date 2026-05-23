/**
 * Auth 模块单元测试
 */

import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { Auth } from '../../api/auth.js';
import { HttpClient } from '../../api/http-client.js';

describe('Auth', () => {
    let auth;
    let mockHttp;
    let userChangeCallback;
    let showToastCallback;

    beforeEach(() => {
        mockHttp = {
            getToken: vi.fn(() => null),
            setToken: vi.fn(),
            get: vi.fn(),
            post: vi.fn()
        };
        
        userChangeCallback = vi.fn();
        showToastCallback = vi.fn();
        
        auth = new Auth(mockHttp, {
            onUserChange: userChangeCallback,
            onShowToast: showToastCallback
        });
        
        window.localStorage.store = {};
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('构造函数', () => {
        test('应该正确初始化', () => {
            expect(auth.currentUser).toBeNull();
            expect(auth.http).toBe(mockHttp);
        });

        test('应该正确设置回调函数', () => {
            expect(auth.onUserChange).toBe(userChangeCallback);
            expect(auth.onShowToast).toBe(showToastCallback);
        });
    });

    describe('init', () => {
        test('无 token 时应该返回失败', async () => {
            mockHttp.getToken.mockReturnValue(null);
            
            const result = await auth.init();
            
            expect(result.success).toBe(false);
            expect(result.user).toBeNull();
        });

        test('有有效 token 时应该恢复用户会话', async () => {
            const mockUser = { id: 1, email: 'test@example.com' };
            mockHttp.getToken.mockReturnValue('valid-token');
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: { user: mockUser }
            });
            
            const result = await auth.init();
            
            expect(result.success).toBe(true);
            expect(result.user).toEqual(mockUser);
            expect(auth.currentUser).toEqual(mockUser);
            expect(userChangeCallback).toHaveBeenCalledWith(mockUser);
        });

        test('token 无效时应该清除登录状态', async () => {
            mockHttp.getToken.mockReturnValue('invalid-token');
            mockHttp.get.mockRejectedValueOnce(new Error('Unauthorized'));
            
            const result = await auth.init();
            
            expect(result.success).toBe(false);
            expect(mockHttp.setToken).toHaveBeenCalledWith(null);
            expect(auth.currentUser).toBeNull();
        });

        test('应该正确处理 data 直接包含用户信息的情况', async () => {
            const mockUser = { id: 2, email: 'direct@example.com' };
            mockHttp.getToken.mockReturnValue('valid-token');
            mockHttp.get.mockResolvedValueOnce({
                success: true,
                data: mockUser
            });
            
            const result = await auth.init();
            
            expect(result.user).toEqual(mockUser);
        });
    });

    describe('signIn', () => {
        test('应该正确登录用户', async () => {
            const mockUser = { id: 1, email: 'test@example.com' };
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: {
                    accessToken: 'new-token',
                    user: mockUser
                }
            });
            
            const result = await auth.signIn('test@example.com', 'password');
            
            expect(result.success).toBe(true);
            expect(result.user).toEqual(mockUser);
            expect(mockHttp.setToken).toHaveBeenCalledWith('new-token');
            expect(auth.currentUser).toEqual(mockUser);
            expect(userChangeCallback).toHaveBeenCalledWith(mockUser);
            expect(showToastCallback).toHaveBeenCalledWith('✅ 登录成功！');
        });

        test('应该正确处理登录失败', async () => {
            mockHttp.post.mockRejectedValueOnce(new Error('密码错误'));
            
            const result = await auth.signIn('test@example.com', 'wrong');
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('密码错误');
        });

        test('应该正确处理 token 字段名差异', async () => {
            const mockUser = { id: 1, email: 'test@example.com' };
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: {
                    token: 'alt-token',
                    user: mockUser
                }
            });
            
            const result = await auth.signIn('test@example.com', 'password');
            
            expect(mockHttp.setToken).toHaveBeenCalledWith('alt-token');
        });

        test('响应无 data 时应该返回登录失败', async () => {
            mockHttp.post.mockResolvedValueOnce({
                success: false
            });
            
            const result = await auth.signIn('test@example.com', 'password');
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('登录失败');
        });
    });

    describe('signUp', () => {
        test('应该正确注册用户', async () => {
            const mockUser = { id: 2, email: 'new@example.com' };
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: {
                    accessToken: 'register-token',
                    user: mockUser
                }
            });
            
            const result = await auth.signUp('new@example.com', 'password');
            
            expect(result.success).toBe(true);
            expect(result.user).toEqual(mockUser);
            expect(mockHttp.setToken).toHaveBeenCalledWith('register-token');
            expect(showToastCallback).toHaveBeenCalledWith('✅ 注册成功！');
        });

        test('应该正确传递邀请码', async () => {
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: { accessToken: 'token', user: { id: 1 } }
            });
            
            await auth.signUp('new@example.com', 'password', 'INVITE123');
            
            expect(mockHttp.post).toHaveBeenCalledWith('/auth/register', {
                email: 'new@example.com',
                password: 'password',
                referralCode: 'INVITE123'
            });
        });

        test('应该正确处理注册失败', async () => {
            mockHttp.post.mockRejectedValueOnce(new Error('邮箱已存在'));
            
            const result = await auth.signUp('existing@example.com', 'password');
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('邮箱已存在');
        });
    });

    describe('signOut', () => {
        test('应该正确登出用户', async () => {
            auth.currentUser = { id: 1, email: 'test@example.com' };
            mockHttp.post.mockResolvedValueOnce({ success: true });
            
            const result = await auth.signOut();
            
            expect(result.success).toBe(true);
            expect(mockHttp.setToken).toHaveBeenCalledWith(null);
            expect(auth.currentUser).toBeNull();
            expect(userChangeCallback).toHaveBeenCalledWith(null);
            expect(showToastCallback).toHaveBeenCalledWith('👋 已登出');
        });

        test('登出请求失败时仍应清除本地状态', async () => {
            auth.currentUser = { id: 1 };
            mockHttp.post.mockRejectedValueOnce(new Error('Network error'));
            
            const result = await auth.signOut();
            
            expect(result.success).toBe(true);
            expect(mockHttp.setToken).toHaveBeenCalledWith(null);
            expect(auth.currentUser).toBeNull();
        });
    });

    describe('isLoggedIn', () => {
        test('未登录时应该返回 false', () => {
            expect(auth.isLoggedIn()).toBe(false);
        });

        test('已登录时应该返回 true', () => {
            auth.currentUser = { id: 1 };
            expect(auth.isLoggedIn()).toBe(true);
        });
    });

    describe('getUser', () => {
        test('应该返回当前用户', () => {
            const mockUser = { id: 1, email: 'test@example.com' };
            auth.currentUser = mockUser;
            
            expect(auth.getUser()).toEqual(mockUser);
        });

        test('未登录时应该返回 null', () => {
            expect(auth.getUser()).toBeNull();
        });
    });

    describe('回调函数', () => {
        test('无回调时不应报错', async () => {
            auth = new Auth(mockHttp);
            
            const mockUser = { id: 1 };
            mockHttp.post.mockResolvedValueOnce({
                success: true,
                data: { accessToken: 'token', user: mockUser }
            });
            
            await auth.signIn('test@example.com', 'password');
            
            expect(auth.currentUser).toEqual(mockUser);
        });
    });
});
