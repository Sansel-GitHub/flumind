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

        const readOnlyWarning = () => {
            if (this.superBoard.showToast) {
                this.superBoard.showToast('⚠️ 只读模式，无法编辑');
            }
        };

        // 部分版本没有 clearAll 等编辑接口，仍需禁用其余操作。
        for (const method of [
            'createCard', 'deleteCard', 'openEditModal', 'duplicateCard',
            'clearAll', 'pasteCards', 'organizeCards', 'organizeCardsByGrid'
        ]) {
            if (typeof this.superBoard[method] !== 'function') continue;
            this.originalMethods[method] = this.superBoard[method];
            this.superBoard[method] = readOnlyWarning;
        }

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
