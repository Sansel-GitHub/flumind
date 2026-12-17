/**
 * 模块名称：触摸手势管理器
 * 职责：处理触摸设备的各种手势（拖拽、缩放、双击、长按）
 * 
 * 依赖：通过构造函数传入 board 实例
 * 
 * 使用方式：
 * const touchManager = new TouchManager(board);
 * // 自动初始化，无需手动调用
 */
class TouchManager {
    constructor(board) {
        this.board = board;
        this.touches = new Map();
        this.gestureState = {
            type: null,
            startScale: 1,
            startDistance: 0,
            startCenter: { x: 0, y: 0 },
            startOffset: { x: 0, y: 0 },
            cardId: null,
            longPressTimer: null
        };
        
        this.LONG_PRESS_DURATION = 500;
        this.DOUBLE_TAP_DELAY = 300;
        this.MOVE_THRESHOLD = 10;
        
        this.lastTap = {
            time: 0,
            x: 0,
            y: 0,
            cardId: null
        };
        
        this.init();
    }
    
    init() {
        const container = this.board.container;
        
        container.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
        container.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
        container.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
        container.addEventListener('touchcancel', (e) => this.onTouchEnd(e), { passive: false });
        
        console.log('[TouchManager] 触摸手势管理器已初始化');
    }
    
    getDistance(touch1, touch2) {
        const dx = touch1.clientX - touch2.clientX;
        const dy = touch1.clientY - touch2.clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }
    
    getCenter(touch1, touch2) {
        return {
            x: (touch1.clientX + touch2.clientX) / 2,
            y: (touch1.clientY + touch2.clientY) / 2
        };
    }
    
    getCardAtPoint(x, y) {
        const elements = document.elementsFromPoint(x, y);
        for (const el of elements) {
            const card = el.closest('.card');
            if (card) {
                return card.dataset.id;
            }
        }
        return null;
    }
    
    clearLongPressTimer() {
        if (this.gestureState.longPressTimer) {
            clearTimeout(this.gestureState.longPressTimer);
            this.gestureState.longPressTimer = null;
        }
    }
    
    onTouchStart(e) {
        e.preventDefault();
        
        for (const touch of e.changedTouches) {
            this.touches.set(touch.identifier, {
                id: touch.identifier,
                startX: touch.clientX,
                startY: touch.clientY,
                currentX: touch.clientX,
                currentY: touch.clientY,
                startTime: Date.now()
            });
        }
        
        const touchCount = this.touches.size;
        
        if (touchCount === 1) {
            const touch = e.touches[0];
            const cardId = this.getCardAtPoint(touch.clientX, touch.clientY);
            
            const now = Date.now();
            const timeDiff = now - this.lastTap.time;
            const distDiff = Math.sqrt(
                Math.pow(touch.clientX - this.lastTap.x, 2) +
                Math.pow(touch.clientY - this.lastTap.y, 2)
            );
            
            if (timeDiff < this.DOUBLE_TAP_DELAY && distDiff < 30 && cardId && cardId === this.lastTap.cardId) {
                this.clearLongPressTimer();
                if (this.board.presentationMode?.isActive) {
                    this.board.presentationMode.focusCard(cardId);
                } else {
                    this.board.editModalHandler.openEditModal(cardId);
                }
                this.lastTap = { time: 0, x: 0, y: 0, cardId: null };
                return;
            }
            
            this.lastTap = {
                time: now,
                x: touch.clientX,
                y: touch.clientY,
                cardId: cardId
            };
            
            if (cardId && !this.board.presentationMode?.isActive) {
                this.gestureState.type = 'drag';
                this.gestureState.cardId = cardId;
                
                if (!this.board.selectedCards.has(cardId)) {
                    this.board.cardOperations.clearSelection();
                    this.board.cardOperations.selectCard(cardId);
                }
                
                const card = this.board.cards.find(c => c.id === cardId);
                if (card) {
                    this.gestureState.startOffset = { x: card.x, y: card.y };
                }
                
                this.gestureState.longPressTimer = setTimeout(() => {
                    if (this.gestureState.type === 'drag') {
                        this.gestureState.type = 'longpress';
                        this.board.showContextMenu(touch.clientX, touch.clientY, cardId);
                    }
                }, this.LONG_PRESS_DURATION);
            } else {
                this.gestureState.type = 'pan';
                this.gestureState.startOffset = {
                    x: this.board.canvas.offsetX,
                    y: this.board.canvas.offsetY
                };
                this.board.cardOperations.clearSelection();
            }
        } else if (touchCount === 2) {
            this.clearLongPressTimer();
            
            const touches = Array.from(this.touches.values());
            const touch1 = { clientX: touches[0].currentX, clientY: touches[0].currentY };
            const touch2 = { clientX: touches[1].currentX, clientY: touches[1].currentY };
            
            this.gestureState.type = 'pinch';
            this.gestureState.startDistance = this.getDistance(touch1, touch2);
            this.gestureState.startCenter = this.getCenter(touch1, touch2);
            this.gestureState.startScale = this.board.canvas.scale;
            this.gestureState.startOffset = {
                x: this.board.canvas.offsetX,
                y: this.board.canvas.offsetY
            };
            this.gestureState.cardId = null;
        }
    }
    
