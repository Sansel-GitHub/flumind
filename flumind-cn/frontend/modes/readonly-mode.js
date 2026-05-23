/**
 * 模块名称：只读模式
 * 职责：管理只读模式的启用和禁用，禁用编辑功能
 * 
 * 依赖：通过构造函数传入 superBoard 实例
 * 
 * 使用方式：
 * const readOnly = new ReadOnlyMode(superBoard);
 * readOnly.enable();   // 启用只读模式
 * readOnly.disable();  // 禁用只读模式
 */
class ReadOnlyMode {
    constructor(superBoard) {
        this.superBoard = superBoard;
        this.isReadOnly = false;
        this.originalMethods = {};
    }

    enable() {
        if (this.isReadOnly) return;
        
        this.isReadOnly = true;
        console.log('[ReadOnly] 启用只读模式');

        this.showReadOnlyBanner();
        this.hideEditUI();
        this.disableEditEvents();
        document.body.classList.add('readonly-mode');
    }

    showReadOnlyBanner() {
        if (document.getElementById('readonly-banner')) return;

        const banner = document.createElement('div');
        banner.id = 'readonly-banner';
        banner.innerHTML = `
            <span>👁️ 只读模式 - 您正在查看分享的思维导图</span>
            <a href="${window.location.origin}" class="readonly-home-link">返回首页</a>
        `;
        document.body.prepend(banner);
    }

    hideEditUI() {
        const editButtons = [
            'saveCloudBtn',
            'shareBtn',
            'organizeBtn',
            'clearBtn',
            'myBoardsBtn'
        ];

        editButtons.forEach(id => {
            const btn = document.getElementById(id);
            if (btn) btn.style.display = 'none';
        });

        const organizeDropdown = document.querySelector('.organize-dropdown');
        if (organizeDropdown) organizeDropdown.style.display = 'none';

        const hint = document.querySelector('.toolbar-left .hint');
        if (hint) {
            hint.textContent = '滚动缩放 | 拖拽平移 | 只读模式';
        }
    }

    disableEditEvents() {
        if (!this.superBoard) return;

        this.originalMethods = {
            createCard: this.superBoard.createCard.bind(this.superBoard),
            deleteCard: this.superBoard.deleteCard.bind(this.superBoard),
            openEditModal: this.superBoard.openEditModal.bind(this.superBoard),
            duplicateCard: this.superBoard.duplicateCard.bind(this.superBoard),
            clearAll: this.superBoard.clearAll.bind(this.superBoard),
            pasteCards: this.superBoard.pasteCards.bind(this.superBoard),
            organizeCards: this.superBoard.organizeCards.bind(this.superBoard),
            organizeCardsByGrid: this.superBoard.organizeCardsByGrid.bind(this.superBoard)
        };

        const readOnlyWarning = () => {
            if (this.superBoard.showToast) {
                this.superBoard.showToast('⚠️ 只读模式，无法编辑');
            }
        };

        this.superBoard.createCard = readOnlyWarning;
        this.superBoard.deleteCard = readOnlyWarning;
        this.superBoard.openEditModal = readOnlyWarning;
        this.superBoard.duplicateCard = readOnlyWarning;
        this.superBoard.clearAll = readOnlyWarning;
        this.superBoard.pasteCards = readOnlyWarning;
        this.superBoard.organizeCards = readOnlyWarning;
        this.superBoard.organizeCardsByGrid = readOnlyWarning;

        this.superBoard.dragState.isDragging = false;
        
        this.disableKeyboardShortcuts();
    }

    disableKeyboardShortcuts() {
        this.keydownHandler = (e) => {
            if (e.key === 'n' || e.key === 'N' ||
                e.key === 'Delete' || e.key === 'Backspace' ||
                ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'v'))) {
                e.preventDefault();
                e.stopPropagation();
                if (this.superBoard.showToast) {
                    this.superBoard.showToast('⚠️ 只读模式，无法编辑');
                }
            }
        };

        document.addEventListener('keydown', this.keydownHandler, true);
    }

    disable() {
        if (!this.isReadOnly) return;

        this.isReadOnly = false;
        console.log('[ReadOnly] 禁用只读模式');

        const banner = document.getElementById('readonly-banner');
        if (banner) banner.remove();

        Object.keys(this.originalMethods).forEach(key => {
            this.superBoard[key] = this.originalMethods[key];
        });

        if (this.keydownHandler) {
            document.removeEventListener('keydown', this.keydownHandler, true);
        }

        document.body.classList.remove('readonly-mode');
    }
}

export { ReadOnlyMode };