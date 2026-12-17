/**
 * 模块名称：演示模式
 * 职责：管理演示模式的进入、退出、聚焦动画和聚光灯效果
 * 
 * 依赖：
 * - FocusAnimationController（聚焦动画控制器）
 * - SpotlightEffect（聚光灯效果）
 * - 通过构造函数传入 board 实例
 * 
 * 使用方式：
 * import { PresentationMode } from './modes/presentation-mode.js';
 * const presentation = new PresentationMode(board);
 * presentation.enter();  // 进入演示模式
 * presentation.exit();   // 退出演示模式
 */
import { FocusAnimationController } from '../animation/focus-animation.js';
import { SpotlightEffect } from '../effects/spotlight.js';

class PresentationMode {
    constructor(board) {
        this.board = board;
        this.isActive = false;
        this.spotlightEnabled = false;
        this.focusedCardId = null;
        this.savedViewState = null;
        
        this.focusAnimator = new FocusAnimationController(board);
        this.spotlight = new SpotlightEffect(board);
        
        this.controlsElement = null;
        this.hintsElement = null;
        this.hideControlsTimer = null;
        
        this.handleKeydown = this.handleKeydown.bind(this);
        this.handleMouseMove = this.handleMouseMove.bind(this);
        this.handleCardDoubleClick = this.handleCardDoubleClick.bind(this);
    }

    enter() {
        if (this.isActive) return;
        
        this.isActive = true;
        this.saveViewState();
        this.hideEditUI();
        this.createControlsUI();
        this.showShortcutHints();
        
        document.addEventListener('keydown', this.handleKeydown);
        document.addEventListener('mousemove', this.handleMouseMove);
        this.board.cardsLayer.addEventListener('dblclick', this.handleCardDoubleClick);
        
        this.spotlight.bindEvents();
        document.body.classList.add('presentation-mode');
        
        this.board.notification.show('🎬 已进入演示模式');
    }

    exit() {
        if (!this.isActive) return;
        
        this.isActive = false;
        this.clearFocus();
        this.restoreViewState();
        this.restoreEditUI();
        this.removeControlsUI();
        
        this.spotlight.destroy();
        this.spotlightEnabled = false;
        
        document.removeEventListener('keydown', this.handleKeydown);
        document.removeEventListener('mousemove', this.handleMouseMove);
        this.board.cardsLayer.removeEventListener('dblclick', this.handleCardDoubleClick);
        
        document.body.classList.remove('presentation-mode');
        
        this.board.notification.show('👋 已退出演示模式');
    }

    saveViewState() {
        this.savedViewState = {
            scale: this.board.canvas.scale,
            offsetX: this.board.canvas.offsetX,
            offsetY: this.board.canvas.offsetY
        };
    }

    restoreViewState() {
        if (this.savedViewState) {
            this.board.canvas.scale = this.savedViewState.scale;
            this.board.canvas.offsetX = this.savedViewState.offsetX;
            this.board.canvas.offsetY = this.savedViewState.offsetY;
            this.board.canvasRenderer.updateCanvasTransform();
            this.savedViewState = null;
        }
    }

    hideEditUI() {
        const toolbar = document.querySelector('.toolbar');
        if (toolbar) toolbar.style.display = 'none';
        
        const sidebar = document.getElementById('boards-sidebar');
        if (sidebar) sidebar.style.display = 'none';
        
        const navigator = document.getElementById('canvas-navigator');
        if (navigator) navigator.style.display = 'none';
        
        document.querySelectorAll('.connector').forEach(el => {
            el.style.visibility = 'hidden';
        });
        document.querySelectorAll('.card-resize-handle').forEach(el => {
            el.style.visibility = 'hidden';
        });
    }

    restoreEditUI() {
        const toolbar = document.querySelector('.toolbar');
        if (toolbar) toolbar.style.display = '';
        
        const navigator = document.getElementById('canvas-navigator');
        if (navigator) navigator.style.display = '';
        
        document.querySelectorAll('.connector').forEach(el => {
            el.style.visibility = '';
        });
        document.querySelectorAll('.card-resize-handle').forEach(el => {
            el.style.visibility = '';
        });
    }

