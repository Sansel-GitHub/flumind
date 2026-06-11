/**
 * 模块名称：聚光灯效果
 * 职责：管理背景遮罩和鼠标跟随光圈
 * - 关灯模式（聚光灯）：背景变暗，鼠标位置有跟随的光圈
 * - 开灯模式：背景正常，鼠标悬停的卡片自动高亮描边
 * 
 * 依赖：通过构造函数传入 board 实例
 * 
 * 使用方式：
 * const spotlight = new SpotlightEffect(board);
 * spotlight.bindEvents();
 * spotlight.enable();  // 开启聚光灯
 * spotlight.disable(); // 关闭聚光灯
 */
class SpotlightEffect {
    constructor(board) {
        this.board = board;
        this.overlay = null;
        this.isEnabled = false;
        this.mouseX = 0;
        this.mouseY = 0;
        this.spotlightRadius = 200;
        this.hoveredCardEl = null;
        
        this.handleMouseMove = this.handleMouseMove.bind(this);
        this.handleCardHover = this.handleCardHover.bind(this);
    }

    createOverlay() {
        if (this.overlay) return;

        this.overlay = document.createElement('div');
        this.overlay.className = 'spotlight-overlay';
        this.overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            z-index: 9998;
            opacity: 0;
            transition: opacity 0.3s ease;
        `;
        this.updateSpotlightPosition();
        document.body.appendChild(this.overlay);
    }

    updateSpotlightPosition() {
        if (!this.overlay) return;
        
        this.overlay.style.background = `
            radial-gradient(
                circle ${this.spotlightRadius}px at ${this.mouseX}px ${this.mouseY}px,
                transparent 0%,
                transparent 60%,
                rgba(0, 0, 0, 0.3) 80%,
                rgba(0, 0, 0, 0.7) 100%
            )
        `;
    }

    handleMouseMove(e) {
        this.mouseX = e.clientX;
        this.mouseY = e.clientY;
        
        if (this.isEnabled) {
            this.updateSpotlightPosition();
        }
    }

    handleCardHover(e) {
        if (this.isEnabled) return;
        
        const cardEl = e.target.closest('.card');
        
        if (this.hoveredCardEl && this.hoveredCardEl !== cardEl) {
            this.hoveredCardEl.classList.remove('card-hover-highlight');
        }
        
        if (cardEl) {
            cardEl.classList.add('card-hover-highlight');
            this.hoveredCardEl = cardEl;
        } else {
            this.hoveredCardEl = null;
        }
    }

    enable() {
        if (!this.overlay) {
            this.createOverlay();
        }
        this.isEnabled = true;
        
        if (this.hoveredCardEl) {
            this.hoveredCardEl.classList.remove('card-hover-highlight');
            this.hoveredCardEl = null;
        }
        
        document.body.classList.add('spotlight-mode');
        
        requestAnimationFrame(() => {
            if (this.overlay) {
                this.overlay.style.opacity = '1';
            }
        });
    }

    disable() {
        if (this.overlay) {
            this.overlay.style.opacity = '0';
        }
        this.isEnabled = false;
        
        document.body.classList.remove('spotlight-mode');
    }

    toggle() {
        if (this.isEnabled) {
            this.disable();
        } else {
            this.enable();
        }
        return this.isEnabled;
    }

    bindEvents() {
        document.addEventListener('mousemove', this.handleMouseMove);
        if (this.board && this.board.cardsLayer) {
            this.board.cardsLayer.addEventListener('mouseover', this.handleCardHover);
        }
    }

    unbindEvents() {
        document.removeEventListener('mousemove', this.handleMouseMove);
        if (this.board && this.board.cardsLayer) {
            this.board.cardsLayer.removeEventListener('mouseover', this.handleCardHover);
        }
    }

    destroy() {
        this.unbindEvents();
        
        if (this.overlay) {
            this.overlay.remove();
            this.overlay = null;
        }
        
        if (this.hoveredCardEl) {
            this.hoveredCardEl.classList.remove('card-hover-highlight');
            this.hoveredCardEl = null;
        }
        
        document.body.classList.remove('spotlight-mode');
        
        this.isEnabled = false;
    }
}

export { SpotlightEffect };
