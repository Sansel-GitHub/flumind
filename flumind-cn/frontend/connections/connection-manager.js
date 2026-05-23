/**
 * 模块名称：ConnectionManager
 * 职责：连接管理相关方法（纯 ES6 模块）
 * 
 * 依赖：
 * - board.connectState: 连接状态
 * - board.cardsLayer: 卡片层 DOM
 * - board.connections: 连接数组
 * - board.cards: 卡片数组
 * - board.connectorDragState: 连接点拖拽状态
 * - board.connectionsLayer: 连接层 DOM
 * - board.container: 容器 DOM
 * - board.canvas: 画布状态
 * - board.connIdCounter: 连接ID计数器
 * - board.lineStyle: 线条样式
 * - board.selectedConnection: 选中的连接
 * - board.supabaseManager: Supabase 管理器
 * - board.saveToStorage(): 方法
 * - board.throttledUpdateNavigator(): 方法
 * - board.clearSelection(): 方法
 * - board.updateConnectionSelection(): 方法
 * - board.showToast(): 方法
 * 
 * 使用方式：
 * import { ConnectionManager } from './connections/connection-manager.js';
 * const connectionManager = new ConnectionManager(board);
 * connectionManager.startConnection(cardId, position);
 */

class ConnectionManager {
    constructor(board) {
        this.board = board;
    }

    startConnection(cardId, position) {
        this.board.connectState = {
            isConnecting: true,
            fromCardId: cardId,
            fromPosition: position,
            currentMouseX: 0,
            currentMouseY: 0,
            hoveredCardId: null
        };

        const cardEl = this.board.cardsLayer.querySelector(`[data-id="${cardId}"]`);
        cardEl.classList.add('connecting');
    }

    completeConnection(toCardId, toPosition) {
        const { connectState, connections, cards } = this.board;
        
        if (!connectState.isConnecting) return;
        if (connectState.fromCardId === toCardId) return;

        const exists = connections.some(c =>
            c.from === connectState.fromCardId && c.to === toCardId
        );

        if (!exists) {
            const fromCard = cards.find(c => c.id === connectState.fromCardId);
            const toCard = cards.find(c => c.id === toCardId);

            const optimalFromPos = connectState.fromPosition || this.calculateOptimalPosition(fromCard, toCard);
            const optimalToPos = toPosition || this.calculateOptimalPosition(toCard, fromCard);

            this.createConnection(
                connectState.fromCardId,
                toCardId,
                optimalFromPos,
                optimalToPos
            );
        }

        this.cancelConnection();
    }

    cancelConnection() {
        const { connectState, cardsLayer, connectionsLayer, connectorDragState } = this.board;
        
        if (connectState.fromCardId) {
            const cardEl = cardsLayer.querySelector(`[data-id="${connectState.fromCardId}"]`);
            if (cardEl) cardEl.classList.remove('connecting');
        }

        if (connectState.hoveredCardId) {
            const hoveredEl = cardsLayer.querySelector(`[data-id="${connectState.hoveredCardId}"]`);
            if (hoveredEl) hoveredEl.classList.remove('connection-target');
        }

        this.board.connectState = {
            isConnecting: false,
            fromCardId: null,
            fromPosition: null,
            currentMouseX: 0,
            currentMouseY: 0,
            hoveredCardId: null
        };

        this.board.connectorDragState = null;

        const tempLine = connectionsLayer.querySelector('.connection-temp');
        if (tempLine) tempLine.remove();
    }

    detectHoveredCard(mouseX, mouseY) {
        const { container, canvas, cards, connectState, cardsLayer } = this.board;
        
        const containerRect = container.getBoundingClientRect();
        const canvasX = (mouseX - containerRect.left - canvas.offsetX) / canvas.scale;
        const canvasY = (mouseY - containerRect.top - canvas.offsetY) / canvas.scale;

        for (const card of cards) {
            if (card.id === connectState.fromCardId) continue;

            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (!cardEl) continue;

            const width = cardEl.offsetWidth || 250;
            const height = cardEl.offsetHeight || 150;

            const padding = 50;
            if (canvasX >= card.x - padding &&
                canvasX <= card.x + width + padding &&
                canvasY >= card.y - padding &&
                canvasY <= card.y + height + padding) {
                return card.id;
            }
        }

        return null;
    }

