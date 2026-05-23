/**
 * AI 功能集成 - 前端
 */

import { ServiceLocator } from './core/service-locator.js';

class AIIntegration {
  constructor(deps = {}) {
    this._deps = deps;
    this.loadingStates = new Map();
    this.retryCallbacks = new Map();
    this.init();
  }
  
  get app() {
    if (this._deps.app) return this._deps.app;
    return ServiceLocator.has('board') ? ServiceLocator.get('board') : null;
  }
  
  get apiManager() {
    if (this._deps.apiManager) return this._deps.apiManager;
    return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
  }
  
  get notify() {
    if (this._deps.notify) return this._deps.notify;
    return ServiceLocator.has('notify') ? ServiceLocator.get('notify') : null;
  }
  
  get httpClient() {
    if (this._deps.httpClient) return this._deps.httpClient;
    return ServiceLocator.has('httpClient') ? ServiceLocator.get('httpClient') : null;
  }

  init() {
    if (!this.notify || !ServiceLocator.has('httpClient')) {
      setTimeout(() => this.init(), 100);
      return;
    }

    console.log('[AI Integration] 初始化完成');
    this.enhanceExistingAIFunctions();
  }

  /**
   * 增强现有的AI功能
   */
  enhanceExistingAIFunctions() {
    // 增强AI生成功能
    this.enhanceAIGeneration();
    
    // 增强AI卡片执行功能
    this.enhanceAICardExecution();
    
    // 增强AI工作流执行功能
    this.enhanceAIWorkflowExecution();
  }

  enhanceAIGeneration() {
    const aiModal = ServiceLocator.has('aiModal') ? ServiceLocator.get('aiModal') : null;
    if (aiModal && aiModal.handleGenerate) {
      const originalHandleGenerate = aiModal.handleGenerate.bind(aiModal);
      
      aiModal.handleGenerate = async () => {
        const prompt = aiModal.input?.value?.trim();
        const scenario = aiModal.scenarioSelect?.value;
        
        if (!prompt) {
          this.notify?.warning('请输入描述内容');
          return;
        }

        const loadingId = this._startLoading('ai-generation', {
          type: 'global',
          message: 'AI 正在生成思维导图...',
          showProgress: true,
          onCancel: () => this.cancelAIGeneration()
        });

        try {
          await originalHandleGenerate();
          this._stopLoading(loadingId);
          this.notify?.success('思维导图生成成功');
        } catch (error) {
          this._stopLoading(loadingId);
          this._handleError(error, { operation: 'ai-generation', prompt, scenario }, () => aiModal.handleGenerate());
        }
      };
    }
  }

  enhanceAICardExecution() {
    ServiceLocator.register('executeAICard', async (cardId, boardId, prompt, context = {}) => {
      const cardElement = document.querySelector(`[data-id="${cardId}"]`);
      
      const loadingId = this._startLoading(cardId, {
        type: 'card',
        message: 'AI 处理中...',
        element: cardElement,
        showProgress: false,
        onCancel: () => this.cancelAICardExecution(cardId)
      });

      this._showCardStatus(cardId, 'executing', 'AI 正在处理...');

      try {
        const result = await this.httpClient.post('/ai/cards/execute', {
          boardId,
          cardId,
          prompt,
          context,
          debug: this._isDebugMode()
        });

        this._stopLoading(loadingId);
        this._showCardStatus(cardId, 'completed', 'AI 处理完成');
        
        return result;

      } catch (error) {
        this._stopLoading(loadingId);
        this._showCardStatus(cardId, 'failed', error.message);
        this._handleError(error, { operation: 'ai-card-execution', cardId, boardId, prompt }, 
          () => ServiceLocator.get('executeAICard')(cardId, boardId, prompt, context));
        throw error;
      }
    });
  }

  enhanceAIWorkflowExecution() {
    ServiceLocator.register('executeAIWorkflow', async (boardId, startCardId = null) => {
      const loadingId = this._startLoading('workflow', {
        type: 'workflow',
        message: '工作流执行中...',
        showProgress: true,
        onCancel: () => this.cancelAIWorkflowExecution(boardId)
      });

      try {
        const result = await this.httpClient.post('/ai/workflow/execute', {
          boardId,
          startCardId
        });

        this._stopLoading(loadingId);
        this.notify?.success('工作流执行完成');
        
        return result;

      } catch (error) {
        this._stopLoading(loadingId);
        this._handleError(error, { operation: 'ai-workflow-execution', boardId, startCardId }, 
          () => ServiceLocator.get('executeAIWorkflow')(boardId, startCardId));
        throw error;
      }
    });
  }

  cancelAIGeneration() {
    console.log('[AI Integration] 取消AI生成');
    this.notify?.info('已取消AI生成');
  }

  cancelAICardExecution(cardId) {
    console.log('[AI Integration] 取消AI卡片执行:', cardId);
    this.notify?.info('已取消AI卡片执行');
  }

  cancelAIWorkflowExecution(boardId) {
    console.log('[AI Integration] 取消AI工作流执行:', boardId);
    this.notify?.info('已取消工作流执行');
  }

  showAIStatus(message, type = 'info') {
    this.notify?.[type](message);
  }

