import { ServiceLocator } from './core/service-locator.js';

class NotificationSystem {
  constructor() {
    this.container = null;
    this.notifications = new Map(); // 存储当前显示的通知
    this.nextId = 1;
    this.init();
  }

  /**
   * 初始化通知系统
   */
  init() {
    // 创建通知容器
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
        
        .notification.success {
          border-left-color: #10b981;
        }
        
        .notification.error {
          border-left-color: #ef4444;
        }
        
        .notification.warning {
          border-left-color: #f59e0b;
        }
        
        .notification.info {
          border-left-color: #3b82f6;
        }
        
        .notification.loading {
          border-left-color: #8b5cf6;
        }
        
        .notification-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 8px;
        }
        
        .notification-title {
          display: flex;
          align-items: center;
          font-weight: 600;
          font-size: 14px;
          color: #1f2937;
        }
        
        .notification-icon {
          margin-right: 8px;
          font-size: 16px;
        }
        
        .notification-close {
          background: none;
          border: none;
          color: #6b7280;
          cursor: pointer;
          font-size: 18px;
          padding: 0;
          width: 20px;
          height: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 4px;
          transition: background-color 0.2s;
        }
        
        .notification-close:hover {
          background-color: #f3f4f6;
          color: #374151;
        }
        
        .notification-message {
          color: #4b5563;
          font-size: 13px;
          line-height: 1.5;
          margin-bottom: 12px;
        }
        
        .notification-actions {
          display: flex;
          gap: 8px;
          justify-content: flex-end;
        }
        
        .notification-btn {
          background: #f3f4f6;
          border: 1px solid #d1d5db;
          border-radius: 4px;
          color: #374151;
          cursor: pointer;
          font-size: 12px;
          padding: 6px 12px;
          transition: all 0.2s;
        }
        
        .notification-btn:hover {
          background: #e5e7eb;
          border-color: #9ca3af;
        }
        
        .notification-btn.primary {
          background: #3b82f6;
          border-color: #3b82f6;
          color: white;
        }
        
        .notification-btn.primary:hover {
          background: #2563eb;
          border-color: #2563eb;
        }
        
        .notification-loading-spinner {
          display: inline-block;
          width: 16px;
          height: 16px;
          border: 2px solid #e5e7eb;
          border-radius: 50%;
          border-top-color: #8b5cf6;
          animation: spin 1s ease-in-out infinite;
        }
        
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        
        .notification-progress {
          background: #f3f4f6;
          border-radius: 4px;
          height: 4px;
          margin-top: 8px;
          overflow: hidden;
        }
        
