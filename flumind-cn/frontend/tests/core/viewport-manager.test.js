/**
 * ViewportManager 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ViewportManager } from '../../core/viewport-manager.js';
import { Events } from '../../core/event-bus.js';
import { EventBus } from '../../core/event-bus.js';

describe('ViewportManager', () => {
    let viewportManager;
    let eventBus;

    beforeEach(() => {
        eventBus = new EventBus();
        viewportManager = new ViewportManager({ 
            eventBus,
            containerWidth: 800,
            containerHeight: 600
        });
    });

    afterEach(() => {
        viewportManager.destroy();
    });

    describe('基本功能', () => {
        it('应该正确创建实例', () => {
            expect(viewportManager).toBeInstanceOf(ViewportManager);
            expect(viewportManager.zoom).toBe(1);
            expect(viewportManager.x).toBe(0);
            expect(viewportManager.y).toBe(0);
        });

        it('getViewport 应该返回当前视口状态', () => {
            const viewport = viewportManager.getViewport();
            
            expect(viewport).toEqual({
                x: 0,
                y: 0,
                zoom: 1
            });
        });

        it('setViewport 应该更新视口状态', () => {
            viewportManager.setViewport({ x: 100, y: 200, zoom: 1.5 });
            
            expect(viewportManager.x).toBe(100);
            expect(viewportManager.y).toBe(200);
            expect(viewportManager.zoom).toBe(1.5);
        });

        it('setViewport 应该发布 VIEWPORT_CHANGED 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.VIEWPORT_CHANGED, callback);
            
            viewportManager.setViewport({ x: 100 });
            
            expect(callback).toHaveBeenCalled();
        });

        it('setViewport skipEvent 应该不发布事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.VIEWPORT_CHANGED, callback);
            
            viewportManager.setViewport({ x: 100 }, { skipEvent: true });
            
            expect(callback).not.toHaveBeenCalled();
        });
    });

    describe('缩放', () => {
        it('zoomTo 应该设置缩放', () => {
            viewportManager.zoomTo(2);
            
            expect(viewportManager.zoom).toBe(2);
        });

        it('zoomTo 应该限制在最小最大范围内', () => {
            viewportManager.zoomTo(0.01);
            expect(viewportManager.zoom).toBe(viewportManager.minZoom);
            
            viewportManager.zoomTo(10);
            expect(viewportManager.zoom).toBe(viewportManager.maxZoom);
        });

        it('zoomTo 有中心点时应该以该点为中心缩放', () => {
            viewportManager.x = 100;
            viewportManager.y = 100;
            
            viewportManager.zoomTo(2, { x: 400, y: 300 });
            
            expect(viewportManager.x).toBe(-200);
            expect(viewportManager.y).toBe(-100);
        });

        it('zoomIn 应该放大', () => {
            viewportManager.zoomIn();
            
            expect(viewportManager.zoom).toBeCloseTo(1.1);
        });

        it('zoomOut 应该缩小', () => {
            viewportManager.zoom = 2;
            viewportManager.zoomOut();
            
            expect(viewportManager.zoom).toBeCloseTo(1.9);
        });
    });

    describe('平移', () => {
        it('panTo 应该设置位置', () => {
            viewportManager.panTo(100, 200);
            
            expect(viewportManager.x).toBe(100);
            expect(viewportManager.y).toBe(200);
        });

        it('panTo 应该发布 VIEWPORT_CHANGED 事件', () => {
            const callback = vi.fn();
            eventBus.on(Events.VIEWPORT_CHANGED, callback);
            
            viewportManager.panTo(100, 200);
            
            expect(callback).toHaveBeenCalled();
        });

        it('panBy 应该相对移动', () => {
            viewportManager.x = 100;
            viewportManager.y = 100;
            
            viewportManager.panBy(50, -30);
            
            expect(viewportManager.x).toBe(150);
            expect(viewportManager.y).toBe(70);
        });
    });

    describe('坐标转换', () => {
        it('screenToCanvas 应该正确转换', () => {
            viewportManager.x = 100;
            viewportManager.y = 100;
            viewportManager.zoom = 2;
            
            const canvas = viewportManager.screenToCanvas(300, 300);
            
            expect(canvas.x).toBe(100);
            expect(canvas.y).toBe(100);
        });

        it('canvasToScreen 应该正确转换', () => {
            viewportManager.x = 100;
            viewportManager.y = 100;
            viewportManager.zoom = 2;
            
            const screen = viewportManager.canvasToScreen(100, 100);
            
            expect(screen.x).toBe(300);
            expect(screen.y).toBe(300);
        });

        it('screenToCanvas 和 canvasToScreen 应该互逆', () => {
            viewportManager.x = 50;
            viewportManager.y = 75;
            viewportManager.zoom = 1.5;
            
            const screen = { x: 300, y: 400 };
            const canvas = viewportManager.screenToCanvas(screen.x, screen.y);
            const backToScreen = viewportManager.canvasToScreen(canvas.x, canvas.y);
            
            expect(backToScreen.x).toBeCloseTo(screen.x);
            expect(backToScreen.y).toBeCloseTo(screen.y);
        });

        it('screenDeltaToCanvasDelta 应该正确转换增量', () => {
            viewportManager.zoom = 2;
            
            const delta = viewportManager.screenDeltaToCanvasDelta(100, 100);
            
            expect(delta.dx).toBe(50);
            expect(delta.dy).toBe(50);
        });

        it('canvasDeltaToScreenDelta 应该正确转换增量', () => {
            viewportManager.zoom = 2;
            
            const delta = viewportManager.canvasDeltaToScreenDelta(50, 50);
            
            expect(delta.dx).toBe(100);
            expect(delta.dy).toBe(100);
        });
    });

    describe('适应视图', () => {
        it('fitView 应该适应卡片范围', () => {
            const cards = [
                { x: 100, y: 100, width: 200, height: 150 },
                { x: 400, y: 300, width: 200, height: 150 }
            ];
            
            viewportManager.fitView(cards);
            
            expect(viewportManager.zoom).toBeLessThanOrEqual(1);
        });

        it('fitView 空卡片应该重置视图', () => {
            viewportManager.x = 100;
            viewportManager.y = 100;
            viewportManager.zoom = 2;
            
            viewportManager.fitView([]);
            
            expect(viewportManager.x).toBe(0);
            expect(viewportManager.y).toBe(0);
            expect(viewportManager.zoom).toBe(1);
        });

        it('resetView 应该重置视图', () => {
            viewportManager.x = 100;
            viewportManager.y = 100;
            viewportManager.zoom = 2;
            
            viewportManager.resetView();
            
            expect(viewportManager.x).toBe(0);
            expect(viewportManager.y).toBe(0);
            expect(viewportManager.zoom).toBe(1);
        });
    });

    describe('可见性检测', () => {
        it('getVisibleBounds 应该返回可见区域', () => {
            viewportManager.x = 100;
            viewportManager.y = 100;
            viewportManager.zoom = 2;
            
            const bounds = viewportManager.getVisibleBounds();
            
            expect(bounds.x).toBe(-50);
            expect(bounds.y).toBe(-50);
            expect(bounds.width).toBe(400);
            expect(bounds.height).toBe(300);
        });

        it('isPointVisible 应该正确判断点是否可见', () => {
            viewportManager.zoom = 1;
            
            expect(viewportManager.isPointVisible(400, 300)).toBe(true);
            expect(viewportManager.isPointVisible(1000, 1000)).toBe(false);
        });

        it('isRectVisible 应该正确判断矩形是否可见', () => {
            viewportManager.zoom = 1;
            
            expect(viewportManager.isRectVisible(100, 100, 200, 150)).toBe(true);
            expect(viewportManager.isRectVisible(1000, 1000, 200, 150)).toBe(false);
        });
    });

    describe('居中', () => {
        it('centerOn 应该将指定点居中', () => {
            viewportManager.centerOn(500, 400);
            
            expect(viewportManager.x).toBe(800 / 2 - 500);
            expect(viewportManager.y).toBe(600 / 2 - 400);
        });

        it('centerOn 应该考虑缩放', () => {
            viewportManager.zoom = 2;
            viewportManager.centerOn(500, 400);
            
            expect(viewportManager.x).toBe(800 / 2 - 500 * 2);
            expect(viewportManager.y).toBe(600 / 2 - 400 * 2);
        });
    });

    describe('容器尺寸', () => {
        it('setContainerSize 应该更新容器尺寸', () => {
            viewportManager.setContainerSize(1024, 768);
            
            expect(viewportManager.containerWidth).toBe(1024);
            expect(viewportManager.containerHeight).toBe(768);
        });
    });

    describe('销毁', () => {
        it('destroy 应该重置状态', () => {
            viewportManager.x = 100;
            viewportManager.y = 100;
            viewportManager.zoom = 2;
            
            viewportManager.destroy();
            
            expect(viewportManager.x).toBe(0);
            expect(viewportManager.y).toBe(0);
            expect(viewportManager.zoom).toBe(1);
        });
    });
});
