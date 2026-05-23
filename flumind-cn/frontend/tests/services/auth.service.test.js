/**
 * AuthService 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthService } from '../../services/auth.service.js';
import { Events } from '../../core/event-bus.js';
import { EventBus } from '../../core/event-bus.js';

describe('AuthService', () => {
    let authService;
    let mockHttp;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        
        mockHttp = {
            get: vi.fn(),
            post: vi.fn(),
            put: vi.fn(),
            delete: vi.fn()
        };
        
        localStorage.clear();
        
        authService = new AuthService({
            http: mockHttp,
            eventBus
        });
    });

    afterEach(async () => {
        await authService.destroy();
    });

    describe('基本功能', () => {
        it('应该正确创建实例', () => {
            expect(authService).toBeInstanceOf(AuthService);
            expect(authService.currentUser).toBeNull();
        });

        it('isLoggedIn 应该返回正确状态', () => {
            expect(authService.isLoggedIn()).toBe(false);
            
            authService.currentUser = { id: '1', email: 'test@test.com' };
            expect(authService.isLoggedIn()).toBe(true);
        });

        it('getCurrentUser 应该返回当前用户', () => {
            expect(authService.getCurrentUser()).toBeNull();
            
            authService.currentUser = { id: '1' };
            expect(authService.getCurrentUser()).toEqual({ id: '1' });
        });
    });

    describe('登录', () => {
        it('signIn 应该成功登录', async () => {
            mockHttp.post.mockResolvedValue({
                success: true,
                data: {
                    accessToken: 'test-token',
                    user: { id: '1', email: 'test@test.com' }
                }
            });
            
            const result = await authService.signIn('test@test.com', 'password');
            
            expect(result.success).toBe(true);
            expect(result.user.email).toBe('test@test.com');
            expect(authService.getCurrentUser().email).toBe('test@test.com');
        });

        it('signIn 应该存储 token', async () => {
            mockHttp.post.mockResolvedValue({
                success: true,
                data: {
                    accessToken: 'test-token',
                    user: { id: '1' }
                }
            });
            
            await authService.signIn('test@test.com', 'password');
            
            expect(localStorage.getItem('auth_token')).toBe('test-token');
        });

        it('signIn 应该发布 AUTH_SIGNED_IN 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.AUTH_SIGNED_IN, callback);
            
            mockHttp.post.mockResolvedValue({
                success: true,
                data: {
                    accessToken: 'test-token',
                    user: { id: '1', email: 'test@test.com' }
                }
            });
            
            await authService.signIn('test@test.com', 'password');
            
            expect(callback).toHaveBeenCalledWith({
                user: expect.objectContaining({ email: 'test@test.com' })
            });
        });

        it('signIn 应该处理登录失败', async () => {
            mockHttp.post.mockResolvedValue({
                success: false,
                error: { message: '密码错误' }
            });
            
            const result = await authService.signIn('test@test.com', 'wrong');
            
            expect(result.success).toBe(false);
            expect(authService.isLoggedIn()).toBe(false);
        });

        it('signIn 应该处理网络错误', async () => {
            mockHttp.post.mockRejectedValue(new Error('网络错误'));
            
            const result = await authService.signIn('test@test.com', 'password');
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('网络错误');
        });
    });

    describe('注册', () => {
        it('signUp 应该成功注册', async () => {
            mockHttp.post.mockResolvedValue({
                success: true,
                data: {
                    accessToken: 'test-token',
                    user: { id: '1', email: 'test@test.com' }
                }
            });
            
            const result = await authService.signUp('test@test.com', 'password');
            
            expect(result.success).toBe(true);
            expect(authService.isLoggedIn()).toBe(true);
        });

        it('signUp 应该传递邀请码', async () => {
            mockHttp.post.mockResolvedValue({
                success: true,
                data: {
                    accessToken: 'test-token',
                    user: { id: '1' }
                }
            });
            
            await authService.signUp('test@test.com', 'password', 'INVITE123');
            
            expect(mockHttp.post).toHaveBeenCalledWith('/auth/register', {
                email: 'test@test.com',
                password: 'password',
                referralCode: 'INVITE123'
            });
        });
    });

    describe('登出', () => {
        it('signOut 应该清除用户状态', async () => {
            authService.currentUser = { id: '1' };
            localStorage.setItem('auth_token', 'test-token');
            
            mockHttp.post.mockResolvedValue({ success: true });
            
            await authService.signOut();
            
            expect(authService.getCurrentUser()).toBeNull();
            expect(localStorage.getItem('auth_token')).toBeNull();
        });

        it('signOut 应该发布 AUTH_SIGNED_OUT 事件', async () => {
            const callback = vi.fn();
            eventBus.on(Events.AUTH_SIGNED_OUT, callback);
            
            authService.currentUser = { id: '1' };
            mockHttp.post.mockResolvedValue({ success: true });
            
            await authService.signOut();
            
            expect(callback).toHaveBeenCalled();
        });

        it('signOut 应该在请求失败时仍然清除本地状态', async () => {
            authService.currentUser = { id: '1' };
            localStorage.setItem('auth_token', 'test-token');
            
            mockHttp.post.mockRejectedValue(new Error('网络错误'));
            
            await authService.signOut();
            
            expect(authService.getCurrentUser()).toBeNull();
            expect(localStorage.getItem('auth_token')).toBeNull();
        });
    });

    describe('会话恢复', () => {
        it('init 应该恢复有效会话', async () => {
            localStorage.setItem('auth_token', 'valid-token');
            
            mockHttp.get.mockResolvedValue({
                success: true,
                data: { user: { id: '1', email: 'test@test.com' } }
            });
            
            await authService.init();
            
            expect(authService.getCurrentUser().email).toBe('test@test.com');
        });

        it('init 应该清除无效 token', async () => {
            localStorage.setItem('auth_token', 'invalid-token');
            
            mockHttp.get.mockRejectedValue(new Error('Unauthorized'));
            
            await authService.init();
            
            expect(authService.isLoggedIn()).toBe(false);
            expect(localStorage.getItem('auth_token')).toBeNull();
        });

        it('init 无 token 时应该跳过', async () => {
            await authService.init();
            
            expect(mockHttp.get).not.toHaveBeenCalled();
            expect(authService.isLoggedIn()).toBe(false);
        });
    });

    describe('Token 管理', () => {
        it('getToken 应该返回存储的 token', () => {
            localStorage.setItem('auth_token', 'my-token');
            
            expect(authService.getToken()).toBe('my-token');
        });

        it('应该支持自定义 token 键名', () => {
            const customAuth = new AuthService({
                http: mockHttp,
                eventBus,
                tokenKey: 'custom_token'
            });
            
            localStorage.setItem('custom_token', 'custom-value');
            
            expect(customAuth.getToken()).toBe('custom-value');
        });
    });
});
