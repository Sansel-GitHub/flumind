/**
 * @module ui-notification.js
 * @description 
 *   1. 提供统一的 UI 通知功能
 *   2. 管理 Toast 消息和 Loading 覆盖层
 *   3. 与事件系统集成，支持通过事件触发通知
 * @入口 UINotification 类
 * @核心能力 提供用户友好的通知机制，使渲染层与业务逻辑解耦
 */

class UINotification {
    constructor({ eventBus }) {
        this.eventBus = eventBus;
        this.bindEvents();
    }

    bindEvents() {
        if (this.eventBus) {
            this.eventBus.on('TOAST_SHOW', (data) => this.show(data));
            this.eventBus.on('LOADING_SHOW', (data) => this.showLoadingOverlay(data));
            this.eventBus.on('LOADING_HIDE', () => this.hideLoadingOverlay());
        }
    }

    show(options) {
        const { message, type = 'info', duration = 3000 } = typeof options === 'string' ? { message: options } : options;
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.classList.add('toast-fade-out');
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            }, 300);
        }, duration);
    }

    showLoadingOverlay({ message = '加载中...' } = {}) {
        let loadingOverlay = document.getElementById('loading-overlay');
        
        if (!loadingOverlay) {
            loadingOverlay = document.createElement('div');
            loadingOverlay.id = 'loading-overlay';
            loadingOverlay.className = 'loading-overlay';
            document.body.appendChild(loadingOverlay);
        }
        
        loadingOverlay.innerHTML = `
            <div class="loading-content">
                <div class="loading-spinner"></div>
                <div class="loading-message">${message}</div>
            </div>
        `;
        
        loadingOverlay.style.display = 'flex';
    }

    hideLoadingOverlay() {
        const loadingOverlay = document.getElementById('loading-overlay');
        if (loadingOverlay) {
            loadingOverlay.style.display = 'none';
        }
    }
}

export default UINotification;