  async batchExecuteAICards(cardIds, boardId) {
    if (!cardIds || cardIds.length === 0) {
      this.notify?.warning('没有选择要执行的AI卡片');
      return;
    }

    const loadingId = this._startLoading('batch-execution', {
      type: 'global',
      message: `批量执行 ${cardIds.length} 个AI卡片...`,
      showProgress: true
    });

    const results = [];
    const errors = [];

    try {
      for (let i = 0; i < cardIds.length; i++) {
        const cardId = cardIds[i];
        const progress = ((i + 1) / cardIds.length) * 100;
        
        this._updateProgress(loadingId, progress, 
          `正在执行第 ${i + 1} 个卡片，共 ${cardIds.length} 个`);

        try {
          const card = this.app?.cards?.find(c => c.id === cardId);
          if (card && card.aiType) {
            const executeAICard = ServiceLocator.get('executeAICard');
            const result = await executeAICard(cardId, boardId, card.content || card.title);
            results.push({ cardId, result });
          }
        } catch (error) {
          errors.push({ cardId, error });
        }

        if (i < cardIds.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      this._stopLoading(loadingId);

      if (errors.length === 0) {
        this.notify?.success(`批量执行完成，成功处理 ${results.length} 个卡片`);
      } else {
        this.notify?.warning(`批量执行完成，成功 ${results.length} 个，失败 ${errors.length} 个`);
      }

      return { results, errors };

    } catch (error) {
      this._stopLoading(loadingId);
      this._handleError(error, { operation: 'batch-ai-execution', cardIds, boardId });
      throw error;
    }
  }

  /**
   * 显示批量执行结果
   */
  showBatchExecutionResults(results, errors) {
    const dialog = document.createElement('div');
    dialog.className = 'batch-results-dialog-overlay';
    dialog.innerHTML = `
      <style>
        .batch-results-dialog-overlay {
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
        
        .batch-results-dialog {
          background: white;
          border-radius: 8px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          max-width: 600px;
          max-height: 80vh;
          overflow-y: auto;
          padding: 24px;
          margin: 20px;
        }
        
        .batch-results-header {
          margin-bottom: 20px;
        }
        
        .batch-results-section {
          margin-bottom: 16px;
        }
        
        .batch-results-section h4 {
          margin: 0 0 8px 0;
          color: #1f2937;
        }
        
        .batch-results-list {
          max-height: 200px;
          overflow-y: auto;
          border: 1px solid #e5e7eb;
          border-radius: 4px;
          padding: 8px;
        }
        
        .batch-result-item {
          padding: 4px 0;
          font-size: 14px;
          color: #4b5563;
        }
        
        .batch-results-close {
          background: #3b82f6;
          border: none;
          border-radius: 4px;
          color: white;
          cursor: pointer;
          font-size: 14px;
          padding: 8px 16px;
          width: 100%;
        }
      </style>
      <div class="batch-results-dialog">
        <div class="batch-results-header">
          <h3>批量执行结果</h3>
        </div>
        
        ${results.length > 0 ? `
          <div class="batch-results-section">
            <h4>✅ 成功 (${results.length})</h4>
            <div class="batch-results-list">
              ${results.map(r => `<div class="batch-result-item">卡片 ${r.cardId}</div>`).join('')}
            </div>
          </div>
        ` : ''}
        
        ${errors.length > 0 ? `
          <div class="batch-results-section">
            <h4>❌ 失败 (${errors.length})</h4>
            <div class="batch-results-list">
              ${errors.map(e => `<div class="batch-result-item">卡片 ${e.cardId}: ${e.error.message}</div>`).join('')}
            </div>
          </div>
        ` : ''}
        
        <button class="batch-results-close">关闭</button>
      </div>
    `;

    // 绑定关闭事件
    const closeBtn = dialog.querySelector('.batch-results-close');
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

  checkAIAvailability() {
    const user = this.apiManager?.currentUser;
    const permissionChecker = ServiceLocator.has('permissionChecker') ? ServiceLocator.get('permissionChecker') : null;
    
    if (permissionChecker && !permissionChecker.canUseAIFeature(user)) {
      this.notify?.warning('请先登录');
      return false;
    }

    return true;
  }

  async getAIUsageStats() {
    try {
      const result = await this.httpClient.get('/ai/stats');
      return result.data;
    } catch (error) {
      console.error('[AI Integration] 获取使用统计失败:', error);
      return null;
    }
  }

  _startLoading(id, options) {
    const aiLoading = ServiceLocator.has('aiLoading') ? ServiceLocator.get('aiLoading') : null;
    if (aiLoading) {
      return aiLoading.startLoading(id, options);
    }
    return null;
  }

  _stopLoading(id) {
    const aiLoading = ServiceLocator.has('aiLoading') ? ServiceLocator.get('aiLoading') : null;
    if (aiLoading) {
      aiLoading.stopLoading(id);
    }
  }

  _updateProgress(id, progress, message) {
    const aiLoading = ServiceLocator.has('aiLoading') ? ServiceLocator.get('aiLoading') : null;
    if (aiLoading) {
      aiLoading.updateProgress(id, progress, message);
    }
  }

  _showCardStatus(cardId, status, message) {
    const aiLoading = ServiceLocator.has('aiLoading') ? ServiceLocator.get('aiLoading') : null;
    if (aiLoading) {
      aiLoading.showCardStatus(cardId, status, message);
    }
  }

  _handleError(error, context, retryCallback) {
    const aiErrorHandler = ServiceLocator.has('aiErrorHandler') ? ServiceLocator.get('aiErrorHandler') : null;
    if (aiErrorHandler) {
      aiErrorHandler.handleError(error, context, retryCallback);
    } else {
      console.error('[AI Integration] Error:', error, context);
    }
  }

  _isDebugMode() {
    if (typeof window === 'undefined') return false;
    return (ServiceLocator.has('isAdmin') ? ServiceLocator.get('isAdmin') : false) || window.location.search.includes('debug=1') || false;
  }
}

const aiIntegration = new AIIntegration();
ServiceLocator.register('aiIntegration', aiIntegration);

export { AIIntegration, aiIntegration };
export default AIIntegration;