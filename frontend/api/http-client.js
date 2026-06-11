/**
 * 模块名称：HttpClient
 * 职责：HTTP 请求工具，封装 fetch API
 * 依赖：无
 * 
 * 使用方式：
 * const http = new HttpClient('/api');
 * const result = await http.get('/users');
 */

class HttpClient {
    constructor(baseURL) {
        this.baseURL = baseURL;
    }

    getToken() {
        return (window.localStorage || localStorage).getItem('auth_token');
    }

    setToken(token) {
        const storage = window.localStorage || localStorage;
        if (token) {
            storage.setItem('auth_token', token);
        } else {
            storage.removeItem('auth_token');
        }
    }

    async request(method, endpoint, data = null, options = {}) {
        const url = `${this.baseURL}${endpoint}`;
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        const token = this.getToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const config = {
            method,
            headers,
            ...options
        };

        if (data && method !== 'GET') {
            config.body = JSON.stringify(data);
        }

        try {
            const response = await fetch(url, config);
            
            const contentType = response.headers.get('content-type');
            
            if (!contentType || !contentType.includes('application/json')) {
                const text = await response.text();
                console.error(`[HttpClient] 非 JSON 响应 (${response.status}):`, text.substring(0, 200));
                
                if (response.status === 502 || response.status === 504) {
                    throw new Error('AI 请求超时，请稍后重试');
                }
                
                throw new Error(`服务器错误 (${response.status})`);
            }
            
            const result = await response.json();

            if (!response.ok) {
                const errorMessage = typeof result.error === 'string' 
                    ? result.error 
                    : (result.error?.message || `HTTP ${response.status}`);
                throw new Error(errorMessage);
            }

            return result;
        } catch (error) {
            console.error(`[HttpClient] ${method} ${endpoint} 失败:`, error);
            
            if (endpoint.startsWith('/ai/')) {
                throw error;
            }
            
            throw error;
        }
    }

    get(endpoint, options) {
        return this.request('GET', endpoint, null, options);
    }

    post(endpoint, data, options) {
        return this.request('POST', endpoint, data, options);
    }

    put(endpoint, data, options) {
        return this.request('PUT', endpoint, data, options);
    }

    delete(endpoint, options) {
        return this.request('DELETE', endpoint, null, options);
    }
}

export { HttpClient };

console.log('[HttpClient] 模块已加载');
