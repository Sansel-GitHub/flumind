/**
 * 模块名称：AI 上下文管理器 UI
 * 职责：提供上下文查看、管理和调整功能
 * 
 * 依赖：
 * - AIContextCollector (增强版上下文收集)
 * - httpClient (可选)
 * 
 * 使用方式：
 * import { AIContextManager } from './ai/ai-context-manager.js';
 * const manager = new AIContextManager();
 * manager.show(boardId, cardId);
 * 
 * 注意：此模块目前未集成到应用中，作为备用功能保留
 */

import { AIContextCollector } from './ai-context-collector.js';
import { ServiceLocator } from '../core/service-locator.js';

class AIContextManager {
  constructor(options = {}) {
    this._deps = options;
    this.isVisible = false;
    this.currentBoardId = null;
    this.currentCardId = null;
    this.contextData = null;
    this.contextCollector = null;
    this.httpClient = options.httpClient || null;
    this.container = null;
    this.init();
  }
  
  get app() {
    if (this._deps.app) return this._deps.app;
    return ServiceLocator.has('board') ? ServiceLocator.get('board') : null;
  }

  setHttpClient(httpClient) {
    this.httpClient = httpClient;
    if (this.contextCollector) {
      this.contextCollector.setHttpClient(httpClient);
    }
  }

  init() {
    this.contextCollector = new AIContextCollector({ httpClient: this.httpClient });
    this.createUI();
    this.bindEvents();
  }

  createUI() {
    this.container = document.createElement('div');
    this.container.id = 'ai-context-manager';
    this.container.className = 'ai-context-manager hidden';
    
    this.container.innerHTML = `
      <div class="ai-context-overlay"></div>
      <div class="ai-context-panel">
        <div class="ai-context-header">
          <h3><i class="ri-brain-line"></i> AI 上下文管理</h3>
          <button class="ai-context-close" title="关闭">
            <i class="ri-close-line"></i>
          </button>
        </div>
        
        <div class="ai-context-content">
          <div class="ai-context-tabs">
            <button class="ai-context-tab active" data-tab="current">当前上下文</button>
            <button class="ai-context-tab" data-tab="memory">相关记忆</button>
            <button class="ai-context-tab" data-tab="relationships">节点关系</button>
            <button class="ai-context-tab" data-tab="settings">设置</button>
          </div>
          
          <div class="ai-context-tab-content">
            <div class="ai-context-tab-panel active" data-panel="current">
              <div class="ai-context-section">
                <h4>当前节点</h4>
                <div class="ai-context-current-node">
                  <div class="loading">加载中...</div>
                </div>
              </div>
              
              <div class="ai-context-section">
                <h4>节点链路径</h4>
                <div class="ai-context-node-chain">
                  <div class="loading">加载中...</div>
                </div>
              </div>
              
              <div class="ai-context-section">
                <h4>兄弟节点</h4>
                <div class="ai-context-siblings">
                  <div class="loading">加载中...</div>
                </div>
              </div>
            </div>
            
            <div class="ai-context-tab-panel" data-panel="memory">
              <div class="ai-context-memory-controls">
                <button class="ai-context-refresh-memory">
                  <i class="ri-refresh-line"></i> 刷新记忆
                </button>
                <div class="ai-context-memory-stats">
                  <span class="memory-count">0</span> 条相关记忆
                </div>
              </div>
              <div class="ai-context-memory-list">
                <div class="loading">加载中...</div>
              </div>
            </div>
            
            <div class="ai-context-tab-panel" data-panel="relationships">
              <div class="ai-context-relationships">
                <div class="loading">加载中...</div>
              </div>
            </div>
            
            <div class="ai-context-tab-panel" data-panel="settings">
              <div class="ai-context-settings">
                <div class="ai-context-setting-group">
                  <label>
                    <input type="checkbox" id="enable-memory" checked>
                    启用上下文记忆
                  </label>
                  <p class="setting-desc">自动收集和使用历史上下文信息</p>
                </div>
                
                <div class="ai-context-setting-group">
                  <label>
                    <input type="checkbox" id="include-relationships" checked>
                    包含节点关系
                  </label>
                  <p class="setting-desc">分析并包含父子节点和兄弟节点关系</p>
                </div>
                
                <div class="ai-context-setting-group">
                  <label for="memory-limit">记忆项数量限制</label>
                  <input type="range" id="memory-limit" min="1" max="10" value="5">
                  <span class="range-value">5</span>
                  <p class="setting-desc">每次AI执行时包含的相关记忆数量</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        <div class="ai-context-footer">
          <div class="ai-context-stats">
            <span class="context-length">上下文长度: <span class="length-value">0</span></span>
            <span class="context-quality">质量评分: <span class="quality-value">-</span></span>
          </div>
          <div class="ai-context-actions">
            <button class="ai-context-collect">收集上下文</button>
            <button class="ai-context-preview">预览效果</button>
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(this.container);
    this.addStyles();
  }

  addStyles() {
    if (document.getElementById('ai-context-manager-styles')) return;
    
    const style = document.createElement('style');
    style.id = 'ai-context-manager-styles';
    style.textContent = `
      .ai-context-manager {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: 10000;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: opacity 0.3s ease;
      }
      
      .ai-context-manager.hidden {
        opacity: 0;
        pointer-events: none;
      }
      
      .ai-context-overlay {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.5);
        backdrop-filter: blur(2px);
      }
      