    calculateOptimalPosition(sourceCard, targetCard, sourceEl = null, targetEl = null) {
        const { cardsLayer } = this.board;
        
        if (!sourceCard || !targetCard) return 'right';

        if (!sourceEl) {
            sourceEl = cardsLayer.querySelector(`[data-id="${sourceCard.id}"]`);
        }
        if (!targetEl) {
            targetEl = cardsLayer.querySelector(`[data-id="${targetCard.id}"]`);
        }

        if (!sourceEl || !targetEl) return 'right';

        const sourceWidth = sourceEl.offsetWidth || 200;
        const sourceHeight = sourceEl.offsetHeight || 150;
        const targetWidth = targetEl.offsetWidth || 200;
        const targetHeight = targetEl.offsetHeight || 150;

        const sourceRect = {
            left: sourceCard.x,
            right: sourceCard.x + sourceWidth,
            top: sourceCard.y,
            bottom: sourceCard.y + sourceHeight
        };

        const targetRect = {
            left: targetCard.x,
            right: targetCard.x + targetWidth,
            top: targetCard.y,
            bottom: targetCard.y + targetHeight
        };

        const gapRight = targetRect.left - sourceRect.right;
        const gapLeft = sourceRect.left - targetRect.right;
        const gapBottom = targetRect.top - sourceRect.bottom;
        const gapTop = sourceRect.top - targetRect.bottom;

        const positiveGaps = [];
        if (gapBottom > 0) positiveGaps.push({ direction: 'bottom', gap: gapBottom });
        if (gapTop > 0) positiveGaps.push({ direction: 'top', gap: gapTop });
        if (gapRight > 0) positiveGaps.push({ direction: 'right', gap: gapRight });
        if (gapLeft > 0) positiveGaps.push({ direction: 'left', gap: gapLeft });

        if (positiveGaps.length > 0) {
            const verticalGaps = positiveGaps.filter(g => g.direction === 'top' || g.direction === 'bottom');
            const horizontalGaps = positiveGaps.filter(g => g.direction === 'left' || g.direction === 'right');

            if (verticalGaps.length > 0) {
                verticalGaps.sort((a, b) => b.gap - a.gap);
                return verticalGaps[0].direction;
            }

            if (horizontalGaps.length > 0) {
                horizontalGaps.sort((a, b) => b.gap - a.gap);
                return horizontalGaps[0].direction;
            }
        }

        const sourceCenterX = sourceCard.x + sourceWidth / 2;
        const sourceCenterY = sourceCard.y + sourceHeight / 2;
        const targetCenterX = targetCard.x + targetWidth / 2;
        const targetCenterY = targetCard.y + targetHeight / 2;

        const dx = targetCenterX - sourceCenterX;
        const dy = targetCenterY - sourceCenterY;

        if (Math.abs(dy) >= Math.abs(dx)) {
            return dy > 0 ? 'bottom' : 'top';
        } else {
            return dx > 0 ? 'right' : 'left';
        }
    }

    createConnection(fromId, toId, fromPos, toPos, options = {}) {
        const { connections, cardsLayer, connectionsLayer, lineStyle, supabaseManager } = this.board;
        
        const id = `conn-${this.board.connIdCounter++}`;
        const connection = {
            id: id,
            from: fromId,
            to: toId,
            fromPosition: fromPos,
            toPosition: toPos
        };

        this.board.connections.push(connection);
        this.renderConnection(connection);
        
        if (!options.skipSave) {
            this.board.dataManager.saveToStorage();

            if (supabaseManager) {
                supabaseManager.triggerAutoSave();
            }

            this.board.canvasNavigator.throttledUpdateNavigator();
        }

        return connection;
    }

