/**
 * 模块名称：NotifyService
 * 职责：通知服务层 - 封装 Toast 提示、通知管理
 * 依赖：EventBus
 */

import { Events } from '../core/event-bus.js';

export class NotifyService {
    constructor(config = {}) {
        this.eventBus = config.eventBus;
        this.container = null;
        this.notifications = new Map();
        this.nextId = 1;
        this.init();
    }

    init() {
        this.container = document.createElement('div');
        this.container.id = 'notification-container';
        this.container.className = 'notification-container';
        this.container.innerHTML = `
            <style>
                .notification-container {
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    z-index: 10000;
                    pointer-events: none;
                    max-width: 400px;
                }
                
                .notification {
                    background: white;
                    border-radius: 8px;
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
                    margin-bottom: 12px;
                    padding: 16px;
                    pointer-events: auto;
                    transform: translateX(100%);
                    transition: all 0.3s ease;
                    border-left: 4px solid #e5e7eb;
                    max-width: 100%;
                    word-wrap: break-word;
                }
                
                .notification.show {
                    transform: translateX(0);
                }
                
                .notification.success { border-left-color: #10b981; }
                .notification.error { border-left-color: #ef4444; }
                .notification.warning { border-left-color: #f59e0b; }
                .notification.info { border-left-color: #3b82f6; }
            </style>
        `;
        
        if (typeof document !== 'undefined') {
            document.body.appendChild(this.container);
        }
    }

    success(message, duration = 3000) {
        return this.show(message, 'success', duration);
    }

    error(message, duration = 5000) {
        return this.show(message, 'error', duration);
    }

    warning(message, duration = 4000) {
        return this.show(message, 'warning', duration);
    }

    info(message, duration = 3000) {
        return this.show(message, 'info', duration);
    }

    show(message, type = 'info', duration = 3000) {
        const id = this.nextId++;
        const notification = this._createNotification(id, message, type);
        
        this.container.appendChild(notification);
        this.notifications.set(id, notification);
        
        requestAnimationFrame(() => {
            notification.classList.add('show');
        });
        
        if (duration > 0) {
            setTimeout(() => this.dismiss(id), duration);
        }
        
        if (this.eventBus) {
            this.eventBus.emit(Events.NOTIFICATION_SHOWN, { id, message, type });
        }
        
        return id;
    }

    dismiss(id) {
        const notification = this.notifications.get(id);
        if (notification) {
            notification.classList.remove('show');
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
                this.notifications.delete(id);
            }, 300);
        }
    }

    dismissAll() {
        this.notifications.forEach((_, id) => this.dismiss(id));
    }

    _createNotification(id, message, type) {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.dataset.id = id;
        
        const icon = this._getIcon(type);
        
        notification.innerHTML = `
            <div style="display: flex; align-items: flex-start; gap: 12px;">
                <span style="font-size: 18px;">${icon}</span>
                <span style="flex: 1; color: #374151; font-size: 14px;">${this._escapeHtml(message)}</span>
                <button style="background: none; border: none; cursor: pointer; color: #9ca3af; font-size: 18px; padding: 0;" onclick="window.notifyService?.dismiss(${id})">×</button>
            </div>
        `;
        
        return notification;
    }

    _getIcon(type) {
        const icons = {
            success: '✅',
            error: '❌',
            warning: '⚠️',
            info: 'ℹ️'
        };
        return icons[type] || icons.info;
    }

    _escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

export default NotifyService;
