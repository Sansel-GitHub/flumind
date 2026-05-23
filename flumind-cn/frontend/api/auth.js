/**
 * 模块名称：Auth
 * 职责：用户认证管理（登录、注册、登出、会话恢复）
 * 依赖：HttpClient
 * 
 * 使用方式：
 * const auth = new Auth(httpClient);
 * auth.onUserChange = (user) => { ... };
 * await auth.signIn(email, password);
 */

class Auth {
    constructor(httpClient, options = {}) {
        this.http = httpClient;
        this.currentUser = null;
        
        this.onUserChange = options.onUserChange || null;
        this.onShowToast = options.onShowToast || null;
    }

    async init() {
        const token = this.http.getToken();
        if (token) {
            try {
                const result = await this.http.get('/auth/me');
                if (result.success && result.data) {
                    const userData = result.data.user || result.data;
                    this.currentUser = userData;
                    this._notifyUserChange();
                    return { success: true, user: userData };
                }
            } catch (error) {
                console.log('[Auth] Token 无效，清除登录状态');
                this.http.setToken(null);
                this.currentUser = null;
                this._notifyUserChange();
            }
        }
        return { success: false, user: null };
    }

    async signIn(email, password) {
        try {
            const result = await this.http.post('/auth/login', { email, password });
            
            if (result.success && result.data) {
                const token = result.data.accessToken || result.data.token;
                this.http.setToken(token);
                this.currentUser = result.data.user;
                this._notifyUserChange();
                this._showToast('✅ 登录成功！');
                return { success: true, user: result.data.user };
            }
            return { success: false, error: '登录失败' };
        } catch (error) {
            console.error('[Auth] 登录失败:', error);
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
                this.http.setToken(token);
                this.currentUser = result.data.user;
                this._notifyUserChange();
                this._showToast('✅ 注册成功！');
                return { success: true, user: result.data.user };
            }
            return { success: false, error: '注册失败' };
        } catch (error) {
            console.error('[Auth] 注册失败:', error);
            return { success: false, error: error.message };
        }
    }

    async signOut() {
        try {
            await this.http.post('/auth/logout', {});
        } catch (error) {
            console.log('[Auth] 登出请求失败，但继续清理本地状态');
        }
        
        this.http.setToken(null);
        this.currentUser = null;
        this._notifyUserChange();
        this._showToast('👋 已登出');
        return { success: true };
    }

    isLoggedIn() {
        return this.currentUser !== null;
    }

    getUser() {
        return this.currentUser;
    }

    _notifyUserChange() {
        if (this.onUserChange) {
            this.onUserChange(this.currentUser);
        }
    }

    _showToast(message) {
        if (this.onShowToast) {
            this.onShowToast(message);
        }
    }
}

export { Auth };

console.log('[Auth] 模块已加载');