    renderConnection(conn) {
        const { cards, cardsLayer, connectionsLayer, lineStyle } = this.board;
        
        const fromCard = cards.find(c => c.id === conn.from);
        const toCard = cards.find(c => c.id === conn.to);
        if (!fromCard || !toCard) return;

        if (conn._renderPending) {
            console.log('[Connection] 跳过重复渲染请求:', conn.id);
            return;
        }
        conn._renderPending = true;

        const tryRender = (attempt = 0) => {
            const fromCardEl = cardsLayer.querySelector(`[data-id="${fromCard.id}"]`);
            const toCardEl = cardsLayer.querySelector(`[data-id="${toCard.id}"]`);

            // 即使卡片元素存在但尺寸为0，也使用默认尺寸
            const fromWidth = fromCardEl ? fromCardEl.offsetWidth || 250 : 250;
            const fromHeight = fromCardEl ? fromCardEl.offsetHeight || 150 : 150;
            const toWidth = toCardEl ? toCardEl.offsetWidth || 250 : 250;
            const toHeight = toCardEl ? toCardEl.offsetHeight || 150 : 150;

            const fromHasSize = fromWidth > 0 && fromHeight > 0;
            const toHasSize = toWidth > 0 && toHeight > 0;

            if (!fromHasSize || !toHasSize) {
                if (attempt < 30) { // 减少尝试次数，提高响应速度
                    requestAnimationFrame(() => tryRender(attempt + 1));
                } else {
                    console.warn('[Connection] 卡片渲染超时，使用默认尺寸渲染连接:', {
                        connId: conn.id,
                        from: fromCard.id,
                        to: toCard.id,
                        fromHasSize,
                        toHasSize,
                        defaultSize: { width: 250, height: 150 }
                    });
                    // 使用默认尺寸继续渲染
                    const fromPoint = { x: fromCard.x + 125, y: fromCard.y + 75 };
                    const toPoint = { x: toCard.x + 125, y: toCard.y + 75 };
                    this.renderConnectionPath(conn, fromPoint, toPoint, 'right', 'left');
                    conn._renderPending = false;
                    return;
                }
                return;
            }

            const optimalFromPos = this.calculateOptimalPosition(fromCard, toCard);
            const optimalToPos = this.calculateOptimalPosition(toCard, fromCard);

            const fromPoint = this.getCardConnectorPoint(fromCard, optimalFromPos, fromCardEl);
            const toPoint = this.getCardConnectorPoint(toCard, optimalToPos, toCardEl);

            if (!isFinite(fromPoint.x) || !isFinite(fromPoint.y) || !isFinite(toPoint.x) || !isFinite(toPoint.y)) {
                console.warn('[Connection] 无效的坐标:', fromPoint, toPoint);
                conn._renderPending = false;
                return;
            }

            if (conn.element && conn.element.remove) {
                conn.element.remove();
            }
            if (conn.hitbox && conn.hitbox.remove) {
                conn.hitbox.remove();
            }

            const existingElements = connectionsLayer.querySelectorAll(`[data-id="${conn.id}"]`);
            existingElements.forEach(el => el.remove());

            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.classList.add('connection');
            path.dataset.id = conn.id;
            path.dataset.connectionId = conn.id;
            path.setAttribute('d', this.createPathData(fromPoint, toPoint, optimalFromPos, optimalToPos));
            
            if (lineStyle === 'dashed') {
                path.setAttribute('stroke-dasharray', '8, 4');
            }

            if (conn._aiAnimating) {
                path.classList.add('ai-active');
            }

            const hitbox = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            hitbox.classList.add('connection-hitbox');
            hitbox.dataset.id = conn.id;
            hitbox.dataset.connectionId = conn.id;
            hitbox.setAttribute('d', this.createPathData(fromPoint, toPoint, optimalFromPos, optimalToPos));

            hitbox.addEventListener('click', (e) => {
                console.log('[连线点击] Hitbox被点击:', conn.id);
                e.stopPropagation();
                this.selectConnection(conn.id);
            });

            hitbox.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.selectConnection(conn.id);
                this.board.notification.show('🔗 已选中连线，按 Delete 删除');
            });

            path.addEventListener('click', (e) => {
                console.log('[连线点击] 实际线条被点击:', conn.id);
                e.stopPropagation();
                this.selectConnection(conn.id);
            });

