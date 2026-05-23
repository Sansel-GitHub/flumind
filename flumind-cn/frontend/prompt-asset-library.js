/**
 * 提示词资产库 - 前端模块
 */

import { ServiceLocator } from './core/service-locator.js';

class AssetDialog {
  constructor(deps = {}) {
    this._deps = deps;
    this.overlay = null;
    this.mode = 'create';
    this.currentCard = null;
    this.currentAsset = null;
    this.tags = [];
    this._createDOM();
  }
  
  get apiManager() {
    if (this._deps.apiManager) return this._deps.apiManager;
    return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
  }
  
  get board() {
    if (this._deps.board) return this._deps.board;
    return ServiceLocator.has('board') ? ServiceLocator.get('board') : null;
  }
  
  get httpClient() {
    if (this._deps.httpClient) return this._deps.httpClient;
    return ServiceLocator.has('httpClient') ? ServiceLocator.get('httpClient') : null;
  }
  
  get notificationSystem() {
    if (this._deps.notificationSystem) return this._deps.notificationSystem;
    return ServiceLocator.has('showToast') ? {
      success: (msg) => ServiceLocator.get('showToast')(msg, 'success'),
      error: (msg) => ServiceLocator.get('showToast')(msg, 'error'),
      warning: (msg) => ServiceLocator.get('showToast')(msg, 'warning'),
      info: (msg) => ServiceLocator.get('showToast')(msg, 'info')
    } : null;
  }

  _createDOM() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'asset-dialog-overlay';
    this.overlay.style.display = 'none';
    this.overlay.innerHTML = `
      <div class="asset-dialog">
        <div class="asset-dialog-header">
          <h3 class="asset-dialog-title">加入资产库</h3>
          <button class="asset-dialog-close">&times;</button>
        </div>
        <div class="asset-dialog-body">
          <div class="asset-dialog-field">
            <label>简称 <span style="color:#ef4444">*</span></label>
            <input type="text" class="asset-dialog-input" id="assetShortName" placeholder="如：夏季连衣裙主图" maxlength="100">
          </div>
          <div class="asset-dialog-field">
            <label>标签</label>
            <div class="asset-tags-container">
              <div class="asset-tags-list" id="assetTagsList"></div>
              <input type="text" class="asset-dialog-input asset-tag-input" id="assetTagInput" placeholder="输入标签后按回车添加">
            </div>
          </div>
          <div class="asset-dialog-field asset-content-field" style="display:none">
            <label>提示词内容</label>
            <textarea class="asset-dialog-textarea" id="assetContent" rows="4" placeholder="提示词内容..."></textarea>
          </div>
          <div class="asset-dialog-preview" id="assetPreview" style="display:none">
            <label>预览</label>
            <img id="assetPreviewImg" src="" alt="预览">
          </div>
        </div>
        <div class="asset-dialog-footer">
          <button class="btn asset-dialog-cancel">取消</button>
          <button class="btn asset-dialog-submit">确认</button>
        </div>
      </div>
    `;
    document.body.appendChild(this.overlay);

    // 事件绑定
    this.overlay.querySelector('.asset-dialog-close').addEventListener('click', () => this.hide());
    this.overlay.querySelector('.asset-dialog-cancel').addEventListener('click', () => this.hide());
    this.overlay.querySelector('.asset-dialog-submit').addEventListener('click', () => this._handleSubmit());
    this.overlay.addEventListener('click', (e) => { if (e.target === this.overlay) this.hide(); });

