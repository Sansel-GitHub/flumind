/**
 * 模块名称：聚焦动画控制器
 * 职责：控制双击卡片时的平滑缩放和居中动画
 * 
 * 依赖：通过构造函数传入 board 实例
 * 
 * 使用方式：
 * const controller = new FocusAnimationController(board);
 * const targetView = controller.calculateTargetView(cardId);
 * controller.animateTo(targetView, callback);
 */
class FocusAnimationController {
    constructor(board) {
        this.board = board;
        this.isAnimating = false;
        this.animationDuration = 500;
        this.animationId = null;
    }

    calculateTargetView(cardId) {
        const card = this.board.cards.find(c => c.id === cardId);
        if (!card) return null;

        const cardEl = this.board.cardsLayer.querySelector(`[data-id="${cardId}"]`);
        if (!cardEl) return null;

        const containerRect = this.board.container.getBoundingClientRect();
        const viewportWidth = containerRect.width;
        const viewportHeight = containerRect.height;

        const cardWidth = cardEl.offsetWidth || card.width || 160;
        const cardHeight = cardEl.offsetHeight || 100;

        const padding = 100;
        const maxScaleX = (viewportWidth - padding * 2) / cardWidth;
        const maxScaleY = (viewportHeight - padding * 2) / cardHeight;
        
        let targetScale = Math.min(maxScaleX, maxScaleY);
        targetScale = Math.max(0.3, Math.min(3.0, targetScale));
        
        if (targetScale > 1.5) {
            targetScale = 1.5;
        }

        const cardCenterX = card.x + cardWidth / 2;
        const cardCenterY = card.y + cardHeight / 2;

        const targetOffsetX = viewportWidth / 2 - cardCenterX * targetScale;
        const targetOffsetY = viewportHeight / 2 - cardCenterY * targetScale;

        return {
            scale: targetScale,
            offsetX: targetOffsetX,
            offsetY: targetOffsetY
        };
    }

    animateTo(targetView, callback) {
        if (this.isAnimating) {
            this.cancel();
        }

        this.isAnimating = true;
        const startTime = performance.now();
        const startView = {
            scale: this.board.canvas.scale,
            offsetX: this.board.canvas.offsetX,
            offsetY: this.board.canvas.offsetY
        };

        const animate = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / this.animationDuration, 1);
            
            const easeOut = 1 - Math.pow(1 - progress, 3);

            this.board.canvas.scale = startView.scale + (targetView.scale - startView.scale) * easeOut;
            this.board.canvas.offsetX = startView.offsetX + (targetView.offsetX - startView.offsetX) * easeOut;
            this.board.canvas.offsetY = startView.offsetY + (targetView.offsetY - startView.offsetY) * easeOut;

            this.board.canvasRenderer.updateCanvasTransform();

            if (progress < 1) {
                this.animationId = requestAnimationFrame(animate);
            } else {
                this.isAnimating = false;
                this.animationId = null;
                if (callback) callback();
            }
        };

        this.animationId = requestAnimationFrame(animate);
    }

    cancel() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
        this.isAnimating = false;
    }
}

export { FocusAnimationController };
