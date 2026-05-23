/**
 * AI 错误处理器 - 前端
 * 处理 AI 相关的错误，提供用户友好的错误信息和重试机制
 */

import { ServiceLocator } from './core/service-locator.js';

class AIErrorHandler {
  constructor() {
    this.retryAttempts = new Map(); // 记录重试次数
    this.maxRetries = 3; // 最大重试次数
    this.retryDelays = [1000, 3000, 5000]; // 重试延迟（毫秒）
  }

  /**
   * 处理 AI 相关错误
   * @param {Error} error - 错误对象
   * @param {Object} context - 错误上下文
   * @param {Function} retryCallback - 重试回调函数
   * @returns {string} 通知ID
   */
  handleError(error, context = {}, retryCallback = null) {
    console.error('[AI Error Handler] 处理错误:', error, context);

    // 解析错误信息
    const errorInfo = this.parseError(error);
    
    // 记录错误
    this.logError(error, context, errorInfo);
    
    // 显示错误通知
    return this.showErrorNotification(errorInfo, context, retryCallback);
  }

  /**
   * 解析错误信息
   * @param {Error} error - 错误对象
   * @returns {Object} 解析后的错误信息
   */
  parseError(error) {
    // 如果是网络错误响应
    if (error.response) {
      const data = error.response.data || {};
      return {
        code: data.error?.code || 'UNKNOWN_ERROR',
        message: data.error?.message || error.message || '未知错误',
        retryable: data.error?.retryable !== false,
        retryAfter: data.error?.retryAfter || 5,
        statusCode: error.response.status,
        originalError: error
      };
    }

    // 如果是 fetch 错误或其他网络错误
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      return {
        code: 'NETWORK_ERROR',
        message: '网络连接失败，请检查网络设置',
        retryable: true,
        retryAfter: 5,
        statusCode: 0,
        originalError: error
      };
    }

    // 如果是超时错误
    if (error.name === 'TimeoutError' || error.message.includes('timeout')) {
      return {
        code: 'TIMEOUT_ERROR',
        message: '请求超时，请稍后重试',
        retryable: true,
        retryAfter: 10,
        statusCode: 408,
        originalError: error
      };
    }

    // 解析 JSON 错误信息（来自后端）
    try {
      if (typeof error === 'string') {
        const parsed = JSON.parse(error);
        if (parsed.error) {
          return {
            code: parsed.error.code || 'UNKNOWN_ERROR',
            message: parsed.error.message || '未知错误',
            retryable: parsed.error.retryable !== false,
            retryAfter: parsed.error.retryAfter || 5,
            statusCode: parsed.statusCode || 500,
            originalError: error
          };
        }
      }
    } catch (e) {
      // JSON 解析失败，继续使用默认处理
    }