    // 标签输入
    const tagInput = this.overlay.querySelector('#assetTagInput');
    tagInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const val = tagInput.value.trim().replace(/,/g, '');
        if (val && !this.tags.includes(val)) {
          this.tags.push(val);
          this._renderTags();
        }
        tagInput.value = '';
      }
    });
  }

  _renderTags() {
    const list = this.overlay.querySelector('#assetTagsList');
    list.innerHTML = this.tags.map((t, i) => `
      <span class="asset-tag-chip">${t}<span class="asset-tag-remove" data-idx="${i}">&times;</span></span>
    `).join('');
    list.querySelectorAll('.asset-tag-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        this.tags.splice(parseInt(btn.dataset.idx), 1);
        this._renderTags();
      });
    });
  }

  showCreate(card) {
    this.mode = 'create';
    this.currentCard = card;
    this.currentAsset = null;
    this.tags = [];
    this.overlay.querySelector('.asset-dialog-title').textContent = '加入资产库';
    this.overlay.querySelector('#assetShortName').value = card.title || '';
    this.overlay.querySelector('#assetTagInput').value = '';
    this._renderTags();
    // 编辑模式才显示内容编辑
    this.overlay.querySelector('.asset-content-field').style.display = 'none';
    // 预览图
    const preview = this.overlay.querySelector('#assetPreview');
    const previewImg = this.overlay.querySelector('#assetPreviewImg');
    if (card.image) {
      previewImg.src = card.image;
      preview.style.display = 'block';
    } else {
      preview.style.display = 'none';
    }
    this.overlay.style.display = 'flex';
    this.overlay.querySelector('#assetShortName').focus();
  }

  showEdit(asset) {
    this.mode = 'edit';
    this.currentAsset = asset;
    this.currentCard = null;
    this.tags = [...(asset.tags || [])];
    this.overlay.querySelector('.asset-dialog-title').textContent = '编辑资产';
    this.overlay.querySelector('#assetShortName').value = asset.shortName || '';
    this.overlay.querySelector('#assetTagInput').value = '';
    this._renderTags();
    // 编辑模式显示内容
    const contentField = this.overlay.querySelector('.asset-content-field');
    contentField.style.display = 'block';
    this.overlay.querySelector('#assetContent').value = asset.content || '';
    // 预览图
    const preview = this.overlay.querySelector('#assetPreview');
    const previewImg = this.overlay.querySelector('#assetPreviewImg');
    if (asset.image) {
      previewImg.src = asset.image;
      preview.style.display = 'block';
    } else {
      preview.style.display = 'none';
    }
    this.overlay.style.display = 'flex';
    this.overlay.querySelector('#assetShortName').focus();
  }

  hide() {
    this.overlay.style.display = 'none';
    this.currentCard = null;
    this.currentAsset = null;
    this.tags = [];
  }

  async _handleSubmit() {
    const shortName = this.overlay.querySelector('#assetShortName').value.trim();
    if (!shortName) {
      this.notificationSystem?.warning('请输入资产简称');
      return;
    }

    // 提交前自动将输入框中未按回车确认的标签纳入
    const tagInput = this.overlay.querySelector('#assetTagInput');
    const pendingTag = tagInput.value.trim().replace(/,/g, '');
    if (pendingTag && !this.tags.includes(pendingTag)) {
      this.tags.push(pendingTag);
      tagInput.value = '';
    }

    try {
      if (this.mode === 'create' && this.currentCard) {
        const card = this.currentCard;
        // 获取当前白板 ID
        const boardId = this.apiManager?.currentBoardId || null;
        // 获取卡片类型
        const cardType = card.aiType || card.type || 'text';
        await this.httpClient.post('/prompt-assets', {
          short_name: shortName,
          tags: this.tags,
          content: card.content || card.title || '',
          image: card.image || null,
          image_urls: card.imageUrls || null,
          ai_config: card.aiConfig || null,
          source_board_id: boardId,
          source_card_id: card.id || null,
          card_type: cardType
        });
        this.notificationSystem?.success('已加入资产库');
      } else if (this.mode === 'edit' && this.currentAsset) {
        const content = this.overlay.querySelector('#assetContent').value;
        await this.httpClient.put(`/prompt-assets/${this.currentAsset.id}`, {
          short_name: shortName,
          tags: this.tags,
          content: content
        });
        this.notificationSystem?.success('资产已更新');
      }
      this.hide();
      const panel = ServiceLocator.has('assetPanel') ? ServiceLocator.get('assetPanel') : null;
      if (panel) panel.loadAssets();
    } catch (err) {
      console.error('[AssetDialog] 提交失败:', err);
      this.notificationSystem?.error(err.message || '操作失败');
    }
  }
}


