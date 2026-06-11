/**
 * 模块名称：KeyboardManager
 */

import { ServiceLocator } from '../core/service-locator.js';

class KeyboardManager {
    constructor(board, deps = {}) {
        this.board = board;
        this._deps = deps;
    }
    
    get apiManager() {
        if (this._deps.apiManager) return this._deps.apiManager;
        return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
    }
    
    get supabaseManager() {
        if (this._deps.supabaseManager) return this._deps.supabaseManager;
        return ServiceLocator.has('supabase') ? ServiceLocator.get('supabase') : null;
    }

    onKeyDown(e) {
        const board = this.board;
        const {
            editModal,
            currentEditingCard,
            windowJustFocused,
            presentationMode,
            container,
            selectedCards,
            selectedConnection,
            isSpacePressed,
            selectedGroup,
            clipboard,
            clipboardCount,
            canvas,
            cards,
            cardsLayer
        } = board;

        if ((e.key === 's' || e.key === 'S') && (e.ctrlKey || e.metaKey)) {
            console.log('[Ctrl+S] 快捷键触发');
            e.preventDefault();
            e.stopPropagation();
            
            if (editModal && editModal.style.display === 'flex') {
                if (currentEditingCard && board.hasEditChanges()) {
                    board.saveEditModal();
                }
            }
            
            if (!this.apiManager || !this.apiManager.currentUser) {
                console.log('[Ctrl+S] 未登录');
                board.showToast('💡 请先登录');
                return;
            }
            
            console.log('[Ctrl+S] 开始保存');
            board.saveToStorage();
            if (this.apiManager) {
                this.apiManager.immediateSave(false);
            }
            board.showToast('💾 已保存到云端');
            return;
        }

        if (windowJustFocused && (e.ctrlKey || e.metaKey || e.altKey)) {
            console.log('[KeyDown] 忽略窗口切换时的快捷键:', e.key);
            return;
        }

        if (presentationMode && presentationMode.isActive) {
            return;
        }

        if (e.key === 'Shift') {
            container.style.cursor = 'crosshair';
        }

        if (e.key === 'Escape') {
            e.preventDefault();
            
            if (editModal && editModal.style.display === 'flex') {
                board.closeEditModal();
                return;
            }

            const sidebar = document.getElementById('boards-sidebar');
            if (sidebar && sidebar.classList.contains('show')) {
                if (this.supabaseManager) {
                    this.supabaseManager.closeBoardsSidebar();
                } else if (this.apiManager) {
                    this.apiManager.closeBoardsSidebar();
                } else {
                    sidebar.classList.remove('show');
                    sidebar.style.display = 'none';
                    const canvasContainer = document.getElementById('canvas-container');
                    if (canvasContainer) {
                        canvasContainer.classList.remove('sidebar-open');
                    }
                }
                return;
            }

            if (board.connectState && board.connectState.isConnecting) {
                board.cancelConnection();
                board.showToast('❌ 已取消连接');
                return;
            }

            if (board.dragState && board.dragState.isDragging) {
                board.forceClearDragState();
                board.showToast('❌ 已取消拖拽');
                return;
            }

            if (board.resizeState && board.resizeState.isResizing) {
                board.forceClearDragState();
                board.showToast('❌ 已取消调整大小');
                return;
            }

            if (board.panState && board.panState.isPanning) {
                board.forceClearDragState();
                board.showToast('❌ 已取消平移');
                return;
            }
            
            if (selectedCards.size > 0 || selectedConnection) {
                board.clearSelection();
                return;
            }
        }

        if (e.key === 'Enter' && e.shiftKey) {
            if (editModal && editModal.style.display === 'flex') {
                return;
            }
            
            if (document.activeElement.contentEditable === 'true') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            e.preventDefault();
            board.createSiblingCard();
            return;
        }

        if (e.key === ' ' && !isSpacePressed) {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
                return;
            }
            
            if (document.activeElement.contentEditable === 'true') {
                return;
            }

            e.preventDefault();
            board.isSpacePressed = true;
            container.classList.add('space-mode');
            console.log('[空格键] 已进入平移模式');
        }