    // 默认错误处理
    return {
      code: 'UNKNOWN_ERROR',
      message: error.message || '发生未知错误，请重试',
      retryable: true,
      retryAfter: 5,
      statusCode: 500,
      originalError: error
    };
  }

  /**
   * 记录错误日志
   * @param {Error} error - 原始错误
   * @param {Object} context - 错误上下文
   * @param {Object} errorInfo - 解析后的错误信息
   */
  logError(error, context, errorInfo) {
    const logData = {
      timestamp: new Date().toISOString(),
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack
      },
      context,
      errorInfo,
      userAgent: navigator.userAgent,
      url: window.location.href
    };

    const httpClient = ServiceLocator.has('httpClient') ? ServiceLocator.get('httpClient') : null;
    if (httpClient) {
      httpClient.post('/logs/frontend-error', logData).catch(e => {
        console.warn('[AI Error Handler] 发送错误日志失败:', e);
      });
    }

    // 本地存储错误日志（用于调试）
    try {
      const logs = JSON.parse(localStorage.getItem('ai_error_logs') || '[]');
      logs.push(logData);
      // 只保留最近50条日志
      if (logs.length > 50) {
        logs.splice(0, logs.length - 50);
      }
      localStorage.setItem('ai_error_logs', JSON.stringify(logs));
    } catch (e) {
      console.warn('[AI Error Handler] 保存本地错误日志失败:', e);
    }
  }

  /**
   * 显示错误通知
   * @param {Object} errorInfo - 错误信息
   * @param {Object} context - 错误上下文
   * @param {Function} retryCallback - 重试回调
   * @returns {string} 通知ID
   */
  showErrorNotification(errorInfo, context, retryCallback) {
    const { code, message, retryable, retryAfter } = errorInfo;
    
    // 获取用户友好的错误消息
    const userMessage = this.getUserFriendlyMessage(code, message);
    
    // 构建操作按钮
    const actions = [];
    
    // 如果可重试且有重试回调
    if (retryable && retryCallback) {
      const retryKey = this.getRetryKey(context);
      const currentAttempts = this.retryAttempts.get(retryKey) || 0;
      
      if (currentAttempts < this.maxRetries) {
        actions.push({
          label: `重试 (${currentAttempts + 1}/${this.maxRetries})`,
          primary: true,
          onClick: () => this.handleRetry(retryKey, retryCallback, retryAfter)
        });
      }
    }

    // 添加帮助按钮（针对特定错误类型）
    if (this.hasHelpInfo(code)) {
      actions.push({
        label: '查看帮助',
        onClick: () => this.showHelpInfo(code)
      });
    }

    const notify = ServiceLocator.has('notify') ? ServiceLocator.get('notify') : null;
    if (notify) {
      return notify.error(userMessage, {
        title: this.getErrorTitle(code),
        actions,
        duration: retryable ? 10000 : 8000,
        closable: true
      });
    }
    return null;
  }

  async handleRetry(retryKey, retryCallback, retryAfter) {
    const currentAttempts = this.retryAttempts.get(retryKey) || 0;
    const newAttempts = currentAttempts + 1;
    
    this.retryAttempts.set(retryKey, newAttempts);
    
    const notify = ServiceLocator.has('notify') ? ServiceLocator.get('notify') : null;
    let loadingId = null;
    if (notify) {
      loadingId = notify.loading(`正在重试... (${newAttempts}/${this.maxRetries})`);
    }
    
    try {
      const delay = this.retryDelays[newAttempts - 1] || retryAfter * 1000;
      await this.sleep(delay);
      
      await retryCallback();
      
      this.retryAttempts.delete(retryKey);
      
      if (notify) {
        notify.hide(loadingId);
        notify.success('操作成功完成');
      }
      
    } catch (error) {
      if (notify) {
        notify.hide(loadingId);
      }
      
      if (newAttempts >= this.maxRetries) {
        this.retryAttempts.delete(retryKey);
        if (notify) {
          notify.error('重试次数已达上限，请稍后再试或联系技术支持', {
            title: '重试失败',
            duration: 10000
          });
        }
      } else {
        this.handleError(error, { retryKey }, retryCallback);
      }
    }
  }

  /**
   * 获取重试键
   * @param {Object} context - 上下文
   * @returns {string} 重试键
   */
  getRetryKey(context) {
    const { cardId, boardId, operation } = context;
    return `${operation || 'unknown'}_${boardId || 'unknown'}_${cardId || 'unknown'}`;
  }

  /**
   * 获取用户友好的错误消息
   * @param {string} code - 错误代码
   * @param {string} originalMessage - 原始错误消息
   * @returns {string} 用户友好的消息
   */
  getUserFriendlyMessage(code, originalMessage) {
    const messageMap = {
      'DIFY_AUTH_ERROR': 'AI 服务认证失败，请联系管理员检查配置',
      'DIFY_RATE_LIMIT': 'AI 服务请求过于频繁，请稍后重试',
      'DIFY_SERVER_ERROR': 'AI 服务暂时不可用，请稍后重试',
      'AI_REQUEST_TIMEOUT': 'AI 请求超时，请稍后重试',
      'AI_SERVICE_UNAVAILABLE': 'AI 服务暂时不可用，请稍后重试',
      'NETWORK_ERROR': '网络连接失败，请检查网络设置',
      'TIMEOUT_ERROR': '请求超时，请稍后重试',
      'AI_CARD_EXECUTION_ERROR': 'AI 卡片执行失败，请检查卡片配置',
      'WORKFLOW_EXECUTION_ERROR': '工作流执行失败，请检查工作流配置',
      'AI_RESPONSE_FORMAT_ERROR': 'AI 服务返回格式错误，请重试'
    };

    return messageMap[code] || originalMessage || '发生未知错误，请重试';
  }

  /**
   * 获取错误标题
   * @param {string} code - 错误代码
   * @returns {string} 错误标题
   */
  getErrorTitle(code) {
    const titleMap = {
      'DIFY_AUTH_ERROR': 'AI 服务认证错误',
      'DIFY_RATE_LIMIT': 'AI 服务限流',
      'DIFY_SERVER_ERROR': 'AI 服务错误',
      'AI_REQUEST_TIMEOUT': 'AI 请求超时',
      'AI_SERVICE_UNAVAILABLE': 'AI 服务不可用',
      'NETWORK_ERROR': '网络错误',
      'TIMEOUT_ERROR': '请求超时',
      'AI_CARD_EXECUTION_ERROR': 'AI 卡片执行错误',
      'WORKFLOW_EXECUTION_ERROR': '工作流执行错误',
      'AI_RESPONSE_FORMAT_ERROR': 'AI 响应格式错误'
    };

    return titleMap[code] || 'AI 功能错误';
  }

  /**
   * 检查是否有帮助信息
   * @param {string} code - 错误代码
   * @returns {boolean} 是否有帮助信息
   */
  hasHelpInfo(code) {
    const helpCodes = [
      'DIFY_AUTH_ERROR',
      'DIFY_RATE_LIMIT',
      'AI_CARD_EXECUTION_ERROR',
      'WORKFLOW_EXECUTION_ERROR'
    ];
    return helpCodes.includes(code);
  }

  /**
   * 显示帮助信息
   * @param {string} code - 错误代码
   */
  showHelpInfo(code) {
    const helpMap = {
      'DIFY_AUTH_ERROR': {
        title: 'AI 服务认证错误',
        content: `
          <p>这个错误通常表示 AI 服务的认证配置有问题。</p>
          <p><strong>可能的原因：</strong></p>
          <ul>
            <li>API 密钥已过期或无效</li>
            <li>服务器配置错误</li>
            <li>网络连接问题</li>
          </ul>
          <p><strong>解决方案：</strong></p>
          <ul>
            <li>联系管理员检查 AI 服务配置</li>
            <li>稍后重试</li>
          </ul>
        `
      },
      'DIFY_RATE_LIMIT': {
        title: 'AI 服务限流',
        content: `
          <p>AI 服务请求过于频繁，触发了限流保护。</p>
          <p><strong>解决方案：</strong></p>
          <ul>
            <li>等待 1-2 分钟后重试</li>
            <li>减少同时进行的 AI 操作</li>
            <li>分批处理大量 AI 请求</li>
          </ul>
        `
      },
      'AI_CARD_EXECUTION_ERROR': {
        title: 'AI 卡片执行错误',
        content: `
          <p>AI 卡片执行过程中发生错误。</p>
          <p><strong>可能的原因：</strong></p>
          <ul>
            <li>卡片内容格式不正确</li>
            <li>AI 服务暂时不可用</li>
            <li>网络连接问题</li>
          </ul>
          <p><strong>解决方案：</strong></p>
          <ul>
            <li>检查卡片内容是否完整</li>
            <li>稍后重试</li>
            <li>联系技术支持</li>
          </ul>
        `
      },
      'WORKFLOW_EXECUTION_ERROR': {
        title: '工作流执行错误',
        content: `
          <p>AI 工作流执行过程中发生错误。</p>
          <p><strong>可能的原因：</strong></p>
          <ul>
            <li>工作流配置有误</li>
            <li>卡片之间的连接关系错误</li>
            <li>某个卡片执行失败</li>
          </ul>
          <p><strong>解决方案：</strong></p>
          <ul>
            <li>检查工作流的连接关系</li>
            <li>确保所有卡片配置正确</li>
            <li>尝试单独执行失败的卡片</li>
          </ul>
        `
      }
    };

    const helpInfo = helpMap[code];
    if (helpInfo) {
      // 创建帮助对话框
      this.showHelpDialog(helpInfo.title, helpInfo.content);
    }
  }

  /**
   * 显示帮助对话框
   * @param {string} title - 标题
   * @param {string} content - 内容
   */
  showHelpDialog(title, content) {
    // 创建模态对话框
    const dialog = document.createElement('div');
    dialog.className = 'ai-help-dialog-overlay';
    dialog.innerHTML = `
      <style>
        .ai-help-dialog-overlay {
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0, 0, 0, 0.5);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 10001;
        }
        
        .ai-help-dialog {
          background: white;
          border-radius: 8px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          max-width: 500px;
          max-height: 80vh;
          overflow-y: auto;
          padding: 24px;
          margin: 20px;
        }
        
        .ai-help-dialog h3 {
          margin: 0 0 16px 0;
          color: #1f2937;
          font-size: 18px;
          font-weight: 600;
        }
        
        .ai-help-dialog p {
          color: #4b5563;
          line-height: 1.6;
          margin: 0 0 12px 0;
        }
        
        .ai-help-dialog ul {
          color: #4b5563;
          line-height: 1.6;
          margin: 0 0 12px 0;
          padding-left: 20px;
        }
        
        .ai-help-dialog li {
          margin-bottom: 4px;
        }
        
        .ai-help-dialog-close {
          background: #3b82f6;
          border: none;
          border-radius: 4px;
          color: white;
          cursor: pointer;
          font-size: 14px;
          margin-top: 16px;
          padding: 8px 16px;
          width: 100%;
        }
        
        .ai-help-dialog-close:hover {
          background: #2563eb;
        }
      </style>
      <div class="ai-help-dialog">
        <h3>${title}</h3>
        <div>${content}</div>
        <button class="ai-help-dialog-close">关闭</button>
      </div>
    `;

    // 绑定关闭事件
    const closeBtn = dialog.querySelector('.ai-help-dialog-close');
    const closeDialog = () => {
      document.body.removeChild(dialog);
    };

    closeBtn.addEventListener('click', closeDialog);
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        closeDialog();
      }
    });

    // 显示对话框
    document.body.appendChild(dialog);
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  clearRetryAttempts(retryKey = null) {
    if (retryKey) {
      this.retryAttempts.delete(retryKey);
    } else {
      this.retryAttempts.clear();
    }
  }
}

const aiErrorHandler = new AIErrorHandler();
ServiceLocator.register('aiErrorHandler', aiErrorHandler);

export { AIErrorHandler, aiErrorHandler };
export default AIErrorHandler;