// ===== AssetPanel：资产库侧边面板 =====
class AssetPanel {
  constructor(deps = {}) {
    this._deps = deps;
    this.panel = null;
    this.visible = false;
    this.assets = [];
    this.currentTab = 'prompts';
    this.currentTag = null;
    this.searchKeyword = '';
    this._searchTimer = null;
    this._createDOM();
  }
  
  get apiManager() {
    if (this._deps.apiManager) return this._deps.apiManager;
    return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
  }
  
  get board() {
    if (this._deps.board) return this._deps.board;
    return ServiceLocator.has('board') ? ServiceLocator.get('board') : null;
  }
  
  get httpClient() {
    if (this._deps.httpClient) return this._deps.httpClient;
    return ServiceLocator.has('httpClient') ? ServiceLocator.get('httpClient') : null;
  }
  
  get notificationSystem() {
    if (this._deps.notificationSystem) return this._deps.notificationSystem;
    return ServiceLocator.has('showToast') ? {
      success: (msg) => ServiceLocator.get('showToast')(msg, 'success'),
      error: (msg) => ServiceLocator.get('showToast')(msg, 'error'),
      warning: (msg) => ServiceLocator.get('showToast')(msg, 'warning'),
      info: (msg) => ServiceLocator.get('showToast')(msg, 'info')
    } : null;
  }

