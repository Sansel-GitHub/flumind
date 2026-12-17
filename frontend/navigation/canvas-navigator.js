/**
 * 模块名称：画布导航模块
 * 职责：负责小地图导航器的更新和管理（纯 ES6 模块）
 * 
 * 依赖：
 * - board.navigator: 导航器 DOM 元素
 * - board.cards: 卡片数据
 * - board.cardsLayer: 卡片层 DOM 元素
 * - board.navigatorSvg: 导航器 SVG 元素
 * - board.connections: 连接线数据
 * - board.canvas: 画布状态
 * - board.navigatorViewport: 导航器视口 DOM 元素
 * - board.throttleManager: 节流管理器
 * - board.batchManager: 批量管理器
 * - board.calculateOptimalPosition(): 方法（来自 ConnectionManager）
 * - board.getCardConnectorPoint(): 方法（来自 ConnectionManager）
 * - board.createPathData(): 方法（来自 ConnectionManager）
 * 
 * 使用方式：
 * import { CanvasNavigator } from './navigation/canvas-navigator.js';
 * const canvasNavigator = new CanvasNavigator(board);
 * canvasNavigator.updateNavigator();
 */

class CanvasNavigator {
    constructor(board) {
        this.board = board;
    }

    updateNavigator() {
        const { navigator, cards, cardsLayer, navigatorSvg, connections } = this.board;
        
        if (!navigator || cards.length === 0) {
            if (navigator) {
                navigator.style.display = 'none';
            }
            return;
        }

        navigator.style.display = 'block';

        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        cards.forEach(card => {
            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (cardEl) {
                const width = cardEl.offsetWidth || 250;
                const height = cardEl.offsetHeight || 150;
                minX = Math.min(minX, card.x);
                minY = Math.min(minY, card.y);
                maxX = Math.max(maxX, card.x + width);
                maxY = Math.max(maxY, card.y + height);
            }
        });

        const padding = 100;
        minX -= padding;
        minY -= padding;
        maxX += padding;
        maxY += padding;

        const boundsWidth = maxX - minX;
        const boundsHeight = maxY - minY;

        navigatorSvg.innerHTML = '';

        const navWidth = navigator.offsetWidth;
        const navHeight = navigator.offsetHeight;
        const scale = Math.min(navWidth / boundsWidth, navHeight / boundsHeight);

        const offsetX = (navWidth - boundsWidth * scale) / 2;
        const offsetY = (navHeight - boundsHeight * scale) / 2;

        navigatorSvg.setAttribute('viewBox', `${minX} ${minY} ${boundsWidth} ${boundsHeight}`);

        connections.forEach(conn => {
            const fromCard = cards.find(c => c.id === conn.from);
            const toCard = cards.find(c => c.id === conn.to);
            if (!fromCard || !toCard) return;

            const fromCardEl = cardsLayer.querySelector(`[data-id="${fromCard.id}"]`);
            const toCardEl = cardsLayer.querySelector(`[data-id="${toCard.id}"]`);

            if (!fromCardEl || !toCardEl) return;

            const fromWidth = fromCardEl.offsetWidth || 250;
            const fromHeight = fromCardEl.offsetHeight || 150;
            const toWidth = toCardEl.offsetWidth || 250;
            const toHeight = toCardEl.offsetHeight || 150;

            const optimalFromPos = this.board.calculateOptimalPosition(fromCard, toCard, fromCardEl, toCardEl);
            const optimalToPos = this.board.calculateOptimalPosition(toCard, fromCard, toCardEl, fromCardEl);

            const fromPoint = this.board.getCardConnectorPoint(fromCard, optimalFromPos, fromCardEl);
            const toPoint = this.board.getCardConnectorPoint(toCard, optimalToPos, toCardEl);

            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', this.board.createPathData(fromPoint, toPoint, optimalFromPos, optimalToPos));
            path.setAttribute('class', 'navigator-connection');
            navigatorSvg.appendChild(path);
        });

        cards.forEach(card => {
            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (!cardEl) return;

            const width = cardEl.offsetWidth || 250;
            const height = cardEl.offsetHeight || 150;

            const cardColor = this.getNavigatorCardColor(card.color || 'default');

            const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            rect.setAttribute('x', card.x);
            rect.setAttribute('y', card.y);
            rect.setAttribute('width', width);
            rect.setAttribute('height', height);
            rect.setAttribute('class', 'navigator-card');
            rect.setAttribute('fill', cardColor);
            rect.setAttribute('rx', '4');
            navigatorSvg.appendChild(rect);
        });

        this.updateNavigatorViewport();
    }

    throttledUpdateNavigator() {
        const { batchManager, throttleManager } = this.board;
        
        if (batchManager.isBatching()) {
            return;
        }
        
        throttleManager.throttle('updateNavigator', () => {
            this.updateNavigator();
        }, 100);
    }

    updateNavigatorCardPositions() {
        const { navigator, navigatorSvg, cards, cardsLayer } = this.board;
        
        if (!navigator || !navigatorSvg || cards.length === 0) {
            return;
        }

        const navigatorCards = navigatorSvg.querySelectorAll('.navigator-card');

        if (navigatorCards.length !== cards.length) {
            this.updateNavigator();
            return;
        }

        cards.forEach(card => {
            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (!cardEl) return;

            const width = cardEl.offsetWidth || 250;
            const height = cardEl.offsetHeight || 150;

            const index = cards.indexOf(card);
            if (index >= 0 && index < navigatorCards.length) {
                const rect = navigatorCards[index];
                rect.setAttribute('x', card.x);
                rect.setAttribute('y', card.y);
                rect.setAttribute('width', width);
                rect.setAttribute('height', height);
            }
        });
    }

    updateNavigatorViewport() {
        const { navigator, navigatorSvg, navigatorViewport, canvas } = this.board;
        
        if (!navigator || !navigatorSvg) return;

        const navWidth = navigator.offsetWidth;
        const navHeight = navigator.offsetHeight;

        const viewBox = navigatorSvg.getAttribute('viewBox');
        if (!viewBox) return;

        // Default SVG preserveAspectRatio uses one centered scale on both axes.
        const [x, y, width, height] = viewBox.split(' ').map(Number);
        const scale = Math.min(navWidth / width, navHeight / height);
        const viewportX = (navWidth - width * scale) / 2 - (canvas.offsetX / canvas.scale + x) * scale;
        const viewportY = (navHeight - height * scale) / 2 - (canvas.offsetY / canvas.scale + y) * scale;
        const viewportWidth = this.board.container.clientWidth / canvas.scale * scale;
        const viewportHeight = this.board.container.clientHeight / canvas.scale * scale;

        navigatorViewport.style.left = `${viewportX}px`;
        navigatorViewport.style.top = `${viewportY}px`;
        navigatorViewport.style.width = `${viewportWidth}px`;
        navigatorViewport.style.height = `${viewportHeight}px`;
    }

    getNavigatorCardColor(color) {
        const colorMap = {
            'default': '#e0e0e0',
            'red': '#ffcdd2',
            'blue': '#bbdefb',
            'green': '#d4edb3',
            'yellow': '#fff9c4',
            'purple': '#e1bee7',
            'lime': '#f2fea1',
            'sky': '#cadbfc',
            'mint': '#cbfdd9',
            'orange': '#fee9b4',
            'lavender': '#caf2fc',
            'coral': '#ffd3c9'
        };
        return colorMap[color] || colorMap['default'];
    }
}

export { CanvasNavigator };
