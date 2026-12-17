/**
 * 模块名称：EditModal
 * 职责：编辑模态框相关方法（纯 ES6 模块）
 * 
 * 依赖：
 * - board.editModal: 编辑模态框 DOM
 * - board.editTitleInput: 标题输入框 DOM
 * - board.editContentInput: 内容输入框 DOM
 * - board.currentEditingCard: 当前编辑的卡片
 * - board.selectedColor: 选中的颜色
 * - board.cards: 卡片数组
 * - board.cardsLayer: 卡片层 DOM
 * - board.canvas: 画布状态
 * - board.supabaseManager: Supabase管理器
 * - board.editInitialState: 编辑初始状态
 * - board.connections: 连接数组
 * - board.showToast(): 方法
 * - board.updateCanvasTransform(): 方法
 * - board.renderContentWithLinks(): 方法
 * - board.calculateOptimalCardSize(): 方法
 * - board.autoResizeTitleCard(): 方法
 * - board.renderConnection(): 方法
 * - board.saveToStorage(): 方法
 * - board.saveToHistory(): 方法
 * 
 * 使用方式：
 * import { EditModal } from './edit/edit-modal.js';
 * const editModal = new EditModal(board);
 * editModal.openEditModal(cardId);
 */
import { CardUtils } from '../utils/card-utils.js';
import { CardType, getCardType, CARD_TYPE_CONFIG } from '../constants/card-types.js';
import { renderContentWithLinks, autoResizeCard } from '../cards/utils/content.js';
import { renderCardTitle } from '../cards/utils/render-helper.js';

class EditModal {
    constructor(board) {
        this.board = board;
    }

