/**
 * 模块名称：MindmapImporter
 */

import { TextParser } from '../utils/text-parser.js';
import { NodeGenerator } from '../layout/node-generator.js';
import { TreeLayout } from '../layout/tree-layout.js';
import { ServiceLocator } from '../core/service-locator.js';

class MindmapImporter {
    constructor(board, { supabaseManager } = {}) {
        this.board = board;
        this._supabaseManager = supabaseManager;
        this.importModal = null;
        this.importTextarea = null;
        this.importNodeCount = null;
        this.importDepthCount = null;
        this.confirmImportBtn = null;
        this.importRootCardId = null;
        this.textParser = null;
        this.nodeGenerator = null;
        this.treeLayout = null;
    }

    get supabaseManager() {
        if (this._supabaseManager) return this._supabaseManager;
        return ServiceLocator.has('supabase') ? ServiceLocator.get('supabase') : null;
    }

    initImportMindmapModal() {
        this.importModal = document.getElementById('import-mindmap-modal');
        this.importTextarea = document.getElementById('import-text');
        this.importNodeCount = document.getElementById('import-node-count');
        this.importDepthCount = document.getElementById('import-depth-count');
        this.confirmImportBtn = document.getElementById('confirmImport');
        this.importRootCardId = null;

        if (!this.importModal || !this.importTextarea) {
            console.warn('[SuperBoard] 导入思维导图弹窗元素未找到');
            return;
        }

        this.textParser = new TextParser();
        this.nodeGenerator = new NodeGenerator();
        this.treeLayout = new TreeLayout();

        document.getElementById('closeImportModal').addEventListener('click', () => this.hideImportMindmapModal());
        document.getElementById('cancelImport').addEventListener('click', () => this.hideImportMindmapModal());
        this.confirmImportBtn.addEventListener('click', () => this.executeImportMindmap());

        this.importModal.querySelector('.import-modal-backdrop').addEventListener('click', () => this.hideImportMindmapModal());

        this.importTextarea.addEventListener('input', () => this.updateImportPreview());

        this.importModal.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.hideImportMindmapModal();
                return;
            }
            
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                this.executeImportMindmap();
                return;
            }
            
            if (e.key === 'Tab') {
                e.preventDefault();
                e.stopPropagation();
                
                const textarea = this.importTextarea;
                const start = textarea.selectionStart;
                const end = textarea.selectionEnd;
                const value = textarea.value;
                
                textarea.value = value.substring(0, start) + '  ' + value.substring(end);
                textarea.selectionStart = textarea.selectionEnd = start + 2;
                
                this.updateImportPreview();
                return;
            }
            
            if (e.key === 'n' || e.key === 'N' ||
                e.key === 'Delete' || e.key === 'Backspace' ||
                ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D'))) {
                e.stopPropagation();
            }
        });
    }

    showImportMindmapModal(cardId) {
        const { cards, showToast } = this.board;
        
        const card = cards.find(c => c.id === cardId);
        if (!card) {
            showToast.call(this.board, '⚠️ 找不到卡片');
            return;
        }

        this.importRootCardId = cardId;

        const rootNameEl = document.getElementById('import-root-name');
        if (rootNameEl) {
            rootNameEl.textContent = card.title || '未命名卡片';
        }

        this.importTextarea.value = '';
        this.updateImportPreview();

        this.importModal.style.display = 'flex';
        this.importTextarea.focus();
    }

    hideImportMindmapModal() {
        this.importModal.style.display = 'none';
        this.importRootCardId = null;
    }

    updateImportPreview() {
        const text = this.importTextarea.value;
        const result = this.textParser.parse(text);

        this.importNodeCount.textContent = `${result.totalCount} 个节点`;
        this.importDepthCount.textContent = `${result.maxDepth} 层深度`;

        if (result.totalCount === 0) {
            this.confirmImportBtn.disabled = true;
        } else {
            this.confirmImportBtn.disabled = false;
        }
    }

    executeImportMindmap() {
        const { saveToHistory, saveToStorage, throttledUpdateNavigator, showToast } = this.board;
        
        const text = this.importTextarea.value;
        const result = this.textParser.parse(text);

        if (result.totalCount === 0) {
            showToast.call(this.board, '⚠️ 请输入有效文本');
            return;
        }

        if (result.totalCount > 100) {
            if (!confirm(`即将生成 ${result.totalCount} 个节点，可能影响性能。是否继续？`)) {
                return;
            }
        }

        saveToHistory.call(this.board);

        const generateResult = this.nodeGenerator.generate(
            result.nodes,
            this.importRootCardId,
            this.board,
            this.treeLayout
        );

        if (generateResult.success) {
            this.hideImportMindmapModal();

            saveToStorage.call(this.board);

            if (this.supabaseManager) {
                this.supabaseManager.triggerAutoSave();
            }

            throttledUpdateNavigator.call(this.board);

            showToast.call(this.board, `🌿 已生成 ${generateResult.cards.length} 个节点`);
        } else {
            showToast.call(this.board, `❌ ${generateResult.message}`);
        }
    }
}

export { MindmapImporter };
