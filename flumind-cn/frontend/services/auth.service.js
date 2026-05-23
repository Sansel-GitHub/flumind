/**
 * 模块名称：AuthService
 * 职责：用户认证服务 - 登录、注册、登出、会话管理
 * 
 * 使用方式：
 * import { AuthService } from './services/auth.service.js';
 * 
 * const auth = new AuthService({ http, eventBus });
 * await auth.signIn(email, password);
 * auth.getCurrentUser();
 */

import { BaseService } from './interfaces.js';
import { Events } from '../core/event-bus.js';

export class AuthService extends BaseService {
    constructor(deps = {}) {
        super(deps);
        this.http = deps.http;
        this.currentUser = null;
        this.tokenKey = deps.tokenKey || 'auth_token';
    }

    async init() {
        await super.init();
        await this._restoreSession();
    }

    async _restoreSession() {
        const token = this._getToken();
        if (!token) {
            return null;
        }

        try {
            const result = await this.http.get('/auth/me');
            if (result.success && result.data) {
                const userData = result.data.user || result.data;
                this.currentUser = userData;
                this._emitUserChanged();
                return userData;
            }
        } catch (error) {
            console.log('[AuthService] Token 无效，清除登录状态');
            this._clearToken();
            this.currentUser = null;
            this._emitUserChanged();
        }
        return null;
    }

    async signIn(email, password) {
        try {
            const result = await this.http.post('/auth/login', { email, password });
            
            if (result.success && result.data) {
                const token = result.data.accessToken || result.data.token;
                this._setToken(token);
                this.currentUser = result.data.user;
                this._emitSignedIn(result.data.user);
                return { success: true, user: result.data.user };
            }
            return { success: false, error: '登录失败' };
        } catch (error) {
            console.error('[AuthService] 登录失败:', error);
            return { success: false, error: error.message };
        }
    }

    async signUp(email, password, referralCode = null) {
        try {
            const payload = { email, password };
            if (referralCode) {
                payload.referralCode = referralCode;
            }
            
            const result = await this.http.post('/auth/register', payload);
            
            if (result.success && result.data) {
                const token = result.data.accessToken || result.data.token;
                this._setToken(token);
                this.currentUser = result.data.user;
                this._emitSignedIn(result.data.user);
                return { success: true, user: result.data.user };
            }
            return { success: false, error: '注册失败' };
        } catch (error) {
            console.error('[AuthService] 注册失败:', error);
            return { success: false, error: error.message };
        }
    }

    async signOut() {
        try {
            await this.http.post('/auth/logout', {});
        } catch (error) {
            console.log('[AuthService] 登出请求失败，但继续清理本地状态');
        }
        
        this._clearToken();
        const previousUser = this.currentUser;
        this.currentUser = null;
        this._emitSignedOut(previousUser);
        return { success: true };
    }

    isLoggedIn() {
        return this.currentUser !== null;
    }

    getCurrentUser() {
        return this.currentUser;
    }

    getToken() {
        return this._getToken();
    }

    _getToken() {
        if (typeof localStorage === 'undefined') {
            return null;
        }
        return localStorage.getItem(this.tokenKey);
    }

    _setToken(token) {
        if (typeof localStorage === 'undefined') {
            return;
        }
        if (token) {
            localStorage.setItem(this.tokenKey, token);
        } else {
            localStorage.removeItem(this.tokenKey);
        }
    }

    _clearToken() {
        this._setToken(null);
    }

    _emitSignedIn(user) {
        if (this.eventBus) {
            this.eventBus.emit(Events.AUTH_SIGNED_IN, { user });
            this.eventBus.emit(Events.AUTH_USER_CHANGED, { user, previousUser: null });
        }
    }

    _emitSignedOut(previousUser) {
        if (this.eventBus) {
            this.eventBus.emit(Events.AUTH_SIGNED_OUT, { previousUser });
            this.eventBus.emit(Events.AUTH_USER_CHANGED, { user: null, previousUser });
        }
    }

    _emitUserChanged() {
        if (this.eventBus) {
            this.eventBus.emit(Events.AUTH_USER_CHANGED, { user: this.currentUser });
        }
    }

    async destroy() {
        await super.destroy();
        this.currentUser = null;
    }
}

export default AuthService;

console.log('[AuthService] 模块已加载');
