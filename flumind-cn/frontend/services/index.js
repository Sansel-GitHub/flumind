/**
 * 模块名称：Services
 * 职责：服务层统一入口 - 提供服务工厂函数
 * 
 * 使用方式：
 * import { createServices } from './services/index.js';
 * 
 * const services = createServices({
 *     apiBaseUrl: 'http://localhost:3000/api',
 *     eventBus
 * });
 * 
 * const user = await services.auth.getCurrentUser();
 */

import { EventBus, Events } from '../core/event-bus.js';
import { AuthService } from './auth.service.js';
import { BoardService } from './board.service.js';
import { AIService } from './ai.service.js';
import { ShareService } from './share.service.js';
import { NotifyService } from './notify.service.js';

export { AuthService } from './auth.service.js';
export { BoardService } from './board.service.js';
export { AIService } from './ai.service.js';
export { ShareService } from './share.service.js';
export { NotifyService } from './notify.service.js';
export { BaseService, CRUDService } from './interfaces.js';

export function createServices(config = {}) {
    const eventBus = config.eventBus || new EventBus();
    
    const http = config.http || createDefaultHttpClient(config);
    
    const notify = new NotifyService({
        eventBus
    });
    
    const auth = new AuthService({
        http,
        eventBus,
        config: { apiBaseUrl: config.apiBaseUrl }
    });
    
    const board = new BoardService({
        http,
        eventBus,
        config: { apiBaseUrl: config.apiBaseUrl },
        getData: config.getBoardData,
        setData: config.setBoardData
    });
    
    const share = new ShareService({
        http,
        eventBus,
        onShowToast: (msg) => notify.success(msg),
        onLoadSharedBoard: config.onLoadSharedBoard,
        getCurrentBoardId: config.getCurrentBoardId
    });
    
    const ai = new AIService({
        http,
        eventBus,
        authService: auth,
        boardService: board,
        apiBaseUrl: config.apiBaseUrl
    });
    
    return {
        eventBus,
        http,
        notify,
        auth,
        board,
        share,
        ai
    };
}

function createDefaultHttpClient(config) {
    const apiBaseUrl = config.apiBaseUrl || '/api';
    const tokenKey = config.tokenKey || 'auth_token';
    
    return {
        async get(path) {
            return request('GET', `${apiBaseUrl}${path}`);
        },
        async post(path, data) {
            return request('POST', `${apiBaseUrl}${path}`, data);
        },
        async put(path, data) {
            return request('PUT', `${apiBaseUrl}${path}`, data);
        },
        async delete(path) {
            return request('DELETE', `${apiBaseUrl}${path}`);
        },
        getToken() {
            return localStorage.getItem(tokenKey);
        },
        setToken(token) {
            if (token) {
                localStorage.setItem(tokenKey, token);
            } else {
                localStorage.removeItem(tokenKey);
            }
        }
    };
}

async function request(method, url, data = null) {
    const token = localStorage.getItem('auth_token');
    
    const options = {
        method,
        headers: {
            'Content-Type': 'application/json'
        }
    };
    
    if (token) {
        options.headers['Authorization'] = `Bearer ${token}`;
    }
    
    if (data) {
        options.body = JSON.stringify(data);
    }
    
    const response = await fetch(url, options);
    const result = await response.json();
    
    return result;
}

console.log('[Services] 模块已加载');