    initEditModal() {
        console.log('[EditModal] initEditModal 开始执行');
        this.board.editModal = document.getElementById('edit-modal');
        this.board.editTitleInput = document.getElementById('edit-title');
        this.board.editContentInput = document.getElementById('edit-content');
        this.board.currentEditingCard = null;
        this.board.selectedColor = 'default';

        console.log('[EditModal] 元素状态:', {
            editModal: !!this.board.editModal,
            editTitleInput: !!this.board.editTitleInput,
            editContentInput: !!this.board.editContentInput
        });

        if (!this.board.editModal || !this.board.editTitleInput || !this.board.editContentInput) {
            console.error('[SuperBoard] 编辑模态框元素未找到');
            return;
        }

        console.log('[EditModal] 初始化成功');

        document.getElementById('closeEditModal').addEventListener('click', () => this.closeEditModal());
        
        this.board.editTitleInput.addEventListener('input', () => this.syncEditToCard());
        this.board.editContentInput.addEventListener('input', () => this.syncEditToCard());

        this.board.editModal.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                this.closeEditModal();
                return;
            }
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                this.closeEditModal();
                return;
            }
            if (e.key === 'Tab' && e.target === this.board.editContentInput) {
                e.preventDefault();
                e.stopPropagation();
                
                const textarea = this.board.editContentInput;
                const start = textarea.selectionStart;
                const end = textarea.selectionEnd;
                const value = textarea.value;
                
                textarea.value = value.substring(0, start) + '  ' + value.substring(end);
                textarea.selectionStart = textarea.selectionEnd = start + 2;
                return;
            }
            if (e.key === 'Delete' || e.key === 'Backspace') {
                e.stopPropagation();
            }
        });

        document.querySelectorAll('.color-option').forEach(option => {
            option.setAttribute('tabindex', '0');

            option.addEventListener('click', (e) => {
                e.stopPropagation();
                document.querySelectorAll('.color-option').forEach(o => o.classList.remove('selected'));
                option.classList.add('selected');
                this.board.selectedColor = option.dataset.color;
                option.focus();
                this.syncColorToCard();
            });

            option.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.closeEditModal();
                }
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    e.stopPropagation();
                    this.closeEditModal();
                }
            });
        });

        this.board.editModal.addEventListener('click', (e) => {
            if (e.target === this.board.editModal) {
                const timeSinceOpen = Date.now() - (this.board.editModalOpenTime || 0);
                if (timeSinceOpen > 300) {
                    this.closeEditModal();
                }
            }
        });
    }

    openEditModal(cardId) {
        if (this.board.currentEditingCard && this.board.currentEditingCard.id !== cardId) {
            this.closeEditModal();
            setTimeout(() => {
                this.openEditModalInternal(cardId);
            }, 350);
            return;
        }
        
        this.openEditModalInternal(cardId);
    }

    openEditModalInternal(cardId) {
        const { cards, editTitleInput, editContentInput, cardsLayer, canvas, supabaseManager } = this.board;
        
        console.log('[EditModal] openEditModalInternal 调用, cardId:', cardId);
        console.log('[EditModal] this.board.editTitleInput:', editTitleInput);
        console.log('[EditModal] this.board.editContentInput:', editContentInput);
        
        const card = cards.find(c => c.id === cardId);
        if (!card) return;

        if (!editTitleInput || !editContentInput) {
            console.error('[Edit] 编辑模态框未正确初始化');
            this.board.notification.show('❌ 编辑功能初始化失败，请刷新页面');
            return;
        }
        
        this.board.editModalOpenTime = Date.now();

        if (card.image && (Array.isArray(card.image) ? card.image[0] : card.image)?.startsWith?.('blob:')) {
            console.warn('[Edit] Blocked: image is uploading', cardId);
            this.board.notification.show('⏳ 图片上传中，请稍候...');
            return;
        }

        const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
        if (cardEl && cardEl.classList.contains('uploading')) {
            console.warn('[Edit] Blocked: card is uploading', cardId);
            this.board.notification.show('⏳ 图片上传中，请稍候...');
            return;
        }

        if (supabaseManager) {
            const sidebar = document.getElementById('boards-sidebar');
            if (sidebar && sidebar.classList.contains('show')) {
                supabaseManager.closeBoardsSidebar();
            }
        }

        clearTimeout(this.closeTimer);
        this.board.currentEditingCard = card;

        if (cardEl) {
            const cardWidth = cardEl.offsetWidth || 250;
            const cardHeight = cardEl.offsetHeight || 150;

            const cardCenterX = card.x + cardWidth / 2;
            const cardCenterY = card.y + cardHeight / 2;

            const targetScale = 1.2;

            const editPanelWidth = 380;
            const viewportWidth = window.innerWidth - editPanelWidth;
            const viewportHeight = window.innerHeight - 60;
            const viewportCenterX = viewportWidth / 2;
            const viewportCenterY = viewportHeight / 2;

            this.board.canvas.scale = targetScale;
            this.board.canvas.offsetX = viewportCenterX - cardCenterX * targetScale;
            this.board.canvas.offsetY = viewportCenterY - cardCenterY * targetScale;

            this.board.canvasRenderer.updateCanvasTransform();
        }

        editTitleInput.value = card.title || '';
        editContentInput.value = card.content || '';

        this.board.editInitialState = {
            title: card.title || '',
            content: card.content || '',
            color: card.color || 'default'
        };

        const contentField = editContentInput.closest('.edit-field');
        const titleField = editTitleInput.closest('.edit-field');
        const imageField = document.getElementById('edit-image-field');
        const imagePreview = document.getElementById('edit-image-preview');
        
        const cardType = card.type || getCardType(card);
        const config = CARD_TYPE_CONFIG[cardType];
        
        if (titleField) {
            titleField.style.display = config.editor.title.show ? 'block' : 'none';
        }
        if (contentField) {
            contentField.style.display = config.editor.content.show ? 'block' : 'none';
        }
        if (imageField) {
            imageField.style.display = config.editor.image.show ? 'block' : 'none';
        }
        if (imagePreview && card.image) {
            imagePreview.src = card.image;
        }

        this._renderWorkflowInputsInEditModal(card, contentField);

        this._renderOutputTypePicker(card);

        const color = card.color || 'default';
        this.board.selectedColor = color;
        document.querySelectorAll('.color-option').forEach(o => {
            o.classList.toggle('selected', o.dataset.color === color);
        });

        this._renderUpstreamContent(card);

        this.board.editModal.style.display = 'flex';

        setTimeout(() => {
            this.board.editModal.classList.add('show');
        }, 10);

        editTitleInput.focus();
    }

    _renderUpstreamContent(card) {
        const upstreamField = document.getElementById('edit-upstream-field');
        const upstreamContent = document.getElementById('edit-upstream-content');
        
        if (!upstreamField || !upstreamContent) return;

        const cardType = card.type || getCardType(card);
        const isAICard = cardType === CardType.AI_PROMPT || cardType === CardType.AI_WORKFLOW;
        
        if (!isAICard) {
            upstreamField.style.display = 'none';
            return;
        }

        const upstreamConns = this.board.connections.filter(c => c.to === card.id);
        if (upstreamConns.length === 0) {
            upstreamField.style.display = 'none';
            return;
        }

        const upstreamCards = upstreamConns
            .map(conn => this.board.cards.find(c => c.id === conn.from))
            .filter(c => c)
            .sort((a, b) => (a.x !== b.x) ? a.x - b.x : a.y - b.y);

        const textCards = upstreamCards.filter(c => !c.image);
        const imageCards = upstreamCards.filter(c => c.image);

        if (textCards.length === 0 && imageCards.length === 0) {
            upstreamField.style.display = 'none';
            return;
        }

        let html = '';
        
        if (textCards.length > 0) {
            html += '<div class="upstream-section"><div class="upstream-section-title">📝 文字卡片 (' + textCards.length + ')</div>';
            textCards.forEach(c => {
                const title = c.title || '无标题';
                const content = c.content || '';
                const preview = content.length > 100 ? content.substring(0, 100) + '...' : content;
                html += `<div class="upstream-item"><span class="upstream-item-title">${title}</span>${preview ? `<span class="upstream-item-preview">${preview}</span>` : ''}</div>`;
            });
            html += '</div>';
        }
        
        if (imageCards.length > 0) {
            html += '<div class="upstream-section"><div class="upstream-section-title">🖼️ 图片卡片 (' + imageCards.length + ')</div>';
            imageCards.forEach(c => {
                const title = c.title || '无标题';
                const imgUrl = Array.isArray(c.image) ? c.image[0] : c.image;
                if (imgUrl && imgUrl.startsWith('https://')) {
                    html += `<div class="upstream-item upstream-image-item"><img src="${imgUrl}" class="upstream-image-thumb" /><span class="upstream-item-title">${title}</span></div>`;
                }
            });
            html += '</div>';
        }

        upstreamContent.innerHTML = html;
        upstreamField.style.display = 'block';
    }

    syncEditToCard() {
        const { currentEditingCard, cardsLayer, editTitleInput, editContentInput } = this.board;
        
        if (!currentEditingCard) return;
        
        const cardEl = cardsLayer.querySelector(`[data-id="${currentEditingCard.id}"]`);
        if (!cardEl) return;
        
        const titleEl = cardEl.querySelector('.card-title');
        const contentEl = cardEl.querySelector('.card-content');
        
        if (titleEl) {
            renderCardTitle(titleEl, editTitleInput.value, '双击/回车编辑');
        }
        
        if (contentEl) {
            const newContent = editContentInput.value;
            const hasContent = newContent && newContent.trim() !== '';
            
            contentEl.innerHTML = renderContentWithLinks(newContent);
            
            cardEl.setAttribute('data-has-content', hasContent ? 'true' : 'false');
            if (!hasContent) {
                contentEl.style.display = 'none';
            } else {
                contentEl.style.display = 'block';
            }
        }
        
        if (!currentEditingCard.manuallyResized) {
            const hasContent = editContentInput.value && editContentInput.value.trim() !== '';
            const hasImage = !!currentEditingCard.image;
            const hasTitle = editTitleInput.value && editTitleInput.value.trim() !== '';
            
            if (!hasImage && (hasTitle || hasContent)) {
                let maxTextWidth = 0;
                let maxPadding = 0;
                
                if (hasTitle) {
                    const titleWidth = CardUtils.calculateTextWidth(editTitleInput.value, 15, 600);
                    const titlePadding = 16 * 2 + 5 * 2;
                    if (titleWidth + titlePadding > maxTextWidth + maxPadding) {
                        maxTextWidth = titleWidth;
                        maxPadding = titlePadding;
                    }
                }
                
                if (hasContent) {
                    const lines = editContentInput.value.split('\n');
                    for (const line of lines) {
                        if (line.trim()) {
                            const lineWidth = CardUtils.calculateTextWidth(line, 14, 400);
                            const contentPadding = 16 * 2;
                            if (lineWidth + contentPadding > maxTextWidth + maxPadding) {
                                maxTextWidth = lineWidth;
                                maxPadding = contentPadding;
                            }
                        }
                    }
                }
                
                if (maxTextWidth > 0) {
                    const calculatedWidth = maxTextWidth + maxPadding + 24;
                    const minWidth = 80;
                    const maxWidth = 240;
                    const newWidth = Math.max(minWidth, Math.min(maxWidth, calculatedWidth));
                    
                    cardEl.style.width = `${newWidth}px`;
                    this.board.currentEditingCard.width = newWidth;
                }
            }
        }
    }
    
    syncColorToCard() {
        const { currentEditingCard, cardsLayer, selectedColor } = this.board;
        
        if (!currentEditingCard) return;
        
        const cardEl = cardsLayer.querySelector(`[data-id="${currentEditingCard.id}"]`);
        if (!cardEl) return;
        
        cardEl.setAttribute('data-color', selectedColor);
    }

    hasEditChanges() {
        const { currentEditingCard, editInitialState, editTitleInput, editContentInput, selectedColor } = this.board;
        
        if (!currentEditingCard || !editInitialState) {
            return false;
        }
        
        const currentTitle = editTitleInput.value;
        const currentContent = editContentInput.value;
        const currentColor = selectedColor;
        
        return currentTitle !== editInitialState.title ||
               currentContent !== editInitialState.content ||
               currentColor !== editInitialState.color;
    }

    closeEditModal() {
        const { currentEditingCard, cards, editModal } = this.board;
        
        if (currentEditingCard) {
            const cardStillExists = cards.find(c => c.id === currentEditingCard.id);
            
            if (cardStillExists && this.hasEditChanges()) {
                this.saveEditModal();
                return;
            }
        }
        
        editModal.classList.remove('show');

        this.closeTimer = setTimeout(() => {
            this.board.editModal.style.display = 'none';
            this.board.currentEditingCard = null;
            this.board.editInitialState = null;
        }, 300);
    }

    saveEditModal() {
        const { currentEditingCard, editTitleInput, editContentInput, selectedColor, cardsLayer, connections } = this.board;
        
        if (!currentEditingCard) return;

        const originalWidth = currentEditingCard.width;
        const originalHeight = currentEditingCard.height;
        
        const DEFAULT_WIDTH = 250;
        const DEFAULT_HEIGHT = 200;
        const hasCustomSize = (currentEditingCard.width !== DEFAULT_WIDTH || 
                               currentEditingCard.height !== DEFAULT_HEIGHT);

        const sizeLocked = hasCustomSize;
        console.log('[卡片编辑] 尺寸状态 v2.0:', {
            originalWidth,
            originalHeight,
            hasCustomSize,
            sizeLocked,
            manuallyResized: currentEditingCard.manuallyResized,
            contentLength: editContentInput.value.length
        });

        const oldContent = currentEditingCard.content || '';
        const newContent = editContentInput.value;
        const contentChanged = oldContent !== newContent;
        
        const shouldAutoResize = newContent.length > 100 && 
                                !currentEditingCard.manuallyResized && 
                                !sizeLocked;
        
        console.log('[自动调整判断] shouldAutoResize:', {
            shouldAutoResize,
            contentLength: newContent.length,
            manuallyResized: currentEditingCard.manuallyResized,
            sizeLocked,
            hasCustomSize
        });

        this.board.currentEditingCard.title = editTitleInput.value;
        this.board.currentEditingCard.content = newContent;
        this.board.currentEditingCard.color = selectedColor;

        if (shouldAutoResize) {
            const optimalSize = this.board.calculateOptimalCardSize(newContent);
            this.board.currentEditingCard.width = optimalSize.width;
            this.board.currentEditingCard.height = optimalSize.height;
            console.log('[内容自适应] 自动调整尺寸:', optimalSize);
        }

        const cardEl = cardsLayer.querySelector(`[data-id="${currentEditingCard.id}"]`);
        if (cardEl) {
            const titleEl = cardEl.querySelector('.card-title');
            const contentEl = cardEl.querySelector('.card-content');
            const headerEl = cardEl.querySelector('.card-header');
            const imageContainer = cardEl.querySelector('.card-image-container');

            if (shouldAutoResize) {
                cardEl.style.width = `${this.board.currentEditingCard.width}px`;
                if (this.board.currentEditingCard.height !== 'auto') {
                    cardEl.style.height = `${this.board.currentEditingCard.height}px`;
                }
                console.log('[内容自适应] 应用到DOM:', cardEl.style.width, cardEl.style.height);
            }

            contentEl.innerHTML = renderContentWithLinks(this.board.currentEditingCard.content);

            const titleText = (this.board.currentEditingCard.title || '').trim();
            const hasTitle = titleText !== '' && titleText !== '📷';
            const hasContent = this.board.currentEditingCard.content && this.board.currentEditingCard.content.trim() !== '';
            const hasImage = !!this.board.currentEditingCard.image;
            const isPureImageCard = hasImage && !hasTitle && !hasContent;
            
            renderCardTitle(titleEl, this.board.currentEditingCard.title, '双击/回车编辑');
            
            const wasPureImageCard = cardEl.getAttribute('data-pure-image') === 'true';
            const typeChanged = wasPureImageCard !== isPureImageCard;
            
            cardEl.setAttribute('data-pure-image', isPureImageCard ? 'true' : 'false');
            cardEl.setAttribute('data-has-content', hasContent ? 'true' : 'false');
            cardEl.setAttribute('data-color', selectedColor);
            
            if (isPureImageCard) {
                headerEl.style.display = 'none';
                contentEl.style.display = 'none';
                if (imageContainer) {
                    imageContainer.style.height = '100%';
                    imageContainer.style.borderTop = 'none';
                    imageContainer.style.borderRadius = 'var(--radius-lg)';
                }
                
                if (typeChanged && this.board.currentEditingCard.height && this.board.currentEditingCard.height !== 'auto' && !sizeLocked) {
                    const headerHeight = 44;
                    const newHeight = Math.max(100, this.board.currentEditingCard.height - headerHeight);
                    this.board.currentEditingCard.height = newHeight;
                    cardEl.style.height = `${newHeight}px`;
                    console.log('[类型转换] 减少高度（纯图片）:', newHeight);
                }
            } else {
                headerEl.style.display = 'flex';
                if (!hasContent) {
                    contentEl.innerHTML = '';
                    contentEl.style.display = 'block';
                    if (!hasImage) {
                        this.board.currentEditingCard.height = 'auto';
                        cardEl.style.height = 'auto';
                    }
                } else {
                    contentEl.style.display = 'block';
                }
                
                if (typeChanged && hasImage && this.board.currentEditingCard.height && this.board.currentEditingCard.height !== 'auto' && !sizeLocked) {
                    const headerHeight = 44;
                    const newHeight = this.board.currentEditingCard.height + headerHeight;
                    this.board.currentEditingCard.height = newHeight;
                    cardEl.style.height = `${newHeight}px`;
                    console.log('[类型转换] 增加高度（图片+标题）:', newHeight);
                }
                
                if (imageContainer && hasImage) {
                    imageContainer.style.borderTop = '1px solid #e0e0e0';
                    imageContainer.style.borderRadius = '0 0 calc(var(--radius-lg) - 1px) calc(var(--radius-lg) - 1px)';
                    
                    setTimeout(() => {
                        const cardHeight = cardEl.offsetHeight || 150;
                        const headerHeight = headerEl ? headerEl.offsetHeight : 40;
                        const contentHeight = contentEl && contentEl.style.display !== 'none' ? contentEl.offsetHeight : 0;
                        const imageHeight = cardHeight - headerHeight - contentHeight;
                        imageContainer.style.height = `${Math.max(0, imageHeight)}px`;
                        
                        const cardId = this.board.currentEditingCard?.id;
                        if (cardId) {
                            const relatedConns = this.board.connections.filter(c => c.from === cardId || c.to === cardId);
                            relatedConns.forEach(conn => this.board.connectionManager.renderConnection(conn));
                        }
                    }, 0);
                }
            }
            
            if (!hasImage) {
                const cardId = this.board.currentEditingCard.id;
                setTimeout(() => {
                    const relatedConns = this.board.connections.filter(c => c.from === cardId || c.to === cardId);
                    relatedConns.forEach(conn => this.board.connectionManager.renderConnection(conn));
                }, 0);
            }
            
            if (!this.board.currentEditingCard.manuallyResized && !shouldAutoResize && !sizeLocked) {
                autoResizeCard(this.board.currentEditingCard, cardEl, {
                    connections: this.board.connections,
                    renderConnection: this.board.renderConnection.bind(this.board)
                });
            }
            
            if (sizeLocked) {
                this.board.currentEditingCard.width = originalWidth;
                this.board.currentEditingCard.height = originalHeight;
                cardEl.style.width = `${originalWidth}px`;
            }
        }

        this.board.dataManager.saveToStorage();
        this.board.saveToHistory();

        if (this.board.supabaseManager) {
            this.board.supabaseManager.triggerAutoSave();
        }

        this.board.editModal.classList.remove('show');

        this.closeTimer = setTimeout(() => {
            this.board.editModal.style.display = 'none';
            this.board.currentEditingCard = null;
            this.board.editInitialState = null;
        }, 300);
    }

    _renderWorkflowInputsInEditModal(card, contentField) {
        if (!contentField) return;
        
        let workflowContainer = document.getElementById('edit-workflow-inputs');
        if (workflowContainer) {
            workflowContainer.remove();
        }
        
        const cardType = card.type || getCardType(card);
        if (cardType !== CardType.AI_WORKFLOW) return;
        
        const inputs = this._extractWorkflowInputs(card);
        
        console.log('[EditModal] 工作流输入参数:', {
            cardId: card.id,
            aiConfig: card.aiConfig,
            inputs: inputs
        });
        
        if (inputs.length === 0) return;
        
        const upstreamData = this._collectUpstreamData(card);
        console.log('[EditModal] 上游数据:', upstreamData);
        
        workflowContainer = document.createElement('div');
        workflowContainer.id = 'edit-workflow-inputs';
        workflowContainer.className = 'edit-workflow-inputs';
        workflowContainer.innerHTML = `
            <div class="workflow-section-title">工作流输入参数</div>
            <div class="workflow-inputs-list"></div>
        `;
        
        const inputsList = workflowContainer.querySelector('.workflow-inputs-list');
        const workflowInputs = card.aiConfig?.workflowInputs || {};
        
        inputs.forEach((input) => {
            const inputItem = document.createElement('div');
            inputItem.className = 'workflow-input-item';
            
            const inputType = input.type === 'paragraph' ? 'textarea' : 'text';
            let savedValue = workflowInputs[input.variable] || '';
            
            if (!savedValue && upstreamData[input.variable]) {
                savedValue = upstreamData[input.variable];
                console.log(`[EditModal] 自动填充 ${input.variable}:`, savedValue.substring(0, 50));
            }
            
            if (inputType === 'textarea') {
                inputItem.innerHTML = `
                    <label class="workflow-input-label">${input.label || input.variable}${input.required ? ' *' : ''}</label>
                    <textarea class="workflow-input-field" 
                           data-input-name="${input.variable}"
                           placeholder="${input.placeholder || ''}"
                           rows="4">${savedValue}</textarea>
                `;
            } else {
                inputItem.innerHTML = `
                    <label class="workflow-input-label">${input.label || input.variable}${input.required ? ' *' : ''}</label>
                    <input type="text" 
                           class="workflow-input-field" 
                           data-input-name="${input.variable}"
                           value="${savedValue}"
                           placeholder="${input.placeholder || ''}">
                `;
            }
            inputsList.appendChild(inputItem);
        });
        
        contentField.parentNode.insertBefore(workflowContainer, contentField.nextSibling);
        
        this._bindWorkflowInputEvents(card);
    }
    
    _collectUpstreamData(card) {
        const { cards, connections } = this.board;
        const upstreamData = {};
        
        if (!connections || !cards) return upstreamData;
        
        const incomingConns = connections.filter(conn => conn.to === card.id);
        
        for (const conn of incomingConns) {
            const upstreamCard = cards.find(c => c.id === conn.from);
            if (!upstreamCard) continue;
            
            if (upstreamCard.image) {
                const imgUrl = Array.isArray(upstreamCard.image) 
                    ? upstreamCard.image[0] 
                    : upstreamCard.image;
                if (imgUrl && !imgUrl.startsWith('blob:')) {
                    upstreamData['product_image_url'] = imgUrl;
                    upstreamData['image_url'] = imgUrl;
                    upstreamData['image'] = imgUrl;
                }
            }
            
            if (upstreamCard.content) {
                upstreamData['upstream_content'] = upstreamCard.content;
                if (!upstreamData['article_content']) {
                    upstreamData['article_content'] = upstreamCard.content;
                }
            }
            
            if (upstreamCard.title) {
                upstreamData['upstream_title'] = upstreamCard.title;
                if (!upstreamData['product_name']) {
                    upstreamData['product_name'] = upstreamCard.title;
                }
            }
        }
        
        return upstreamData;
    }
    
    _extractWorkflowInputs(card) {
        const workflowData = card.aiConfig?.workflowData;
        if (!workflowData) return [];
        
        const graph = workflowData.workflow?.graph;
        if (!graph || !graph.nodes) return [];
        
        const startNode = graph.nodes.find(node => node.data?.type === 'start');
        if (!startNode) return [];
        
        const outputs = startNode.data.outputs || startNode.data.variables || [];
        
        return outputs.map(output => ({
            variable: output.variable,
            label: output.label,
            type: output.type,
            required: output.required,
            placeholder: output.placeholder,
            max_length: output.max_length,
            options: output.options
        }));
    }
    
    _bindWorkflowInputEvents(card) {
        const inputFields = document.querySelectorAll('.workflow-input-field');
        
        inputFields.forEach(field => {
            field.addEventListener('input', (e) => {
                const inputName = e.target.dataset.inputName;
                const value = e.target.value;
                
                if (!card.aiConfig) card.aiConfig = {};
                if (!card.aiConfig.workflowInputs) card.aiConfig.workflowInputs = {};
                
                card.aiConfig.workflowInputs[inputName] = value;
                
                console.log('[EditModal] 更新工作流输入:', {
                    inputName,
                    value: value.substring(0, 50) + (value.length > 50 ? '...' : '')
                });
            });
        });
    }

    _renderOutputTypePicker(card) {
        const outputTypeField = document.getElementById('edit-output-type-field');
        const outputTypeSelect = document.getElementById('edit-output-type');
        
        if (!outputTypeField || !outputTypeSelect) return;

        const cardType = card.type || getCardType(card);
        const isAICard = cardType === CardType.AI_PROMPT || cardType === CardType.AI_WORKFLOW;

        if (!isAICard) {
            outputTypeField.style.display = 'none';
            return;
        }

        outputTypeField.style.display = 'block';

        const currentOutputType = card.aiConfig?.outputType || 'auto';
        outputTypeSelect.value = currentOutputType;

        this._bindOutputTypeEvents(card);
    }

    _bindOutputTypeEvents(card) {
        const outputTypeSelect = document.getElementById('edit-output-type');
        if (!outputTypeSelect) return;

        outputTypeSelect.addEventListener('change', (e) => {
            const outputType = e.target.value;

            if (!card.aiConfig) card.aiConfig = {};
            card.aiConfig.outputType = outputType;

            console.log('[EditModal] 更新输出类型:', outputType);
        });
    }
}

export { EditModal };
