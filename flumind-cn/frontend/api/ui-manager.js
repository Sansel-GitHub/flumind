/**
 * @module ui-manager.js
 * @description UI 状态管理和渲染模块
 *   1. 认证 UI 管理（登录/登出状态切换）
 *   2. 白板列表 UI 渲染
 *   3. 弹窗管理（反馈、推荐、捐赠等）
 *   4. 存储使用量 UI 更新
 * @入口 constructor
 * @核心能力 统一管理所有 UI 状态和弹窗显示/隐藏
 */

class UIManager {
    constructor(options = {}) {
        this.currentUser = null;
        
        this.onShowToast = options.onShowToast || null;
        this.onLoadBoard = options.onLoadBoard || null;
        this.onRenameBoard = options.onRenameBoard || null;
        this.onDuplicateBoard = options.onDuplicateBoard || null;
        this.onDeleteBoard = options.onDeleteBoard || null;
        this.onShareBoard = options.onShareBoard || null;
        this.onGetStorageStats = options.onGetStorageStats || null;
    }

    showAuthModal() {
        const modal = document.getElementById('auth-modal');
        if (modal) {
            modal.style.display = 'flex';
            const loginForm = document.getElementById('loginForm');
            const signupForm = document.getElementById('signupForm');
            if (loginForm) loginForm.style.display = 'block';
            if (signupForm) signupForm.style.display = 'none';
        }
    }

