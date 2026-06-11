import { PermissionChecker } from '../utils/permission-checker.js';

export class UIController {
    constructor(board) {
        this.board = board;
    }

    initDarkMode() {
        const savedPreference = localStorage.getItem('darkMode');
        const shouldBeDark = savedPreference === 'true';
        
        if (document.documentElement.classList.contains('dark-mode')) {
            document.documentElement.classList.remove('dark-mode');
        }
        
        if (shouldBeDark) {
            document.body.classList.add('dark-mode');
            const btn = document.getElementById('darkModeBtn');
            if (btn) btn.textContent = '开灯';
        }
    }

    toggleDarkMode() {
        const isDark = document.body.classList.contains('dark-mode');
        
        if (isDark) {
            document.body.classList.remove('dark-mode');
            localStorage.setItem('darkMode', 'false');
            const btn = document.getElementById('darkModeBtn');
            if (btn) btn.textContent = '关灯';
        } else {
            document.body.classList.add('dark-mode');
            localStorage.setItem('darkMode', 'true');
            const btn = document.getElementById('darkModeBtn');
            if (btn) btn.textContent = '开灯';
        }
        
        this.board.canvasRenderer?.updateCanvasTransform();
    }

    updateAIButtonVisibility() {
        const aiGenerateBtn = document.getElementById('aiGenerateBtn');
        
        if (!aiGenerateBtn) {
            console.log('[AI] AI 生成按钮元素未找到');
            return;
        }

        const user = this.board.getCurrentUser();
        const board = this.board.currentBoard ?? this.board.currentBoard;

        console.log('[AI] 检查 AI 按钮可见性:', {
            user: user?.email,
            board: board,
            isAIBoard: board?.isAIBoard || board?.is_ai_board,
            isAdmin: PermissionChecker.isAdmin(user?.email)
        });

        const canUse = PermissionChecker.canUseAIFeature(user);
        
        console.log('[AI] AI 按钮可见性结果:', canUse);
        aiGenerateBtn.style.display = canUse ? 'inline-block' : 'none';
    }

    organizeCards() {
        if (this.board.layoutManager) {
            return this.board.layoutManager.organizeCards();
        }
        console.warn('[App] LayoutManager 未初始化');
    }

    organizeCardsByGrid() {
        if (this.board.layoutManager) {
            return this.board.layoutManager.organizeCardsByGrid();
        }
        console.warn('[App] LayoutManager 未初始化');
    }
}
