import { ServiceLocator } from '../core/service-locator.js';

export class BoardSidebar {
    renderBoardsList() {
        const boardsList = document.getElementById('boardsList');
        if (!boardsList) {
            console.error('[API] 找不到 boardsList 元素');
            return;
        }

        let userBoards = this.boardsList;

        // 确保 userBoards 是数组
        if (!Array.isArray(userBoards)) {
            console.error('[API] userBoards 不是数组:', userBoards);
            userBoards = [];
        }

        if (userBoards.length === 0) {
            boardsList.innerHTML = `
                <div class="empty-boards">
                    <div class="empty-icon">📋</div>
                    <p>还没有白板</p>
                    <span class="empty-hint">点击上方按钮创建</span>
                </div>
            `;
            return;
        }

        boardsList.innerHTML = userBoards.map(board => `
            <div class="board-item ${board.id === this.currentBoardId ? 'active' : ''}" data-board-id="${board.id}">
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
            <button data-action="rename-board" data-board-id="${boardId}" data-title="${this.escapeHtml(title)}">重命名</button>
            <button data-action="duplicate-board" data-board-id="${boardId}">复制</button>
            <button data-action="delete-board" data-board-id="${boardId}" data-title="${this.escapeHtml(title)}" class="danger">删除</button>
        `;
        document.body.appendChild(menu);

        // 定位菜单到按钮旁边
        if (event && event.target) {
            const btnRect = event.target.getBoundingClientRect();
            const menuRect = menu.getBoundingClientRect();

            // 默认显示在按钮左侧
            let left = btnRect.left - menuRect.width - 8;
            let top = btnRect.top;

            // 如果左侧空间不够，显示在按钮下方
            if (left < 10) {
                left = btnRect.left;
                top = btnRect.bottom + 4;
            }

            // 确保不超出屏幕底部
            if (top + menuRect.height > window.innerHeight - 10) {
                top = window.innerHeight - menuRect.height - 10;
            }

            menu.style.position = 'fixed';
            menu.style.left = `${left}px`;
            menu.style.top = `${top}px`;
        }

        // 点击其他地方关闭菜单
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
            this.renameBoard(boardId, newTitle);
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

        this.loadUserBoards();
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

    // ===== 工具函数 =====
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML.replace(/"/g, '&quot;');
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

    showSaveFireworks() {
        // 显示保存成功提示
        const indicator = document.createElement('div');
        indicator.className = 'save-indicator';
        indicator.textContent = '✓ 已保存';
        indicator.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #4CAF50;
            color: white;
            padding: 10px 20px;
            border-radius: 8px;
            z-index: 10000;
            animation: fadeInOut 2s ease-in-out;
        `;
        document.body.appendChild(indicator);
        setTimeout(() => indicator.remove(), 2000);

        // 创建礼炮效果
        this.createConfetti();
    }

    createConfetti() {
        const container = document.createElement('div');
        container.className = 'confetti-container';
        document.body.appendChild(container);

        const colors = ['#4CAF50', '#2196F3', '#FF9800', '#E91E63', '#9C27B0', '#00BCD4'];
        const confettiCount = 100;  // 增加一倍礼炮数量

        for (let i = 0; i < confettiCount; i++) {
            const confetti = document.createElement('div');
            confetti.className = 'confetti';
            confetti.style.cssText = `
                left: ${Math.random() * 100}%;
                background: ${colors[Math.floor(Math.random() * colors.length)]};
                animation-delay: ${Math.random() * 0.5}s;
                animation-duration: ${2 + Math.random() * 2}s;
                width: ${5 + Math.random() * 10}px;
                height: ${5 + Math.random() * 10}px;
                border-radius: ${Math.random() > 0.5 ? '50%' : '0'};
            `;
            container.appendChild(confetti);
        }

        // 3秒后移除礼炮容器
        setTimeout(() => container.remove(), 3500);
    }

}

export function initAPIEventListeners() {
    const getManager = () => ServiceLocator.has('api') ? ServiceLocator.get('api') : null;

    document.addEventListener('click', (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;

        const action = target.dataset.action;
        const manager = getManager();
        if (!manager) return;

        switch (action) {
            case 'copy-share-url':
                manager.copyShareUrl(target.dataset.url);
                break;
            case 'revoke-share':
                manager.revokeCurrentShare();
                break;
            case 'load-board':
                manager.loadBoard(target.dataset.boardId);
                break;
            case 'show-board-menu':
                manager.showBoardMenu(target.dataset.boardId, target.dataset.title, e);
                break;
            case 'rename-board':
                manager.promptRenameBoard(target.dataset.boardId, target.dataset.title);
                break;
            case 'duplicate-board':
                manager.duplicateBoard(target.dataset.boardId);
                break;
            case 'share-board':
                manager.generateAndCopyShare(target.dataset.boardId);
                break;
            case 'delete-board':
                manager.deleteBoard(target.dataset.boardId, target.dataset.title);
                break;
            case 'retry-save':
                manager.immediateSave(false);
                break;
        }
    });

    const myBoardsBtn = document.getElementById('myBoardsBtn');
    if (myBoardsBtn) {
        myBoardsBtn.onclick = () => {
            const manager = getManager();
            if (manager) manager.toggleBoardsSidebar();
        };
    }

    const newBoardBtn = document.getElementById('newBoardBtn');
    if (newBoardBtn) {
        newBoardBtn.onclick = () => {
            const manager = getManager();
            if (manager) manager.createNewBoard();
        };
    }

    const saveCloudBtn = document.getElementById('saveCloudBtn');
    if (saveCloudBtn) {
        saveCloudBtn.onclick = () => {
            const manager = getManager();
            if (manager) manager.immediateSave(true);
        };
    }

}