  _createDOM() {
    this.panel = document.createElement('div');
    this.panel.className = 'asset-panel';
    this.panel.style.display = 'none';
    this.panel.innerHTML = `
      <div class="asset-panel-header">
        <h3><i class="ri-archive-line"></i> 资产库</h3>
        <button class="asset-panel-close">&times;</button>
      </div>
      <div class="asset-panel-tabs">
        <button class="asset-tab active" data-tab="prompts"><i class="ri-chat-3-line"></i> 提示词</button>
      </div>
      <div class="asset-panel-search">
        <input type="text" class="asset-panel-search-input" placeholder="搜索资产..." id="assetSearchInput">
      </div>
      <div class="asset-panel-tags" id="assetPanelTags"></div>
      <div class="asset-panel-list" id="assetPanelList">
        <div class="asset-panel-empty">暂无资产</div>
      </div>
    `;
    document.body.appendChild(this.panel);

    // 事件
    this.panel.querySelector('.asset-panel-close').addEventListener('click', () => this.toggle());
    
    // 标签页切换
    this.panel.querySelectorAll('.asset-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.currentTab = tab.dataset.tab;
        this.panel.querySelectorAll('.asset-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.searchKeyword = '';
        this.panel.querySelector('#assetSearchInput').value = '';
        this.loadAssets();
      });
    });
    
    const searchInput = this.panel.querySelector('#assetSearchInput');
    searchInput.addEventListener('input', () => {
      clearTimeout(this._searchTimer);
      this._searchTimer = setTimeout(() => {
        this.searchKeyword = searchInput.value.trim();
        this.loadAssets();
      }, 300);
    });
  }

  toggle() {
    this.visible = !this.visible;
    this.panel.style.display = this.visible ? 'flex' : 'none';
    if (this.visible) {
      this.loadAssets();
    }
  }

  // 关闭面板
  close() {
    if (this.visible) {
      this.visible = false;
      this.panel.style.display = 'none';
    }
  }

  async loadAssets() {
    try {
      const params = new URLSearchParams();
      if (this.searchKeyword) params.set('search', this.searchKeyword);
      if (this.currentTag) params.set('tag', this.currentTag);
      const qs = params.toString();
      const res = await this.httpClient.get(`/prompt-assets${qs ? '?' + qs : ''}`);
      this.assets = res.data?.assets || [];
      this._renderTagBar();
      this._renderList();
    } catch (err) {
      console.error('[AssetPanel] 加载失败:', err);
      this.notificationSystem?.error('加载资产失败');
    }
  }

  _renderTagBar() {
    const container = this.panel.querySelector('#assetPanelTags');
    // 收集所有标签
    const tagSet = new Set();
    this.assets.forEach(a => (a.tags || []).forEach(t => tagSet.add(t)));
    if (tagSet.size === 0) { container.innerHTML = ''; return; }
    const allBtn = `<span class="asset-filter-tag ${!this.currentTag ? 'active' : ''}" data-tag="">全部</span>`;
    const tagBtns = [...tagSet].map(t =>
      `<span class="asset-filter-tag ${this.currentTag === t ? 'active' : ''}" data-tag="${t}">${t}</span>`
    ).join('');
    container.innerHTML = allBtn + tagBtns;
    container.querySelectorAll('.asset-filter-tag').forEach(btn => {
      btn.addEventListener('click', () => {
        this.currentTag = btn.dataset.tag || null;
        this.loadAssets();
      });
    });
  }

  _renderList() {
    const list = this.panel.querySelector('#assetPanelList');
    if (this.assets.length === 0) {
      list.innerHTML = '<div class="asset-panel-empty">暂无资产</div>';
      return;
    }
    list.innerHTML = this.assets.map(a => `
      <div class="asset-card" data-id="${a.id}">
        ${a.image ? `<div class="asset-card-thumb"><img src="${a.image}" alt="${a.shortName}"></div>` : ''}
        <div class="asset-card-info">
          <div class="asset-card-name">${a.shortName || ''}</div>
          <div class="asset-card-tags">${(a.tags || []).map(t => `<span class="asset-mini-tag">${t}</span>`).join('')}</div>
        </div>
        <div class="asset-card-actions">
          <button class="asset-action-btn asset-import-btn" data-id="${a.id}" title="导入到白板"><i class="ri-download-line"></i></button>
          <button class="asset-action-btn asset-edit-btn" data-id="${a.id}" title="编辑"><i class="ri-edit-line"></i></button>
          <button class="asset-action-btn asset-delete-btn" data-id="${a.id}" title="删除"><i class="ri-delete-bin-line"></i></button>
        </div>
      </div>
    `).join('');

    // 绑定事件
    list.querySelectorAll('.asset-import-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const asset = this.assets.find(a => a.id === btn.dataset.id);
        if (asset) this._handleImport(asset);
      });
    });
    list.querySelectorAll('.asset-edit-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const asset = this.assets.find(a => a.id === btn.dataset.id);
        const dialog = ServiceLocator.has('assetDialog') ? ServiceLocator.get('assetDialog') : null;
        if (asset && dialog) dialog.showEdit(asset);
      });
    });
    list.querySelectorAll('.asset-delete-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._handleDelete(btn.dataset.id);
      });
    });
  }

  _handleImport(asset) {
    const board = this.board;
    const boardId = this.apiManager?.currentBoardId;
    
    if (!boardId) {
      this.notificationSystem?.warning('请先打开一个白板');
      return;
    }
    
    if (!board || !board.cards) {
      this.notificationSystem?.warning('画布未初始化');
      return;
    }
    // 获取视口中心（考虑面板宽度偏移）
    let cx, cy;
    if (typeof board.getViewportCenter === 'function') {
      const vc = board.getViewportCenter();
      cx = vc.x; cy = vc.y;
    } else if (board.canvas) {
      // SuperBoard 使用 canvas.offsetX/offsetY/scale
      const panelWidth = this.panel ? this.panel.offsetWidth : 0;
      const scale = board.canvas.scale || 1;
      const availableWidth = window.innerWidth - panelWidth;
      cx = (-board.canvas.offsetX + panelWidth + availableWidth / 2) / scale;
      cy = (-board.canvas.offsetY + window.innerHeight / 2) / scale;
    } else {
      cx = window.innerWidth / 2;
      cy = window.innerHeight / 2;
    }
    
    // 恢复原始卡片类型
    const cardType = asset.cardType || asset.card_type || 'text';
    const validTypes = ['text', 'image', 'ai-prompt', 'ai-result'];
    const finalType = validTypes.includes(cardType) ? cardType : 'text';
    
    const newCard = {
      id: 'card-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6),
      title: asset.shortName || '',
      content: asset.content || '',
      image: asset.image || undefined,
      imageUrls: asset.imageUrls || undefined,
      x: cx - 140,
      y: cy - 100,
      width: 280,
      height: 200
    };
    
    // 根据类型设置对应字段
    if (finalType.startsWith('ai-')) {
      newCard.aiType = finalType;
      // 只有 AI 卡片才保留 aiConfig
      if (asset.aiConfig) {
        newCard.aiConfig = asset.aiConfig;
      }
    } else {
      newCard.type = finalType;
      // 非 AI 卡片不设置 aiConfig，避免被误判
    }
    
    board.coreCards.addCard(newCard, { skipEvent: true });
    if (typeof board.renderCard === 'function') board.renderCard(newCard);
    if (this.apiManager) this.apiManager.triggerAutoSave();
    this.notificationSystem?.success('资产已导入到白板');
  }

  async _handleDelete(assetId) {
    const showConfirm = ServiceLocator.get('showConfirm');
    const confirmed = await showConfirm('确定要删除这个资产吗？');
    if (!confirmed) return;
    try {
      await this.httpClient.delete(`/prompt-assets/${assetId}`);
      this.notificationSystem?.success('资产已删除');
      this.loadAssets();
    } catch (err) {
      console.error('[AssetPanel] 删除失败:', err);
      this.notificationSystem?.error('删除失败');
    }
  }

}


