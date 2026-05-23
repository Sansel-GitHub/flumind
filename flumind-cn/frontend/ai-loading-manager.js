/**
 * AI 加载状态管理器
 * 管理 AI 卡片和工作流的加载状态，提供视觉反馈
 */

import { ServiceLocator } from './core/service-locator.js';

class AILoadingManager {
  constructor() {
    this.loadingStates = new Map(); // 存储加载状态
    this.loadingOverlays = new Map(); // 存储加载遮罩元素
    this.progressBars = new Map(); // 存储进度条
    this.init();
  }

  /**
   * 初始化加载管理器
   */
  init() {
    // 添加样式
    this.addStyles();
  }

  /**
   * 添加样式
   */
  addStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .ai-loading-overlay {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(255, 255, 255, 0.9);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        border-radius: 8px;
        backdrop-filter: blur(2px);
      }
      
      .ai-loading-spinner {
        width: 32px;
        height: 32px;
        border: 3px solid #e5e7eb;
        border-radius: 50%;
        border-top-color: #8b5cf6;
        animation: ai-spin 1s ease-in-out infinite;
        margin-bottom: 12px;
      }
      
      .ai-loading-text {
        color: #6b7280;
        font-size: 14px;
        font-weight: 500;
        text-align: center;
        margin-bottom: 8px;
      }
      
      .ai-loading-progress {
        width: 120px;
        height: 4px;
        background: #e5e7eb;
        border-radius: 2px;
        overflow: hidden;
        margin-bottom: 8px;
      }
      
      .ai-loading-progress-bar {
        height: 100%;
        background: linear-gradient(90deg, #8b5cf6, #a855f7);
        border-radius: 2px;
        transition: width 0.3s ease;
        width: 0%;
      }
      
      .ai-loading-cancel {
        background: #f3f4f6;
        border: 1px solid #d1d5db;
        border-radius: 4px;
        color: #6b7280;
        cursor: pointer;
        font-size: 12px;
        padding: 4px 8px;
        transition: all 0.2s;
      }
      
      .ai-loading-cancel:hover {
        background: #e5e7eb;
        border-color: #9ca3af;
        color: #374151;
      }
      
      @keyframes ai-spin {
        to { transform: rotate(360deg); }
      }
      
      .ai-card-loading {
        position: relative;
        opacity: 0.8;
      }
      
      .ai-card-loading::after {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: linear-gradient(90deg, transparent, rgba(139, 92, 246, 0.1), transparent);
        animation: ai-shimmer 2s infinite;
        pointer-events: none;
      }
      
      @keyframes ai-shimmer {
        0% { transform: translateX(-100%); }
        100% { transform: translateX(100%); }
      }
      
      .ai-workflow-loading {
        border: 2px dashed #8b5cf6;
        animation: ai-pulse 2s infinite;
      }
      
      @keyframes ai-pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.6; }
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * 开始加载状态
   * @param {string} id - 唯一标识符（卡片ID或工作流ID）
   * @param {Object} options - 加载选项
   * @param {string} options.type - 加载类型：'card', 'workflow', 'global'
   * @param {string} options.message - 加载消息
   * @param {HTMLElement} options.element - 目标元素
   * @param {boolean} options.showProgress - 是否显示进度条
   * @param {Function} options.onCancel - 取消回调
   * @returns {string} 加载状态ID
   */
  startLoading(id, options = {}) {
    const {
      type = 'card',
      message = 'AI 处理中...',
      element = null,
      showProgress = false,
      onCancel = null
    } = options;

    // 如果已经在加载中，先停止之前的加载
    if (this.loadingStates.has(id)) {
      this.stopLoading(id);
    }

    // 记录加载状态
    const loadingState = {
      id,
      type,
      message,
      element,
      showProgress,
      onCancel,
      startTime: Date.now(),
      progress: 0
    };
    this.loadingStates.set(id, loadingState);

    // 根据类型显示不同的加载效果
    switch (type) {
      case 'card':
        this.showCardLoading(loadingState);
        break;
      case 'workflow':
        this.showWorkflowLoading(loadingState);
        break;
      case 'global':
        this.showGlobalLoading(loadingState);
        break;
    }

    return id;
  }

  /**
   * 显示卡片加载状态
   * @param {Object} loadingState - 加载状态
   */
  showCardLoading(loadingState) {
    const { id, message, element, showProgress, onCancel } = loadingState;

    if (!element) {
      console.warn('[AI Loading] 卡片元素不存在:', id);
      return;
    }

    // 添加加载样式类
    element.classList.add('ai-card-loading');

    // 创建加载遮罩
    const overlay = document.createElement('div');
    overlay.className = 'ai-loading-overlay';
    overlay.innerHTML = `
      <div class="ai-loading-spinner"></div>
      <div class="ai-loading-text">${message}</div>
      ${showProgress ? '<div class="ai-loading-progress"><div class="ai-loading-progress-bar"></div></div>' : ''}
      ${onCancel ? '<button class="ai-loading-cancel">取消</button>' : ''}
    `;

    // 绑定取消事件
    if (onCancel) {
      const cancelBtn = overlay.querySelector('.ai-loading-cancel');
      cancelBtn.addEventListener('click', () => {
        onCancel();
        this.stopLoading(id);
      });
    }

    // 添加到卡片元素
    element.style.position = 'relative';
    element.appendChild(overlay);
    this.loadingOverlays.set(id, overlay);

    // 如果显示进度条，记录进度条元素
    if (showProgress) {
      const progressBar = overlay.querySelector('.ai-loading-progress-bar');
      this.progressBars.set(id, progressBar);
    }
  }