      .ai-context-panel {
        position: relative;
        width: 800px;
        max-width: 90vw;
        height: 600px;
        max-height: 90vh;
        background: white;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      
      .ai-context-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 20px;
        border-bottom: 1px solid #e5e7eb;
        background: #f9fafb;
      }
      
      .ai-context-header h3 {
        margin: 0;
        font-size: 18px;
        font-weight: 600;
        color: #1f2937;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      
      .ai-context-close {
        background: none;
        border: none;
        padding: 8px;
        border-radius: 6px;
        cursor: pointer;
        color: #6b7280;
        transition: all 0.2s;
      }
      
      .ai-context-close:hover {
        background: #e5e7eb;
        color: #374151;
      }
      
      .ai-context-content {
        flex: 1;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      
      .ai-context-tabs {
        display: flex;
        border-bottom: 1px solid #e5e7eb;
        background: #f9fafb;
      }
      
      .ai-context-tab {
        flex: 1;
        padding: 12px 16px;
        border: none;
        background: none;
        cursor: pointer;
        font-size: 14px;
        color: #6b7280;
        transition: all 0.2s;
        border-bottom: 2px solid transparent;
      }
      
      .ai-context-tab:hover {
        color: #374151;
        background: #f3f4f6;
      }
      
      .ai-context-tab.active {
        color: #8b5cf6;
        border-bottom-color: #8b5cf6;
        background: white;
      }
      
      .ai-context-tab-content {
        flex: 1;
        overflow: hidden;
      }
      
      .ai-context-tab-panel {
        height: 100%;
        padding: 20px;
        overflow-y: auto;
        display: none;
      }
      
      .ai-context-tab-panel.active {
        display: block;
      }
      
      .ai-context-section {
        margin-bottom: 24px;
      }
      
      .ai-context-section h4 {
        margin: 0 0 12px 0;
        font-size: 16px;
        font-weight: 600;
        color: #1f2937;
      }
      
      .ai-context-node-item {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 12px;
        margin-bottom: 8px;
      }
      
      .ai-context-node-title {
        font-weight: 600;
        color: #1e293b;
        margin-bottom: 4px;
      }
      
      .ai-context-node-content {
        color: #64748b;
        font-size: 14px;
        line-height: 1.5;
      }
      
      .ai-context-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 16px 20px;
        border-top: 1px solid #e5e7eb;
        background: #f9fafb;
      }
      
      .ai-context-stats {
        display: flex;
        gap: 20px;
        font-size: 14px;
        color: #6b7280;
      }
      
      .ai-context-actions {
        display: flex;
        gap: 12px;
      }
      
      .ai-context-actions button {
        padding: 8px 16px;
        border: 1px solid #d1d5db;
        border-radius: 6px;
        cursor: pointer;
        font-size: 14px;
        transition: all 0.2s;
      }
      
      .ai-context-collect {
        background: #8b5cf6;
        color: white;
        border-color: #8b5cf6;
      }
      
      .ai-context-collect:hover {
        background: #7c3aed;
        border-color: #7c3aed;
      }
      
      .ai-context-preview {
        background: white;
        color: #374151;
      }
      
      .ai-context-preview:hover {
        background: #f3f4f6;
      }
      
      .loading {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 40px;
        color: #9ca3af;
        font-style: italic;
      }
      
      .ai-context-setting-group {
        margin-bottom: 20px;
        padding-bottom: 16px;
        border-bottom: 1px solid #f1f5f9;
      }
      
      .ai-context-setting-group:last-child {
        border-bottom: none;
      }
      
      .ai-context-setting-group label {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 500;
        color: #1e293b;
        margin-bottom: 4px;
        cursor: pointer;
      }
      
      .setting-desc {
        color: #64748b;
        font-size: 13px;
        margin: 4px 0 0 0;
        line-height: 1.4;
      }
      
      .range-value {
        display: inline-block;
        min-width: 30px;
        text-align: center;
        font-weight: 600;
        color: #8b5cf6;
      }
      
      .ai-context-memory-controls {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
      }
      
      .ai-context-refresh-memory {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 12px;
        background: #8b5cf6;
        color: white;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        font-size: 14px;
        transition: background 0.2s;
      }
      
      .ai-context-refresh-memory:hover {
        background: #7c3aed;
      }
      
      .ai-context-memory-stats {
        color: #6b7280;
        font-size: 14px;
      }
      
      .ai-context-memory-item {
        background: #fef7ff;
        border: 1px solid #e9d5ff;
        border-radius: 8px;
        padding: 12px;
        margin-bottom: 8px;
      }
      
      .ai-context-memory-text {
        color: #581c87;
        font-size: 14px;
        line-height: 1.5;
        margin-bottom: 8px;
      }
      
      .ai-context-memory-meta {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 12px;
        color: #a855f7;
      }
      
      .ai-context-similarity {
        background: #8b5cf6;
        color: white;
        padding: 2px 6px;
        border-radius: 4px;
      }
    `;
    document.head.appendChild(style);
  }

  bindEvents() {
    this.container.querySelector('.ai-context-close').addEventListener('click', () => {
      this.hide();
    });
    
    this.container.querySelector('.ai-context-overlay').addEventListener('click', () => {
      this.hide();
    });
    
    this.container.querySelectorAll('.ai-context-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.switchTab(tab.dataset.tab);
      });
    });
    
    this.container.querySelector('.ai-context-refresh-memory').addEventListener('click', () => {
      this.refreshMemory();
    });
    
    this.container.querySelector('.ai-context-collect').addEventListener('click', () => {
      this.collectContext();
    });
    
    this.container.querySelector('.ai-context-preview').addEventListener('click', () => {
      this.previewContext();
    });
    
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isVisible) {
        this.hide();
      }
    });
  }

  async show(boardId, cardId) {
    this.currentBoardId = boardId;
    this.currentCardId = cardId;
    
    this.container.classList.remove('hidden');
    this.isVisible = true;
    
    await this.loadContextData();
  }

  hide() {
    this.container.classList.add('hidden');
    this.isVisible = false;
    this.currentBoardId = null;
    this.currentCardId = null;
    this.contextData = null;
  }

  switchTab(tabName) {
    this.container.querySelectorAll('.ai-context-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    
    this.container.querySelectorAll('.ai-context-tab-panel').forEach(panel => {
      panel.classList.toggle('active', panel.dataset.panel === tabName);
    });
    
    switch (tabName) {
      case 'memory':
        this.loadMemoryData();
        break;
      case 'relationships':
        this.loadRelationshipData();
        break;
    }
  }

  async loadContextData() {
    if (!this.currentBoardId || !this.currentCardId) return;
    
    try {
      const app = this.app;
      if (!app) {
        this.showError('应用实例不可用');
        return;
      }
      
      const board = {
        id: this.currentBoardId,
        cards: app.cards || [],
        connections: app.connections || [],
        data: app.currentBoard?.data || {}
      };
      
      this.contextData = await this.contextCollector.collectAIContext(
        this.currentCardId,
        board,
        {
          includeMemory: true,
          includeAICards: true,
          includeWorkflowContext: true
        }
      );
      
      this.renderCurrentContext();
      this.updateStats();
    } catch (error) {
      console.error('加载上下文数据失败:', error);
      this.showError('加载上下文数据失败');
    }
  }

  renderCurrentContext() {
    if (!this.contextData) return;
    
    this.renderCurrentNode();
    this.renderNodeChain();
    this.renderSiblingNodes();
  }

  renderCurrentNode() {
    const container = this.container.querySelector('.ai-context-current-node');
    const currentNode = this.contextData.currentNode;
    
    if (!currentNode) {
      container.innerHTML = '<div class="no-data">无当前节点数据</div>';
      return;
    }
    
    container.innerHTML = `
      <div class="ai-context-node-item">
        <div class="ai-context-node-title">${currentNode.title || '无标题'}</div>
        <div class="ai-context-node-content">${currentNode.content || '无内容'}</div>
      </div>
    `;
  }

  renderNodeChain() {
    const container = this.container.querySelector('.ai-context-node-chain');
    const nodeChain = this.contextData.nodeChain || [];
    
    if (nodeChain.length === 0) {
      container.innerHTML = '<div class="no-data">无节点链数据</div>';
      return;
    }
    
    container.innerHTML = nodeChain.map((node, index) => `
      <div class="ai-context-node-item">
        <div class="ai-context-node-title">${index + 1}. ${node.title || '无标题'}</div>
        ${node.content ? `<div class="ai-context-node-content">${node.content.substring(0, 100)}${node.content.length > 100 ? '...' : ''}</div>` : ''}
      </div>
    `).join('');
  }

  renderSiblingNodes() {
    const container = this.container.querySelector('.ai-context-siblings');
    const siblingNodes = this.contextData.siblingNodes || [];
    
    if (siblingNodes.length === 0) {
      container.innerHTML = '<div class="no-data">无兄弟节点</div>';
      return;
    }
    
    container.innerHTML = siblingNodes.map(node => `
      <div class="ai-context-node-item">
        <div class="ai-context-node-title">${node.title || '无标题'}</div>
        ${node.content ? `<div class="ai-context-node-content">${node.content.substring(0, 80)}${node.content.length > 80 ? '...' : ''}</div>` : ''}
      </div>
    `).join('');
  }

  loadMemoryData() {
    const container = this.container.querySelector('.ai-context-memory-list');
    const memory = this.contextData?.relatedMemory || [];
    
    if (memory.length === 0) {
      container.innerHTML = '<div class="no-data">无相关记忆</div>';
      return;
    }
    
    container.innerHTML = memory.map(item => `
      <div class="ai-context-memory-item">
        <div class="ai-context-memory-text">${item.text || ''}</div>
        <div class="ai-context-memory-meta">
          <span>${item.type || '未知类型'}</span>
          <span class="ai-context-similarity">${Math.round((item.similarity || 0) * 100)}%</span>
        </div>
      </div>
    `).join('');
    
    this.container.querySelector('.memory-count').textContent = memory.length;
  }

  loadRelationshipData() {
    const container = this.container.querySelector('.ai-context-relationships');
    const analysis = this.contextData?.nodeAnalysis;
    
    if (!analysis) {
      container.innerHTML = '<div class="no-data">无节点关系数据</div>';
      return;
    }
    
    container.innerHTML = `
      <div class="ai-context-section">
        <h4>节点特征</h4>
        <div class="ai-context-node-item">
          <div>深度: ${analysis.depth}</div>
          <div>类型: ${analysis.isRootNode ? '根节点' : analysis.isLeafNode ? '叶子节点' : '中间节点'}</div>
          <div>连接模式: ${analysis.connectionPattern}</div>
        </div>
      </div>
      
      <div class="ai-context-section">
        <h4>父节点 (${analysis.parentCount})</h4>
        ${analysis.parentNodes.map(node => `
          <div class="ai-context-node-item">
            <div class="ai-context-node-title">${node.title}</div>
          </div>
        `).join('') || '<div class="no-data">无父节点</div>'}
      </div>
      
      <div class="ai-context-section">
        <h4>子节点 (${analysis.childCount})</h4>
        ${analysis.childNodes.map(node => `
          <div class="ai-context-node-item">
            <div class="ai-context-node-title">${node.title}</div>
          </div>
        `).join('') || '<div class="no-data">无子节点</div>'}
      </div>
    `;
  }

  async refreshMemory() {
    if (!this.contextData) return;
    
    const btn = this.container.querySelector('.ai-context-refresh-memory');
    btn.disabled = true;
    btn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> 刷新中...';
    
    try {
      await this.loadContextData();
      this.loadMemoryData();
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="ri-refresh-line"></i> 刷新记忆';
    }
  }

  async collectContext() {
    if (!this.currentBoardId) return;
    
    const btn = this.container.querySelector('.ai-context-collect');
    btn.disabled = true;
    btn.textContent = '收集中...';
    
    try {
      await this.loadContextData();
    } finally {
      btn.disabled = false;
      btn.textContent = '收集上下文';
    }
  }

  previewContext() {
    if (!this.contextData) return;
    
    const formattedContext = this.contextCollector.formatContextForAI(this.contextData, {
      includeNodeChain: true,
      includeSiblings: true,
      includeAICards: true,
      includeMemory: true
    });
    
    console.log('AI 上下文预览:\n', formattedContext);
    alert('上下文已输出到控制台');
  }

  updateStats() {
    if (!this.contextData) return;
    
    const lengthValue = this.container.querySelector('.length-value');
    const qualityValue = this.container.querySelector('.quality-value');
    
    if (this.contextData.contextStats) {
      lengthValue.textContent = this.contextData.contextStats.totalLength || 0;
    }
    
    const assessment = this.contextCollector.assessContextQuality(this.contextData);
    qualityValue.textContent = assessment.grade || '-';
    
    if (assessment.grade === 'A') qualityValue.style.color = '#10b981';
    else if (assessment.grade === 'B') qualityValue.style.color = '#3b82f6';
    else if (assessment.grade === 'C') qualityValue.style.color = '#f59e0b';
    else qualityValue.style.color = '#ef4444';
  }

  showError(message) {
    const container = this.container.querySelector('.ai-context-current-node');
    container.innerHTML = `<div class="error">${message}</div>`;
  }

  getContextData() {
    return this.contextData;
  }
}

export { AIContextManager };