    hideAuthModal() {
        const modal = document.getElementById('auth-modal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    isAdmin(user) {
        if (!user || !user.email) return false;
        const adminEmails = ['sansel@zhiyubrand.com'];
        return adminEmails.includes(user.email.toLowerCase());
    }

    updateUIForLoggedInUser(user) {
        this.currentUser = user;
        
        const userInfoGuest = document.getElementById('userInfoGuest');
        const userInfoLogged = document.getElementById('userInfoLogged');
        const userEmailDisplay = document.getElementById('userEmailDisplay');
        
        if (userInfoGuest) userInfoGuest.style.display = 'none';
        if (userInfoLogged) userInfoLogged.style.display = 'block';
        if (userEmailDisplay && user) {
            userEmailDisplay.textContent = user.email;
        }

        const cloudButtons = document.querySelectorAll('.cloud-feature');
        cloudButtons.forEach(btn => btn.style.display = 'inline-flex');

        const saveCloudBtn = document.getElementById('saveCloudBtn');
        if (saveCloudBtn) saveCloudBtn.style.display = 'inline-flex';

        const newAIBoardBtn = document.getElementById('newAIBoardBtn');
        if (newAIBoardBtn && this.isAdmin(user)) {
            newAIBoardBtn.style.display = 'inline-block';
        }

        const timeManagerBtn = document.getElementById('timeManagerBtn');
        if (timeManagerBtn) {
            timeManagerBtn.style.display = 'inline-block';
        }

        const exportCsvBtn = document.getElementById('exportCsvBtn');
        if (exportCsvBtn && this.isAdmin(user)) {
            exportCsvBtn.style.display = 'inline-block';
        }

        this.updateMembershipUI();
    }

    updateUIForLoggedOutUser() {
        this.currentUser = null;
        
        const userInfoGuest = document.getElementById('userInfoGuest');
        const userInfoLogged = document.getElementById('userInfoLogged');
        
        if (userInfoGuest) userInfoGuest.style.display = 'block';
        if (userInfoLogged) userInfoLogged.style.display = 'none';

        const cloudButtons = document.querySelectorAll('.cloud-feature');
        cloudButtons.forEach(btn => btn.style.display = 'none');

        const saveCloudBtn = document.getElementById('saveCloudBtn');
        if (saveCloudBtn) saveCloudBtn.style.display = 'none';

        const timeManagerBtn = document.getElementById('timeManagerBtn');
        if (timeManagerBtn) timeManagerBtn.style.display = 'none';

        const exportCsvBtn = document.getElementById('exportCsvBtn');
        if (exportCsvBtn) exportCsvBtn.style.display = 'none';
    }

    renderBoardsList(boards, currentBoardId) {
        const boardsList = document.getElementById('boardsList');
        if (!boardsList) {
            console.error('[UIManager] 找不到 boardsList 元素');
            return;
        }

        if (!Array.isArray(boards)) {
            console.error('[UIManager] boards 不是数组:', boards);
            return;
        }

        if (boards.length === 0) {
            boardsList.innerHTML = `
                <div class="empty-boards">
                    <div class="empty-icon">📋</div>
                    <p>还没有白板</p>
                    <span class="empty-hint">点击上方按钮创建</span>
                </div>
            `;
            return;
        }

        boardsList.innerHTML = boards.map(board => `
            <div class="board-item ${board.id === currentBoardId ? 'active' : ''}" data-board-id="${board.id}">
                <div class="board-info" data-action="load-board" data-board-id="${board.id}">
                    <span class="board-title">
                        ${this.escapeHtml(board.title)}
                        ${board.isAIBoard === 1 || board.isAIBoard === true || board.is_ai_board === 1 || board.is_ai_board === true ? '<span class="ai-badge">🤖 AI</span>' : ''}
                    </span>
                    <span class="board-date">${this.formatDate(board.updatedAt)}</span>
                </div>
                <div class="board-actions">
                    <button class="board-action-btn" data-action="show-board-menu" data-board-id="${board.id}" data-title="${this.escapeHtml(board.title)}" title="更多操作">
                        ⋮
                    </button>
                </div>
            </div>
        `).join('');
    }

    showBoardMenu(boardId, title, event) {
        if (event) {
            event.stopPropagation();
        }
        
        const existingMenu = document.querySelector('.board-context-menu');
        if (existingMenu) existingMenu.remove();

        const menu = document.createElement('div');
        menu.className = 'board-context-menu';
        menu.innerHTML = `
            <button data-action="rename-board" data-board-id="${boardId}" data-title="${title}">重命名</button>
            <button data-action="duplicate-board" data-board-id="${boardId}">复制</button>
            <button data-action="share-board" data-board-id="${boardId}">分享</button>
            <button data-action="delete-board" data-board-id="${boardId}" data-title="${title}" class="danger">删除</button>
        `;
        document.body.appendChild(menu);
        
        if (event && event.target) {
            const btnRect = event.target.getBoundingClientRect();
            const menuRect = menu.getBoundingClientRect();
            
            let left = btnRect.left - menuRect.width - 8;
            let top = btnRect.top;
            
            if (left < 10) {
                left = btnRect.left;
                top = btnRect.bottom + 4;
            }
            
            if (top + menuRect.height > window.innerHeight - 10) {
                top = window.innerHeight - menuRect.height - 10;
            }
            
            menu.style.position = 'fixed';
            menu.style.left = `${left}px`;
            menu.style.top = `${top}px`;
        }

        setTimeout(() => {
            document.addEventListener('click', function closeMenu() {
                menu.remove();
                document.removeEventListener('click', closeMenu);
            });
        }, 0);
    }

    promptRenameBoard(boardId, currentTitle) {
        const newTitle = prompt('输入新名称:', currentTitle);
        if (newTitle && newTitle !== currentTitle) {
            if (this.onRenameBoard) {
                this.onRenameBoard(boardId, newTitle);
            }
        }
    }

    openBoardsSidebar() {
        const sidebar = document.getElementById('boards-sidebar');
        const canvasContainer = document.getElementById('canvas-container');
        
        if (sidebar) {
            sidebar.style.display = 'flex';
            sidebar.classList.add('show');
        }
        if (canvasContainer) {
            canvasContainer.classList.add('sidebar-open');
        }
    }

    closeBoardsSidebar() {
        const sidebar = document.getElementById('boards-sidebar');
        const canvasContainer = document.getElementById('canvas-container');
        
        if (sidebar) {
            sidebar.classList.remove('show');
            sidebar.style.display = 'none';
        }
        if (canvasContainer) {
            canvasContainer.classList.remove('sidebar-open');
        }
    }

    toggleBoardsSidebar() {
        const sidebar = document.getElementById('boards-sidebar');
        const isVisible = sidebar && (sidebar.style.display === 'flex' || sidebar.classList.contains('show'));
        
        if (isVisible) {
            this.closeBoardsSidebar();
        } else {
            this.openBoardsSidebar();
        }
    }

    updateMembershipUI() {
        const badge = document.getElementById('membershipBadge');
        const membershipLoading = document.getElementById('membershipLoading');
        const upgradeBtn = document.getElementById('upgradeBtn');
        const inviteSection = document.getElementById('userInviteSection');
        
        if (membershipLoading) membershipLoading.style.display = 'none';
        if (badge) badge.style.display = 'none';
        if (upgradeBtn) upgradeBtn.style.display = 'none';
        if (inviteSection) inviteSection.style.display = 'none';
        
        this.updateStorageUsageUI();
        this.updateCreditsUI();
    }

    async updateStorageUsageUI() {
        const section = document.getElementById('storageUsageSection');
        const textEl = document.getElementById('storageUsageText');
        const fillEl = document.getElementById('storageProgressFill');
        const percentEl = document.getElementById('storagePercentage');
        
        if (!section || !this.currentUser) {
            if (section) section.style.display = 'none';
            return;
        }
        
        try {
            let stats = null;
            if (this.onGetStorageStats) {
                stats = await this.onGetStorageStats();
            }
            
            if (stats) {
                section.style.display = 'block';
                
                if (textEl) {
                    textEl.textContent = `${stats.usedFormatted} / ${stats.quotaFormatted}`;
                }
                
                const percentage = stats.percentage || 0;
                if (fillEl) {
                    fillEl.style.width = `${Math.min(percentage, 100)}%`;
                    
                    fillEl.classList.remove('warning', 'danger');
                    if (percentage >= 95) {
                        fillEl.classList.add('danger');
                    } else if (percentage >= 80) {
                        fillEl.classList.add('warning');
                    }
                }
                
                if (percentEl) {
                    percentEl.textContent = `${percentage}%`;
                    percentEl.classList.remove('warning', 'danger');
                    if (percentage >= 95) {
                        percentEl.classList.add('danger');
                    } else if (percentage >= 80) {
                        percentEl.classList.add('warning');
                    }
                }
            } else {
                section.style.display = 'none';
            }
        } catch (error) {
            console.error('[UIManager] 更新存储使用量 UI 失败:', error);
            section.style.display = 'none';
        }
    }

    async updateCreditsUI() {
        const section = document.getElementById('creditsSection');
        if (section) {
            section.style.display = 'none';
        }
    }

    showUpgradeModal(currentCount, maxCount) {
        const modal = document.getElementById('upgrade-modal');
        if (!modal) return;
        
        modal.style.display = 'flex';
        
        const inviteCodeContent = document.getElementById('inviteCodeContent');
        if (inviteCodeContent) {
            inviteCodeContent.style.display = 'block';
        }
    }

    showFeedbackModal() {
        const modal = document.getElementById('feedback-modal');
        if (modal) {
            modal.style.display = 'flex';
            const content = document.getElementById('feedbackContent');
            const contact = document.getElementById('feedbackContact');
            const charCount = document.getElementById('feedbackCharCount');
            const submitBtn = document.getElementById('submitFeedback');
            
            if (content) content.value = '';
            if (contact) contact.value = '';
            if (charCount) charCount.textContent = '0';
            if (submitBtn) submitBtn.disabled = true;
            
            const bugRadio = document.querySelector('input[name="feedbackType"][value="bug"]');
            if (bugRadio) bugRadio.checked = true;
        }
    }

    hideFeedbackModal() {
        const modal = document.getElementById('feedback-modal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    showReferralModal() {
        if (!this.currentUser) {
            this._showToast('请先登录');
            this.showAuthModal();
            return;
        }

        const modal = document.getElementById('referral-modal');
        if (modal) {
            modal.style.display = 'flex';
        }
    }

    hideReferralModal() {
        const modal = document.getElementById('referral-modal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    showDonationModal() {
        const modal = document.getElementById('donation-modal');
        if (modal) {
            modal.style.display = 'flex';
        }
    }

    hideDonationModal() {
        const modal = document.getElementById('donation-modal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    renderReferralHistory(records) {
        const listEl = document.getElementById('referralHistoryList');
        if (!listEl) return;

        if (!records || records.length === 0) {
            listEl.innerHTML = '<div class="empty-history">暂无邀请记录</div>';
            return;
        }

        listEl.innerHTML = records.map(record => {
            const date = new Date(record.createdAt).toLocaleDateString('zh-CN');
            return `
                <div class="referral-history-item">
                    <div class="history-info">
                        <span class="history-email">${this.maskEmail(record.inviteeEmail)}</span>
                        <span class="history-date">${date}</span>
                    </div>
                    <div class="history-reward">+${record.rewardDays}天</div>
                </div>
            `;
        }).join('');
    }

    showOfflineIndicator(onRetry) {
        let offlineIndicator = document.getElementById('offline-indicator');
        if (offlineIndicator) return;
        
        offlineIndicator = document.createElement('div');
        offlineIndicator.id = 'offline-indicator';
        offlineIndicator.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: #ff9800;
            color: white;
            padding: 8px 16px;
            border-radius: 20px;
            font-size: 13px;
            z-index: 9999;
            display: flex;
            align-items: center;
            gap: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
        `;
        offlineIndicator.innerHTML = `
            <span>⚠️ 服务器连接断开，数据暂存本地</span>
            <button id="offline-retry-btn" style="
                background: white;
                color: #ff9800;
                border: none;
                border-radius: 10px;
                padding: 2px 10px;
                cursor: pointer;
                font-size: 12px;
                font-weight: bold;
            ">重试</button>
        `;
        document.body.appendChild(offlineIndicator);
        
        const retryBtn = document.getElementById('offline-retry-btn');
        if (retryBtn && onRetry) {
            retryBtn.onclick = () => onRetry(false);
        }
    }

    hideOfflineIndicator() {
        const offlineIndicator = document.getElementById('offline-indicator');
        if (offlineIndicator) {
            offlineIndicator.remove();
        }
        
        const dialog = document.getElementById('save-failed-dialog');
        if (dialog) dialog.remove();
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    formatDate(dateString) {
        const date = new Date(dateString);
        const now = new Date();
        const diff = now - date;
        
        if (diff < 60000) return '刚刚';
        if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
        if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
        if (diff < 604800000) return `${Math.floor(diff / 86400000)} 天前`;
        
        return date.toLocaleDateString('zh-CN');
    }

    maskEmail(email) {
        if (!email) return '***';
        const [name, domain] = email.split('@');
        if (name.length <= 2) {
            return `${name[0]}***@${domain}`;
        }
        return `${name.substring(0, 2)}***@${domain}`;
    }

    _showToast(message) {
        if (this.onShowToast) {
            this.onShowToast(message);
        }
    }
}

export { UIManager };
