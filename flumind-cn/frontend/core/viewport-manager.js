/**
 * 模块名称：ViewportManager
 * 职责：视口控制 - 缩放、平移、坐标转换
 * 
 * 使用方式：
 * import { ViewportManager } from './core/viewport-manager.js';
 * 
 * const viewport = new ViewportManager({ eventBus });
 * viewport.zoomTo(1.5, { x: 400, y: 300 });
 * viewport.panTo(100, 200);
 */

import { Events } from './event-bus.js';

export class ViewportManager {
    constructor(deps = {}) {
        this.eventBus = deps.eventBus;
        
        this.x = 0;
        this.y = 0;
        this.zoom = 1;
        
        this.minZoom = deps.minZoom || 0.1;
        this.maxZoom = deps.maxZoom || 5;
        this.zoomStep = deps.zoomStep || 0.1;
        
        this.containerWidth = deps.containerWidth || 800;
        this.containerHeight = deps.containerHeight || 600;
    }

    getViewport() {
        return {
            x: this.x,
            y: this.y,
            zoom: this.zoom
        };
    }

    setViewport(viewport, options = {}) {
        const { x, y, zoom } = viewport;
        
        if (x !== undefined) this.x = x;
        if (y !== undefined) this.y = y;
        if (zoom !== undefined) {
            this.zoom = this._clampZoom(zoom);
        }

        if (!options.skipEvent) {
            this._emitViewportChanged();
        }

        return this.getViewport();
    }

    zoomTo(zoom, center, options = {}) {
        const oldZoom = this.zoom;
        const newZoom = this._clampZoom(zoom);

        if (center) {
            const zoomRatio = newZoom / oldZoom;
            this.x = center.x - (center.x - this.x) * zoomRatio;
            this.y = center.y - (center.y - this.y) * zoomRatio;
        }

        this.zoom = newZoom;

        if (!options.skipEvent) {
            this._emitViewportChanged();
        }

        return this.getViewport();
    }

    zoomIn(center, options = {}) {
        return this.zoomTo(this.zoom + this.zoomStep, center, options);
    }

    zoomOut(center, options = {}) {
        return this.zoomTo(this.zoom - this.zoomStep, center, options);
    }

    panTo(x, y, options = {}) {
        this.x = x;
        this.y = y;

        if (!options.skipEvent) {
            this._emitViewportChanged();
        }

        return this.getViewport();
    }

    panBy(dx, dy, options = {}) {
        return this.panTo(this.x + dx, this.y + dy, options);
    }

    fitView(cards, options = {}) {
        if (!cards || cards.length === 0) {
            return this.resetView(options);
        }

        const padding = options.padding || 50;

        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;

        cards.forEach(card => {
            minX = Math.min(minX, card.x);
            minY = Math.min(minY, card.y);
            maxX = Math.max(maxX, card.x + (card.width || 200));
            maxY = Math.max(maxY, card.y + (card.height || 150));
        });

        const contentWidth = maxX - minX;
        const contentHeight = maxY - minY;

        const availableWidth = this.containerWidth - padding * 2;
        const availableHeight = this.containerHeight - padding * 2;

        const scaleX = availableWidth / contentWidth;
        const scaleY = availableHeight / contentHeight;
        const newZoom = Math.min(scaleX, scaleY, 1);

        const centerX = minX + contentWidth / 2;
        const centerY = minY + contentHeight / 2;

        this.zoom = this._clampZoom(newZoom);
        this.x = this.containerWidth / 2 - centerX * this.zoom;
        this.y = this.containerHeight / 2 - centerY * this.zoom;

        if (!options.skipEvent) {
            this._emitViewportChanged();
        }

        return this.getViewport();
    }

    resetView(options = {}) {
        this.x = 0;
        this.y = 0;
        this.zoom = 1;

        if (!options.skipEvent) {
            this._emitViewportChanged();
        }

        return this.getViewport();
    }

    screenToCanvas(screenX, screenY) {
        return {
            x: (screenX - this.x) / this.zoom,
            y: (screenY - this.y) / this.zoom
        };
    }

    canvasToScreen(canvasX, canvasY) {
        return {
            x: canvasX * this.zoom + this.x,
            y: canvasY * this.zoom + this.y
        };
    }

    screenDeltaToCanvasDelta(dx, dy) {
        return {
            dx: dx / this.zoom,
            dy: dy / this.zoom
        };
    }

    canvasDeltaToScreenDelta(dx, dy) {
        return {
            dx: dx * this.zoom,
            dy: dy * this.zoom
        };
    }

    setContainerSize(width, height) {
        this.containerWidth = width;
        this.containerHeight = height;
    }

    getVisibleBounds() {
        const topLeft = this.screenToCanvas(0, 0);
        const bottomRight = this.screenToCanvas(this.containerWidth, this.containerHeight);

        return {
            x: topLeft.x,
            y: topLeft.y,
            width: bottomRight.x - topLeft.x,
            height: bottomRight.y - topLeft.y
        };
    }

    isPointVisible(canvasX, canvasY) {
        const bounds = this.getVisibleBounds();
        return canvasX >= bounds.x && 
               canvasX <= bounds.x + bounds.width &&
               canvasY >= bounds.y && 
               canvasY <= bounds.y + bounds.height;
    }

    isRectVisible(x, y, width, height) {
        const bounds = this.getVisibleBounds();
        return !(x + width < bounds.x || 
                 x > bounds.x + bounds.width ||
                 y + height < bounds.y || 
                 y > bounds.y + bounds.height);
    }

    centerOn(canvasX, canvasY, options = {}) {
        this.x = this.containerWidth / 2 - canvasX * this.zoom;
        this.y = this.containerHeight / 2 - canvasY * this.zoom;

        if (!options.skipEvent) {
            this._emitViewportChanged();
        }

        return this.getViewport();
    }

    _clampZoom(zoom) {
        return Math.max(this.minZoom, Math.min(this.maxZoom, zoom));
    }

    _emitViewportChanged() {
        if (this.eventBus) {
            this.eventBus.emit(Events.VIEWPORT_CHANGED, {
                viewport: this.getViewport()
            });
        }
    }

    destroy() {
        this.x = 0;
        this.y = 0;
        this.zoom = 1;
    }
}

export default ViewportManager;

console.log('[ViewportManager] 模块已加载');