        if (e.key === 'Delete' || e.key === 'Backspace') {
            if (document.activeElement.contentEditable === 'true') return;
            if (document.activeElement.tagName === 'INPUT') return;
            if (document.activeElement.tagName === 'TEXTAREA') return;

            e.preventDefault();

            if (selectedCards.size > 0) {
                [...selectedCards].forEach(cardId => board.deleteCard(cardId));
            }

            if (selectedConnection) {
                board.deleteConnection(selectedConnection);
            }
        }

        if (e.key === 'd' || e.key === 'D') {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();

                if (selectedCards.size > 0) {
                    board.duplicateSelectedCards();
                } else {
                    board.showToast('⚠️ 请先选择卡片');
                }
            }
        }

        if (e.key === 'c' || e.key === 'C') {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

            if (e.ctrlKey || e.metaKey) {
                if (selectedCards.size > 0) {
                    e.preventDefault();
                    board.copySelectedCards();
                }
            }
        }

        if (e.key === 'Enter') {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

            e.preventDefault();

            if (selectedCards.size === 1) {
                const cardId = [...selectedCards][0];
                board.openEditModal(cardId);
            } else if (selectedCards.size > 1) {
                board.showToast('⚠️ 请只选择一个卡片进行编辑');
            } else {
                board.showToast('⚠️ 请先选择一个卡片');
            }
        }

        if (e.key === 'n' || e.key === 'N') {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

            e.preventDefault();

            const centerX = (-canvas.offsetX + window.innerWidth / 2) / canvas.scale - 125;
            const centerY = (-canvas.offsetY + window.innerHeight / 2) / canvas.scale - 100;

            const newCard = board.createCard(centerX, centerY);
            
            board.selectCard(newCard.id);
        }

        if (e.key === 'Tab') {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

            e.preventDefault();

            if (selectedCards.size === 1) {
                const cardId = [...selectedCards][0];
                const sourceCard = cards.find(c => c.id === cardId);

                if (sourceCard) {
                    const cardEl = cardsLayer.querySelector(`[data-id="${cardId}"]`);
                    const cardWidth = cardEl ? cardEl.offsetWidth : 250;

                    const newX = sourceCard.x + cardWidth + 90;
                    const newY = sourceCard.y;

                    const parentColor = sourceCard.color || 'default';

                    const newCard = board.createCard(newX, newY, {
                        title: '',
                        content: '',
                        color: parentColor
                    });

                    const parentGroups = board.getGroupsByCardId(sourceCard.id);
                    if (parentGroups.length > 0) {
                        parentGroups.forEach(group => {
                            board.addCardToGroup(newCard.id, group.id);
                        });
                        console.log(`[Tab创建] 新卡片继承了 ${parentGroups.length} 个编组`);
                    }

                    board.createConnection(
                        sourceCard.id,
                        newCard.id,
                        'right',
                        'left'
                    );

                    board.selectCard(newCard.id);

                    board.showToast('✨ 已创建并连接卡片');
                }
            } else if (selectedCards.size === 0) {
                board.showToast('💡 先选中一张卡片，再按 Tab');
            } else {
                board.showToast('💡 只能选中一张卡片使用 Tab');
            }
        }

        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            e.preventDefault();
            board.selectCardByDirection(e.key);
            return;
        }

        if ((e.key === 'l' || e.key === 'L') && (e.ctrlKey || e.metaKey) && e.shiftKey) {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            e.preventDefault();
            board.organizeCardsByGrid();
            return;
        }

        if (e.key === '0' && (e.ctrlKey || e.metaKey)) {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            e.preventDefault();
            board.fitView();
            return;
        }

        if ((e.key === 'g' || e.key === 'G') && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            e.preventDefault();
            
            if (selectedCards.size < 2) {
                board.showToast('💡 请先选中至少 2 张卡片');
                return;
            }
            
            const canCreate = board.canCreateNewGroup(Array.from(selectedCards));
            if (!canCreate.allowed) {
                board.showToast(`⚠️ ${canCreate.reason}`);
                return;
            }
            
            board.createGroup(Array.from(selectedCards));
            return;
        }

        if ((e.key === 'g' || e.key === 'G') && (e.ctrlKey || e.metaKey) && e.shiftKey) {
            if (document.activeElement.contentEditable === 'true') return;
            if (editModal && editModal.style.display === 'flex') return;
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            e.preventDefault();
            
            if (!selectedGroup) {
                board.showToast('💡 请先选中一个分组');
                return;
            }
            
            board.deleteGroup(selectedGroup);
            
            return;
        }
    }

    onKeyUp(e) {
        const board = this.board;
        const { container } = board;

        if (e.key === 'Shift') {
            container.style.cursor = '';
        }

        if (e.key === ' ') {
            board.isSpacePressed = false;
            container.classList.remove('space-mode');
            console.log('[空格键] 已退出平移模式');
        }
    }

    async onPaste(e) {
        const board = this.board;
        const {
            presentationMode,
            editModal,
            selectedCards,
            clipboard,
            clipboardCount,
            canvas,
            cardsLayer
        } = board;

        if (presentationMode && presentationMode.isActive) {
            return;
        }

        if (document.activeElement.contentEditable === 'true') return;
        if (document.activeElement.tagName === 'INPUT') return;
        if (document.activeElement.tagName === 'TEXTAREA') return;

        const items = e.clipboardData?.items;
        if (!items) return;

        let hasImage = false;
        let imageItem = null;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf('image') !== -1) {
                hasImage = true;
                imageItem = items[i];
                break;
            }
        }

        const hasCards = clipboard && clipboardCount > 0;

        if (hasImage && imageItem) {
            e.preventDefault();

            const file = imageItem.getAsFile();
            if (file) {
                try {
                    console.log('[Instant Paste] 开始即时粘贴流程');

                    board.showToast('📦 正在压缩图片...');
                    const compressedFile = await board.compressImage(file, 0.8, 1920);

                    const tempUrl = URL.createObjectURL(compressedFile);
                    console.log('[Instant Paste] 临时 URL 已生成:', tempUrl);

                    const img = new Image();
                    img.onload = () => {
                        const naturalWidth = img.naturalWidth;
                        const naturalHeight = img.naturalHeight;
                        const naturalRatio = naturalWidth / naturalHeight;

                        let initWidth = naturalWidth;
                        let initHeight = naturalHeight;

                        const maxWidth = 600;
                        const maxHeight = 800;

                        if (initWidth > maxWidth || initHeight > maxHeight) {
                            const scaleFactor = Math.min(maxWidth / initWidth, maxHeight / initHeight);
                            initWidth = initWidth * scaleFactor;
                            initHeight = initHeight * scaleFactor;
                        }

                        const minSize = 20;
                        if (initWidth < minSize) {
                            initWidth = minSize;
                            initHeight = initWidth / naturalRatio;
                        }
                        if (initHeight < minSize) {
                            initHeight = minSize;
                            initWidth = initHeight * naturalRatio;
                        }

                        initWidth = Math.round(initWidth);
                        initHeight = Math.round(initHeight);

                        const centerX = (-canvas.offsetX + window.innerWidth / 2) / canvas.scale - initWidth / 2;
                        const centerY = (-canvas.offsetY + window.innerHeight / 2) / canvas.scale - initHeight / 2;

                        const card = board.createCard(centerX, centerY, {
                            title: '',
                            image: tempUrl,
                            content: '',
                            width: initWidth,
                            height: initHeight
                        });

                        board.selectCard(card.id);

                        const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
                        if (cardEl) {
                            cardEl.classList.add('uploading');
                            console.log('[Instant Paste] ✓ 卡片已创建，添加上传中样式');
                        } else {
                            console.warn('[Instant Paste] ⚠️ 卡片DOM未找到');
                        }

                        board.showToast('✅ 图片已添加！正在上传...');

                        board.uploadImageToStorageInBackground(compressedFile, card);
                        
                        navigator.clipboard.writeText('').then(() => {
                            console.log('[Paste] 已清空系统剪贴板');
                        }).catch(err => {
                            console.log('[Paste] 清空剪贴板失败（可忽略）:', err.message);
                        });
                    };

                    img.src = tempUrl;

                } catch (error) {
                    console.error('[SuperBoard] 图片处理失败:', error);
                    board.showToast('❌ 图片处理失败: ' + error.message);
                }
            }
            return;
        }
        
        if (hasCards && !hasImage) {
            e.preventDefault();
            board.pasteCards();
            console.log('[Paste] 粘贴卡片');
        }
    }
}

export { KeyboardManager };