  showWorkflowLoading(loadingState) {
    const { id, message } = loadingState;
    const notify = ServiceLocator.has('notify') ? ServiceLocator.get('notify') : null;

    let notificationId = null;
    if (notify) {
      notificationId = notify.loading(message, {
        title: '工作流执行中',
        closable: false
      });
    }

    loadingState.notificationId = notificationId;

    const aiCards = document.querySelectorAll('[data-ai-type]');
    aiCards.forEach(card => {
      card.classList.add('ai-workflow-loading');
    });
  }

  showGlobalLoading(loadingState) {
    const { id, message, showProgress, onCancel } = loadingState;
    const notify = ServiceLocator.has('notify') ? ServiceLocator.get('notify') : null;

    let notificationId = null;
    if (notify) {
      notificationId = notify.loading(message, {
        title: 'AI 处理中',
        closable: !!onCancel,
        onClose: onCancel
      });
    }

    loadingState.notificationId = notificationId;
  }

  updateProgress(id, progress, message = null) {
    const loadingState = this.loadingStates.get(id);
    if (!loadingState) return;

    loadingState.progress = Math.max(0, Math.min(100, progress));

    if (message) {
      loadingState.message = message;
    }

    const overlay = this.loadingOverlays.get(id);
    if (overlay) {
      const textEl = overlay.querySelector('.ai-loading-text');
      if (textEl && message) {
        textEl.textContent = message;
      }

      const progressBar = this.progressBars.get(id);
      if (progressBar) {
        progressBar.style.width = `${loadingState.progress}%`;
      }
    }

    if (loadingState.notificationId) {
      const notify = ServiceLocator.has('notify') ? ServiceLocator.get('notify') : null;
      if (notify) {
        notify.update(loadingState.notificationId, {
          progress: loadingState.progress,
          message: message || loadingState.message
        });
      }
    }
  }

  stopLoading(id) {
    const loadingState = this.loadingStates.get(id);
    if (!loadingState) return;

    const { type, element, notificationId } = loadingState;

    const overlay = this.loadingOverlays.get(id);
    if (overlay && overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }

    if (element) {
      element.classList.remove('ai-card-loading');
    }

    if (type === 'workflow') {
      const aiCards = document.querySelectorAll('[data-ai-type]');
      aiCards.forEach(card => {
        card.classList.remove('ai-workflow-loading');
      });
    }

    if (notificationId) {
      const notify = ServiceLocator.has('notify') ? ServiceLocator.get('notify') : null;
      if (notify) {
        notify.hide(notificationId);
      }
    }

    // 清理记录
    this.loadingStates.delete(id);
    this.loadingOverlays.delete(id);
    this.progressBars.delete(id);
  }

  /**
   * 检查是否正在加载
   * @param {string} id - 加载状态ID
   * @returns {boolean} 是否正在加载
   */
  isLoading(id) {
    return this.loadingStates.has(id);
  }

  /**
   * 获取加载状态
   * @param {string} id - 加载状态ID
   * @returns {Object|null} 加载状态对象
   */
  getLoadingState(id) {
    return this.loadingStates.get(id) || null;
  }

  /**
   * 获取所有加载状态
   * @returns {Array} 加载状态数组
   */
  getAllLoadingStates() {
    return Array.from(this.loadingStates.values());
  }

  /**
   * 停止所有加载状态
   */
  stopAllLoading() {
    const ids = Array.from(this.loadingStates.keys());
    ids.forEach(id => this.stopLoading(id));
  }

  /**
   * 显示AI卡片执行状态
   * @param {string} cardId - 卡片ID
   * @param {string} status - 状态：'executing', 'completed', 'failed'
   * @param {string} message - 状态消息
   */
  showCardStatus(cardId, status, message = '') {
    const cardElement = document.querySelector(`[data-id="${cardId}"]`);
    if (!cardElement) return;

    // 移除之前的状态类
    cardElement.classList.remove('ai-card-executing', 'ai-card-completed', 'ai-card-failed');

    // 添加新的状态类
    cardElement.classList.add(`ai-card-${status}`);

    // 显示状态指示器
    let statusIndicator = cardElement.querySelector('.ai-status-indicator');
    if (!statusIndicator) {
      statusIndicator = document.createElement('div');
      statusIndicator.className = 'ai-status-indicator';
      cardElement.appendChild(statusIndicator);
    }

    // 更新状态指示器内容
    const statusConfig = {
      executing: { icon: '⚡', color: '#8b5cf6', text: '执行中' },
      completed: { icon: '✅', color: '#10b981', text: '已完成' },
      failed: { icon: '❌', color: '#ef4444', text: '执行失败' }
    };

    const config = statusConfig[status] || statusConfig.executing;
    statusIndicator.innerHTML = `
      <span style="color: ${config.color}; font-size: 12px;">
        ${config.icon} ${config.text}
      </span>
    `;

    // 如果有消息，显示工具提示
    if (message) {
      statusIndicator.title = message;
    }

    if (status !== 'failed') {
      setTimeout(() => {
        if (statusIndicator && statusIndicator.parentNode) {
          statusIndicator.parentNode.removeChild(statusIndicator);
        }
        cardElement.classList.remove(`ai-card-${status}`);
      }, 3000);
    }
  }
}

const aiLoadingManager = new AILoadingManager();
ServiceLocator.register('aiLoading', aiLoadingManager);

export { AILoadingManager, aiLoadingManager };
export default AILoadingManager;