    createControlsUI() {
        this.controlsElement = document.createElement('div');
        this.controlsElement.className = 'presentation-controls';
        this.controlsElement.innerHTML = `
            <button class="presentation-exit-btn" title="退出演示模式">
                <span>ESC 退出</span>
            </button>
        `;
        this.controlsElement.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 10001;
            transition: opacity 0.3s ease;
        `;
        
        const exitBtn = this.controlsElement.querySelector('.presentation-exit-btn');
        exitBtn.addEventListener('click', () => this.exit());
        
        document.body.appendChild(this.controlsElement);
        this.startHideControlsTimer();
    }

    removeControlsUI() {
        if (this.controlsElement) {
            this.controlsElement.remove();
            this.controlsElement = null;
        }
        if (this.hintsElement) {
            this.hintsElement.remove();
            this.hintsElement = null;
        }
        if (this.hideControlsTimer) {
            clearTimeout(this.hideControlsTimer);
            this.hideControlsTimer = null;
        }
    }

    showShortcutHints() {
        this.hintsElement = document.createElement('div');
        this.hintsElement.className = 'presentation-hints';
        this.hintsElement.innerHTML = `
            <div class="hints-content">
                <div class="hint-item"><kbd>ESC</kbd> 退出演示</div>
                <div class="hint-item"><kbd>L</kbd> 关灯/开灯</div>
                <div class="hint-item"><kbd>F</kbd> 全屏模式</div>
                <div class="hint-item"><kbd>0</kbd> 重置视图</div>
                <div class="hint-item"><kbd>双击</kbd> 聚焦卡片</div>
            </div>
        `;
        this.hintsElement.style.cssText = `
            position: fixed;
            bottom: 40px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(0, 0, 0, 0.8);
            color: white;
            padding: 16px 24px;
            border-radius: 12px;
            z-index: 10001;
            opacity: 1;
            transition: opacity 0.5s ease;
        `;
        
        document.body.appendChild(this.hintsElement);
        
        setTimeout(() => {
            if (this.hintsElement) {
                this.hintsElement.style.opacity = '0';
                setTimeout(() => {
                    if (this.hintsElement) {
                        this.hintsElement.remove();
                        this.hintsElement = null;
                    }
                }, 500);
            }
        }, 3000);
    }

    startHideControlsTimer() {
        if (this.hideControlsTimer) {
            clearTimeout(this.hideControlsTimer);
        }
        this.hideControlsTimer = setTimeout(() => {
            if (this.controlsElement) {
                this.controlsElement.style.opacity = '0';
            }
        }, 2000);
    }

    handleMouseMove() {
        if (this.controlsElement) {
            this.controlsElement.style.opacity = '1';
            this.startHideControlsTimer();
        }
    }

    handleKeydown(event) {
        if (!this.isActive) return;
        
        switch (event.key) {
            case 'Escape':
                event.preventDefault();
                this.exit();
                break;
            case 'l':
            case 'L':
                event.preventDefault();
                this.toggleSpotlight();
                break;
            case 'f':
            case 'F':
                event.preventDefault();
                this.toggleFullscreen();
                break;
            case '0':
                event.preventDefault();
                this.resetView();
                break;
        }
    }

    handleCardDoubleClick(event) {
        if (!this.isActive) return;
        
        const cardEl = event.target.closest('.card');
        if (!cardEl) return;
        
        event.preventDefault();
        event.stopPropagation();
        
        const cardId = cardEl.dataset.id;
        this.focusCard(cardId);
    }

    focusCard(cardId) {
        this.clearFocus();
        
        const targetView = this.focusAnimator.calculateTargetView(cardId);
        if (!targetView) return;
        
        this.focusAnimator.animateTo(targetView, () => {
            this.focusedCardId = cardId;
            const cardEl = this.board.cardsLayer.querySelector(`[data-id="${cardId}"]`);
            if (cardEl) {
                cardEl.classList.add('card-focused');
            }
        });
    }

    clearFocus() {
        this.focusAnimator.cancel();
        if (this.focusedCardId) {
            const cardEl = this.board.cardsLayer.querySelector(`[data-id="${this.focusedCardId}"]`);
            if (cardEl) {
                cardEl.classList.remove('card-focused');
            }
            this.focusedCardId = null;
        }
    }

    toggleSpotlight() {
        this.spotlightEnabled = this.spotlight.toggle();
        this.board.notification.show(this.spotlightEnabled ? '🌙 已关灯（聚光灯模式）' : '💡 已开灯（悬停高亮模式）');
    }

    toggleFullscreen() {
        if (this.board.apiManager?.localDesktop) {
            window.webkit.messageHandlers.storage.postMessage({ op: 'fullscreen' });
            return;
        }
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => {
                this.board.notification.show('⚠️ 无法进入全屏模式');
            });
        } else {
            document.exitFullscreen();
        }
    }

    resetView() {
        this.clearFocus();
        this.board.fitView();
    }
}

export { PresentationMode };
