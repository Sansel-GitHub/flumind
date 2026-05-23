/**
 * 模块名称：AI 追问对话框
 * 职责：显示追问对话框，收集用户输入和格式选择
 * 
 * 依赖：
 * - DOM 元素：#ai-expansion-modal 等对话框元素
 * - DebounceManager（防抖管理器）
 * 
 * 使用方式：
 * import { AIExpansionDialog } from './ai/expansion-dialog.js';
 * const dialog = new AIExpansionDialog();
 * dialog.show(card);
 */
import { DebounceManager } from '../utils/debounce.js';

class AIExpansionDialog {
    constructor() {
        this.modal = document.getElementById('ai-expansion-modal');
        this.closeBtn = document.getElementById('closeAIExpansionModal');
        this.nodeTitleEl = document.getElementById('aiExpansionNodeTitle');
        this.nodeContentEl = document.getElementById('aiExpansionNodeContent');
        this.questionInput = document.getElementById('aiExpansionQuestion');
        this.charCountEl = document.getElementById('aiExpansionCharCount');
        this.charWarningEl = document.getElementById('aiExpansionCharWarning');
        this.formatRadios = document.querySelectorAll('input[name="outputFormat"]');
        this.loadingEl = document.getElementById('aiExpansionLoading');
        this.errorEl = document.getElementById('aiExpansionError');
        this.cancelBtn = document.getElementById('cancelAIExpansion');
        this.generateBtn = document.getElementById('generateAIExpansion');
        
        this.currentCard = null;
        
        this.debounceManager = new DebounceManager();
        
        this.bindEvents();
    }
    
    bindEvents() {
        if (this.closeBtn) {
            this.closeBtn.addEventListener('click', () => this.hide());
        }
        
        if (this.cancelBtn) {
            this.cancelBtn.addEventListener('click', () => this.hide());
        }
        
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.modal && this.modal.style.display !== 'none') {
                this.hide();
            }
        });
        
        if (this.questionInput) {
            this.questionInput.addEventListener('input', () => {
                this.updateCharCount();
                
                this.debounceManager.debounce('validate-input', () => {
                    this.updateGenerateButton();
                }, 300);
            });
        }
        
        if (this.modal) {
            this.modal.addEventListener('click', (e) => {
                if (e.target === this.modal) {
                    this.hide();
                }
            });
        }
    }
    
    show(card) {
        if (!card) {
            console.error('[AIExpansionDialog] 节点对象为空');
            return;
        }
        
        this.currentCard = card;
        
        if (this.nodeTitleEl) {
            this.nodeTitleEl.textContent = card.title || '无标题';
        }
        
        if (this.nodeContentEl) {
            const content = card.content || '无内容';
            const summary = content.length > 100 ? content.substring(0, 100) + '...' : content;
            this.nodeContentEl.textContent = summary;
        }
        
        if (this.questionInput) {
            this.questionInput.value = '';
            this.questionInput.focus();
        }
        
        if (this.formatRadios && this.formatRadios.length > 0) {
            this.formatRadios[0].checked = true;
        }
        
        this.updateCharCount();
        this.updateGenerateButton();
        this.hideLoading();
        this.hideError();
        
        if (this.modal) {
            this.modal.style.display = 'flex';
        }
    }
    
    hide() {
        if (this.modal) {
            this.modal.style.display = 'none';
        }
        
        this.currentCard = null;
        this.hideLoading();
        this.hideError();
    }
    
    getQuestion() {
        if (!this.questionInput) {
            return '';
        }
        return this.questionInput.value.trim();
    }
    
    getOutputFormat() {
        if (!this.formatRadios) {
            return 'mindmap';
        }
        
        for (const radio of this.formatRadios) {
            if (radio.checked) {
                return radio.value;
            }
        }
        
        return 'mindmap';
    }
    
    validateInput() {
        const question = this.getQuestion();
        
        if (!question || question.length === 0) {
            return {
                valid: false,
                error: '请输入追问内容'
            };
        }
        
        if (question.length > 500) {
            return {
                valid: false,
                error: '追问内容不能超过 500 字符'
            };
        }
        
        return {
            valid: true,
            error: ''
        };
    }
    
    updateCharCount() {
        if (!this.questionInput || !this.charCountEl) {
            return;
        }
        
        const length = this.questionInput.value.length;
        this.charCountEl.textContent = length;
        
        if (this.charWarningEl) {
            if (length > 500) {
                this.charWarningEl.style.display = 'inline';
            } else {
                this.charWarningEl.style.display = 'none';
            }
        }
    }
    
    updateGenerateButton() {
        if (!this.generateBtn) {
            return;
        }
        
        const validation = this.validateInput();
        this.generateBtn.disabled = !validation.valid;
    }
    
    showLoading() {
        if (this.loadingEl) {
            this.loadingEl.style.display = 'flex';
        }
        
        if (this.generateBtn) {
            this.generateBtn.disabled = true;
            
            const btnText = this.generateBtn.querySelector('.btn-text');
            const btnLoading = this.generateBtn.querySelector('.btn-loading');
            if (btnText) btnText.style.display = 'none';
            if (btnLoading) btnLoading.style.display = 'inline-block';
        }
        
        this.hideError();
    }
    
    hideLoading() {
        if (this.loadingEl) {
            this.loadingEl.style.display = 'none';
        }
        
        if (this.generateBtn) {
            const btnText = this.generateBtn.querySelector('.btn-text');
            const btnLoading = this.generateBtn.querySelector('.btn-loading');
            if (btnText) btnText.style.display = 'inline';
            if (btnLoading) btnLoading.style.display = 'none';
            
            this.updateGenerateButton();
        }
    }
    
    showError(message) {
        if (!this.errorEl) {
            return;
        }
        
        const errorMessage = this.errorEl.querySelector('.error-message');
        if (errorMessage) {
            errorMessage.textContent = message;
        }
        
        this.errorEl.style.display = 'flex';
        this.hideLoading();
    }
    
    hideError() {
        if (this.errorEl) {
            this.errorEl.style.display = 'none';
        }
    }
    
    getCurrentCard() {
        return this.currentCard;
    }
}

export { AIExpansionDialog };