window.addEventListener('DOMContentLoaded', () => {
  const assetDialog = new AssetDialog();
  const assetPanel = new AssetPanel();
  
  ServiceLocator.register('assetDialog', assetDialog);
  ServiceLocator.register('assetPanel', assetPanel);

  const toolbarRight = document.querySelector('.toolbar-right');
  if (toolbarRight) {
    const assetBtn = document.createElement('button');
    assetBtn.className = 'btn';
    assetBtn.id = 'assetLibraryBtn';
    assetBtn.innerHTML = '<i class="ri-archive-line"></i> 资产库';
    assetBtn.title = '打开提示词资产库';
    assetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const panel = ServiceLocator.has('assetPanel') ? ServiceLocator.get('assetPanel') : null;
      if (panel) panel.toggle();
    });
    const exportBtn = document.getElementById('exportBtn');
    if (exportBtn) {
      toolbarRight.insertBefore(assetBtn, exportBtn);
    } else {
      toolbarRight.appendChild(assetBtn);
    }
  }

  const canvasContainer = document.getElementById('canvas-container');
  if (canvasContainer) {
    canvasContainer.addEventListener('mousedown', (e) => {
      const panel = ServiceLocator.has('assetPanel') ? ServiceLocator.get('assetPanel') : null;
      if (panel && panel.visible) {
        const panelEl = panel.panel;
        const assetBtn = document.getElementById('assetLibraryBtn');
        if (panelEl && !panelEl.contains(e.target) && (!assetBtn || !assetBtn.contains(e.target))) {
          panel.close();
        }
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    const panel = ServiceLocator.has('assetPanel') ? ServiceLocator.get('assetPanel') : null;
    if (e.key === 'Escape' && panel && panel.visible) {
      const dialogOverlay = document.querySelector('.asset-dialog-overlay');
      if (!dialogOverlay || dialogOverlay.style.display === 'none') {
        panel.close();
      }
    }
  });

  const myBoardsBtn = document.getElementById('myBoardsBtn');
  if (myBoardsBtn) {
    myBoardsBtn.addEventListener('click', () => {
      const panel = ServiceLocator.has('assetPanel') ? ServiceLocator.get('assetPanel') : null;
      if (panel && panel.visible) {
        panel.close();
      }
    });
  }

  const boardsSidebar = document.getElementById('boards-sidebar');
  if (boardsSidebar) {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
          const isVisible = boardsSidebar.style.display !== 'none' && 
                           boardsSidebar.classList.contains('show');
          const panel = ServiceLocator.has('assetPanel') ? ServiceLocator.get('assetPanel') : null;
          if (isVisible && panel && panel.visible) {
            panel.close();
          }
        }
        if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
          const panel = ServiceLocator.has('assetPanel') ? ServiceLocator.get('assetPanel') : null;
          if (boardsSidebar.classList.contains('show') && panel && panel.visible) {
            panel.close();
          }
        }
      });
    });
    observer.observe(boardsSidebar, { 
      attributes: true, 
      attributeFilter: ['style', 'class'] 
    });
  }
});

export { AssetDialog, AssetPanel };