            path.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.selectConnection(conn.id);
                this.board.notification.show('🔗 已选中连线，按 Delete 删除');
            });

            connectionsLayer.appendChild(hitbox);
            connectionsLayer.appendChild(path);
            conn.element = path;
            conn.hitbox = hitbox;
            conn._renderPending = false;

            console.log('[Connection] ✓ 智能渲染成功:', {
                connId: conn.id,
                from: fromCard.id,
                to: toCard.id,
                fromPos: optimalFromPos,
                toPos: optimalToPos,
                fromPoint: `${Math.round(fromPoint.x)},${Math.round(fromPoint.y)}`,
                toPoint: `${Math.round(toPoint.x)},${Math.round(toPoint.y)}`
            });
        };

        requestAnimationFrame(() => tryRender(0));
    }

    getCardConnectorPoint(card, position, cardEl = null) {
        const { cardsLayer } = this.board;
        
        if (!cardEl) {
            cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
        }
        if (!cardEl) return { x: card.x, y: card.y };

        const width = cardEl.offsetWidth || 250;
        const height = cardEl.offsetHeight || 150;

        const rect = { x: card.x, y: card.y, width, height };

        switch (position) {
            case 'top':    return { x: rect.x + rect.width / 2, y: rect.y };
            case 'right':  return { x: rect.x + rect.width, y: rect.y + rect.height / 2 };
            case 'bottom': return { x: rect.x + rect.width / 2, y: rect.y + rect.height };
            case 'left':   return { x: rect.x, y: rect.y + rect.height / 2 };
            default:       return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        }
    }

    getTangentDirection(position, reverse = false) {
        const directions = {
            'top':    { x: 0,  y: -1 },
            'right':  { x: 1,  y: 0  },
            'bottom': { x: 0,  y: 1  },
            'left':   { x: -1, y: 0  }
        };
        const dir = directions[position] || { x: 0, y: 1 };
        return reverse ? { x: -dir.x, y: -dir.y } : dir;
    }

    getAngleBetweenTangents(t1, t2) {
        const dot = t1.x * t2.x + t1.y * t2.y;
        return Math.acos(Math.max(-1, Math.min(1, dot)));
    }

    createPathData(from, to, fromPosition = null, toPosition = null) {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < 1) {
            return `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
        }

        const fromDir = this.getTangentDirection(fromPosition || 'right');
        const toDir   = this.getTangentDirection(toPosition   || 'left');

        const isOpposite = (fromDir.x === -toDir.x && fromDir.y === -toDir.y);
        const isSameDirection = (fromDir.x === toDir.x && fromDir.y === toDir.y);

        const directionAlignment = Math.abs(
            (fromDir.x * dx + fromDir.y * dy) / distance
        );

        let ctrlDist1, ctrlDist2;

        if (isOpposite) {
            const baseDistance = distance * 0.4;
            ctrlDist1 = ctrlDist2 = Math.max(40, Math.min(baseDistance, 200));
        } else if (isSameDirection) {
            const baseDistance = distance * 0.6;
            ctrlDist1 = ctrlDist2 = Math.max(60, Math.min(baseDistance, 250));
        } else {
            const projectionFrom = Math.abs(fromDir.x * dx + fromDir.y * dy);
            const projectionTo = Math.abs(toDir.x * dx + toDir.y * dy);
            
            const minDist = 30;
            const maxDist = 180;
            
            if (directionAlignment > 0.7) {
                ctrlDist1 = Math.max(minDist, Math.min(projectionFrom * 0.4, maxDist * 0.6));
                ctrlDist2 = Math.max(minDist, Math.min(projectionTo * 0.4, maxDist * 0.6));
            } else {
                ctrlDist1 = Math.max(minDist * 1.5, Math.min(projectionFrom * 0.5, maxDist));
                ctrlDist2 = Math.max(minDist * 1.5, Math.min(projectionTo * 0.5, maxDist));
            }
        }

        const cx1 = from.x + fromDir.x * ctrlDist1;
        const cy1 = from.y + fromDir.y * ctrlDist1;

        const cx2 = to.x - toDir.x * ctrlDist2;
        const cy2 = to.y - toDir.y * ctrlDist2;

        return `M ${from.x} ${from.y} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${to.x} ${to.y}`;
    }

    updateAllConnections() {
        const { cards, cardsLayer, connectionsLayer } = this.board;
        
        this.board.connections.forEach(conn => {
            const fromCard = cards.find(c => c.id === conn.from);
            const toCard = cards.find(c => c.id === conn.to);
            if (!fromCard || !toCard) return;

            const fromCardEl = cardsLayer.querySelector(`[data-id="${fromCard.id}"]`);
            const toCardEl = cardsLayer.querySelector(`[data-id="${toCard.id}"]`);
            if (!fromCardEl || !toCardEl) return;

            const optimalFromPos = this.calculateOptimalPosition(fromCard, toCard, fromCardEl, toCardEl);
            const optimalToPos = this.calculateOptimalPosition(toCard, fromCard, toCardEl, fromCardEl);

            const fromPoint = this.getCardConnectorPoint(fromCard, optimalFromPos, fromCardEl);
            const toPoint = this.getCardConnectorPoint(toCard, optimalToPos, toCardEl);

            if (conn.element) {
                const pathData = this.createPathData(fromPoint, toPoint, optimalFromPos, optimalToPos);
                conn.element.setAttribute('d', pathData);

                if (conn.hitbox) {
                    conn.hitbox.setAttribute('d', pathData);
                }
            }
        });
    }

    selectConnection(connId) {
        this.board.clearSelection();
        this.board.selectedConnection = connId;
        this.board.connectionManager.updateConnectionSelection();
        this.board.notification.show('🔗 已选中连线，按 Delete 删除');
    }

    updateConnectionSelection() {
        const { connectionsLayer, selectedConnection } = this.board;
        
        connectionsLayer.querySelectorAll('.connection').forEach(connEl => {
            connEl.classList.toggle('selected', connEl.dataset.id === selectedConnection);
        });

        connectionsLayer.querySelectorAll('.connection-hitbox').forEach(hitboxEl => {
            hitboxEl.classList.toggle('selected', hitboxEl.dataset.id === selectedConnection);
        });
    }

    renderConnectionPath(conn, fromPoint, toPoint, fromPosition, toPosition) {
        const { connectionsLayer, lineStyle } = this.board;

        if (conn.element && conn.element.remove) {
            conn.element.remove();
        }
        if (conn.hitbox && conn.hitbox.remove) {
            conn.hitbox.remove();
        }

        const existingElements = connectionsLayer.querySelectorAll(`[data-id="${conn.id}"]`);
        existingElements.forEach(el => el.remove());

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.classList.add('connection');
        path.dataset.id = conn.id;
        path.dataset.connectionId = conn.id;
        path.setAttribute('d', this.createPathData(fromPoint, toPoint, fromPosition, toPosition));
        
        if (lineStyle === 'dashed') {
            path.setAttribute('stroke-dasharray', '8, 4');
        }

        if (conn._aiAnimating) {
            path.classList.add('ai-active');
        }

        const hitbox = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        hitbox.classList.add('connection-hitbox');
        hitbox.dataset.id = conn.id;
        hitbox.dataset.connectionId = conn.id;
        hitbox.setAttribute('d', this.createPathData(fromPoint, toPoint, fromPosition, toPosition));

        hitbox.addEventListener('click', (e) => {
            console.log('[连线点击] Hitbox被点击:', conn.id);
            e.stopPropagation();
            this.selectConnection(conn.id);
        });

        hitbox.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.selectConnection(conn.id);
            this.board.notification.show('🔗 已选中连线，按 Delete 删除');
        });

        path.addEventListener('click', (e) => {
            console.log('[连线点击] 实际线条被点击:', conn.id);
            e.stopPropagation();
            this.selectConnection(conn.id);
        });

        path.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.selectConnection(conn.id);
            this.board.notification.show('🔗 已选中连线，按 Delete 删除');
        });

        connectionsLayer.appendChild(hitbox);
        connectionsLayer.appendChild(path);
        conn.element = path;
        conn.hitbox = hitbox;

        console.log('[Connection] ✓ 使用默认尺寸渲染成功:', {
            connId: conn.id,
            fromPoint: `${Math.round(fromPoint.x)},${Math.round(fromPoint.y)}`,
            toPoint: `${Math.round(toPoint.x)},${Math.round(toPoint.y)}`
        });
    }
}

export { ConnectionManager };