    onTouchMove(e) {
        e.preventDefault();
        
        for (const touch of e.changedTouches) {
            const stored = this.touches.get(touch.identifier);
            if (stored) {
                stored.currentX = touch.clientX;
                stored.currentY = touch.clientY;
            }
        }
        
        const touchCount = this.touches.size;
        
        if (touchCount === 1 && (this.gestureState.type === 'drag' || this.gestureState.type === 'pan')) {
            const touch = Array.from(this.touches.values())[0];
            const dx = touch.currentX - touch.startX;
            const dy = touch.currentY - touch.startY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance > this.MOVE_THRESHOLD) {
                this.clearLongPressTimer();
            }
            
            if (this.gestureState.type === 'drag' && this.gestureState.cardId) {
                const scale = this.board.canvas.scale;
                const newX = this.gestureState.startOffset.x + dx / scale;
                const newY = this.gestureState.startOffset.y + dy / scale;
                
                for (const cardId of this.board.selectedCards) {
                    const card = this.board.cards.find(c => c.id === cardId);
                    if (card) {
                        if (cardId === this.gestureState.cardId) {
                            card.x = newX;
                            card.y = newY;
                        }
                    }
                }
                this.board.renderCards();
                this.board.renderConnections();
            } else if (this.gestureState.type === 'pan') {
                this.board.canvas.offsetX = this.gestureState.startOffset.x + dx;
                this.board.canvas.offsetY = this.gestureState.startOffset.y + dy;
                this.board.canvasRenderer.updateCanvasTransform();
            }
        } else if (touchCount === 2 && this.gestureState.type === 'pinch') {
            const touches = Array.from(this.touches.values());
            const touch1 = { clientX: touches[0].currentX, clientY: touches[0].currentY };
            const touch2 = { clientX: touches[1].currentX, clientY: touches[1].currentY };
            
            const currentDistance = this.getDistance(touch1, touch2);
            const currentCenter = this.getCenter(touch1, touch2);
            
            const scaleRatio = currentDistance / this.gestureState.startDistance;
            let newScale = this.gestureState.startScale * scaleRatio;
            
            newScale = Math.max(0.1, Math.min(3, newScale));
            
            const container = this.board.container;
            const rect = container.getBoundingClientRect();
            const centerX = this.gestureState.startCenter.x - rect.left;
            const centerY = this.gestureState.startCenter.y - rect.top;
            
            const scaleChange = newScale / this.gestureState.startScale;
            const newOffsetX = centerX - (centerX - this.gestureState.startOffset.x) * scaleChange;
            const newOffsetY = centerY - (centerY - this.gestureState.startOffset.y) * scaleChange;
            
            const centerDx = currentCenter.x - this.gestureState.startCenter.x;
            const centerDy = currentCenter.y - this.gestureState.startCenter.y;
            
            this.board.canvas.scale = newScale;
            this.board.canvas.offsetX = newOffsetX + centerDx;
            this.board.canvas.offsetY = newOffsetY + centerDy;
            this.board.canvasRenderer.updateCanvasTransform();
        }
    }
    
    onTouchEnd(e) {
        for (const touch of e.changedTouches) {
            this.touches.delete(touch.identifier);
        }
        
        this.clearLongPressTimer();
        
        if (this.touches.size === 0) {
            if (this.gestureState.type === 'drag' && this.gestureState.cardId) {
                this.board.dataManager.saveToStorage();
            }
            
            this.gestureState.type = null;
            this.gestureState.cardId = null;
        } else if (this.touches.size === 1 && this.gestureState.type === 'pinch') {
            const touch = Array.from(this.touches.values())[0];
            this.gestureState.type = 'pan';
            this.gestureState.startOffset = {
                x: this.board.canvas.offsetX,
                y: this.board.canvas.offsetY
            };
            touch.startX = touch.currentX;
            touch.startY = touch.currentY;
        }
    }
}

export { TouchManager };