        .notification-progress-bar {
          background: #3b82f6;
          height: 100%;
          transition: width 0.3s ease;
          width: 0%;
        }
      </style>
    `;
    
    document.body.appendChild(this.container);
  }

  /**
   * 显示通知
   * @param {Object} options - 通知选项
   * @param {string} options.type - 通知类型：success, error, warning, info, loading
   * @param {string} options.title - 通知标题
   * @param {string} options.message - 通知消息
   * @param {number} options.duration - 显示时长（毫秒），0 表示不自动关闭
   * @param {Array} options.actions - 操作按钮数组
   * @param {boolean} options.closable - 是否可关闭
   * @param {Function} options.onClose - 关闭回调
   * @returns {string} 通知ID
   */
  show(options = {}) {
    const {
      type = 'info',
      title = '',
      message = '',
      duration = 5000,
      actions = [],
      closable = true,
      onClose = null
    } = options;

    const id = `notification-${this.nextId++}`;
    
    // 创建通知元素
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.id = id;
    
    // 获取图标
    const icon = this.getIcon(type);
    
    notification.innerHTML = `
      <div class="notification-header">
        <div class="notification-title">
          <span class="notification-icon">${icon}</span>
          ${title}
        </div>
        ${closable ? '<button class="notification-close" aria-label="关闭">×</button>' : ''}
      </div>
      ${message ? `<div class="notification-message">${message}</div>` : ''}
      ${actions.length > 0 ? `
        <div class="notification-actions">
          ${actions.map((action, index) => `
            <button class="notification-btn ${action.primary ? 'primary' : ''}" data-action="${index}">
              ${action.label}
            </button>
          `).join('')}
        </div>
      ` : ''}
    `;
    
    // 绑定事件
    if (closable) {
      const closeBtn = notification.querySelector('.notification-close');
      closeBtn.addEventListener('click', () => this.hide(id));
    }
    
    // 绑定操作按钮事件
    actions.forEach((action, index) => {
      const btn = notification.querySelector(`[data-action="${index}"]`);
      if (btn && action.onClick) {
        btn.addEventListener('click', () => {
          action.onClick();
          if (action.closeOnClick !== false) {
            this.hide(id);
          }
        });
      }
    });
    
    // 添加到容器
    this.container.appendChild(notification);
    this.notifications.set(id, {
      element: notification,
      onClose,
      timer: null
    });
    
    // 触发显示动画
    requestAnimationFrame(() => {
      notification.classList.add('show');
    });
    
    // 设置自动关闭
    if (duration > 0) {
      const timer = setTimeout(() => this.hide(id), duration);
      this.notifications.get(id).timer = timer;
    }
    
    return id;
  }

  /**
   * 隐藏通知
   * @param {string} id - 通知ID
   */
  hide(id) {
    const notification = this.notifications.get(id);
    if (!notification) return;
    
    // 清除定时器
    if (notification.timer) {
      clearTimeout(notification.timer);
    }
    
    // 触发隐藏动画
    notification.element.classList.remove('show');
    
    // 动画完成后移除元素
    setTimeout(() => {
      if (notification.element.parentNode) {
        notification.element.parentNode.removeChild(notification.element);
      }
      
      // 调用关闭回调
      if (notification.onClose) {
        notification.onClose();
      }
      
      this.notifications.delete(id);
    }, 300);
  }

  /**
   * 更新通知内容
   * @param {string} id - 通知ID
   * @param {Object} updates - 更新内容
   */
  update(id, updates = {}) {
    const notification = this.notifications.get(id);
    if (!notification) return;
    
    const element = notification.element;
    
    if (updates.message) {
      const messageEl = element.querySelector('.notification-message');
      if (messageEl) {
        messageEl.textContent = updates.message;
      }
    }
    
    if (updates.progress !== undefined) {
      let progressEl = element.querySelector('.notification-progress');
      if (!progressEl) {
        progressEl = document.createElement('div');
        progressEl.className = 'notification-progress';
        progressEl.innerHTML = '<div class="notification-progress-bar"></div>';
        element.appendChild(progressEl);
      }
      
      const progressBar = progressEl.querySelector('.notification-progress-bar');
      progressBar.style.width = `${Math.max(0, Math.min(100, updates.progress))}%`;
    }
  }

  /**
   * 获取类型对应的图标
   * @param {string} type - 通知类型
   * @returns {string} 图标HTML
   */
  getIcon(type) {
    const icons = {
      success: '✅',
      error: '❌',
      warning: '⚠️',
      info: 'ℹ️',
      loading: '<div class="notification-loading-spinner"></div>'
    };
    
    return icons[type] || icons.info;
  }

  /**
   * 显示成功通知
   * @param {string} message - 消息内容
   * @param {Object} options - 其他选项
   */
  success(message, options = {}) {
    return this.show({
      type: 'success',
      title: '成功',
      message,
      ...options
    });
  }

  /**
   * 显示错误通知
   * @param {string} message - 消息内容
   * @param {Object} options - 其他选项
   */
  error(message, options = {}) {
    return this.show({
      type: 'error',
      title: '错误',
      message,
      duration: 8000, // 错误消息显示更长时间
      ...options
    });
  }

  /**
   * 显示警告通知
   * @param {string} message - 消息内容
   * @param {Object} options - 其他选项
   */
  warning(message, options = {}) {
    return this.show({
      type: 'warning',
      title: '警告',
      message,
      ...options
    });
  }

  /**
   * 显示信息通知
   * @param {string} message - 消息内容
   * @param {Object} options - 其他选项
   */
  info(message, options = {}) {
    return this.show({
      type: 'info',
      title: '提示',
      message,
      ...options
    });
  }

  /**
   * 显示加载通知
   * @param {string} message - 消息内容
   * @param {Object} options - 其他选项
   */
  loading(message, options = {}) {
    return this.show({
      type: 'loading',
      title: '处理中',
      message,
      duration: 0, // 加载通知不自动关闭
      closable: false,
      ...options
    });
  }

  /**
   * 清除所有通知
   */
  clear() {
    const ids = Array.from(this.notifications.keys());
    ids.forEach(id => this.hide(id));
  }

  /**
   * 显示确认对话框（替代原生 confirm）
   * @param {string} message - 确认消息
   * @returns {Promise<boolean>} 用户选择结果
   */
  confirm(message) {
    return new Promise((resolve) => {
      // 创建遮罩层
      const overlay = document.createElement('div');
      overlay.className = 'confirm-overlay';
      overlay.innerHTML = `
        <style>
          .confirm-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 99999;
          }
          .confirm-dialog {
            background: white;
            border-radius: 12px;
            padding: 24px;
            max-width: 400px;
            width: 90%;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
          }
          .confirm-message {
            font-size: 16px;
            color: #1f2937;
            margin-bottom: 24px;
            line-height: 1.5;
          }
          .confirm-buttons {
            display: flex;
            justify-content: flex-end;
            gap: 12px;
          }
          .confirm-btn {
            padding: 10px 20px;
            border-radius: 8px;
            font-size: 14px;
            cursor: pointer;
            border: none;
            transition: all 0.2s;
          }
          .confirm-btn-cancel {
            background: #f3f4f6;
            color: #374151;
          }
          .confirm-btn-cancel:hover {
            background: #e5e7eb;
          }
          .confirm-btn-ok {
            background: #ef4444;
            color: white;
          }
          .confirm-btn-ok:hover {
            background: #dc2626;
          }
        </style>
        <div class="confirm-dialog">
          <div class="confirm-message"></div>
          <div class="confirm-buttons">
            <button class="confirm-btn confirm-btn-cancel">取消</button>
            <button class="confirm-btn confirm-btn-ok">确定</button>
          </div>
        </div>
      `;

      // 绑定按钮事件
      overlay.querySelector('.confirm-message').textContent = message;
      const cancelBtn = overlay.querySelector('.confirm-btn-cancel');
      const okBtn = overlay.querySelector('.confirm-btn-ok');

      const cleanup = () => {
        if (overlay && overlay.parentNode === document.body) {
          document.body.removeChild(overlay);
        }
      };

      cancelBtn.addEventListener('click', () => {
        cleanup();
        resolve(false);
      });

      okBtn.addEventListener('click', () => {
        cleanup();
        resolve(true);
      });

      // 点击遮罩层关闭（相当于取消）
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          cleanup();
          resolve(false);
        }
      });

      // ESC 键关闭（相当于取消）
      const handleEsc = (e) => {
        if (e.key === 'Escape') {
          document.removeEventListener('keydown', handleEsc);
          cleanup();
          resolve(false);
        }
      };
      document.addEventListener('keydown', handleEsc);

      document.body.appendChild(overlay);

      okBtn.focus();
    });
  }
}

const notificationSystem = new NotificationSystem();

ServiceLocator.register('notify', notificationSystem);
ServiceLocator.register('showToast', (message, type = 'info') => notificationSystem[type](message));
ServiceLocator.register('showConfirm', (message) => notificationSystem.confirm(message));

export { NotificationSystem, notificationSystem };
export default NotificationSystem;