/**
 * 卡片相关纯函数工具类
 * 不依赖任何外部状态，可独立使用
 * 
 * 使用方式：
 * import { CardUtils } from './utils/card-utils.js';
 * const width = CardUtils.calculateTextWidth('hello');
 */

const CardUtils = {
    calculateTextWidth(text, fontSize = 15, fontWeight = 600) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        context.font = `${fontWeight} ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
        const metrics = context.measureText(text);
        return metrics.width;
    },

    getOverlapAmount(rect1, rect2) {
        const overlapX = Math.max(0,
            Math.min(rect1.x + rect1.width, rect2.x + rect2.width) -
            Math.max(rect1.x, rect2.x)
        );
        const overlapY = Math.max(0,
            Math.min(rect1.y + rect1.height, rect2.y + rect2.height) -
            Math.max(rect1.y, rect2.y)
        );
        return { x: overlapX, y: overlapY };
    },

    hasOverlap(rect1, rect2) {
        const overlap = this.getOverlapAmount(rect1, rect2);
        return overlap.x > 0 && overlap.y > 0;
    },

    calculateOptimalCardSize(content) {
        const textLength = content.length;
        const minWidth = 250;
        const minHeight = 200;
        const maxWidth = 700;
        const maxHeight = 800;

        if (textLength < 50) {
            return { width: 250, height: 200 };
        }

        const avgCharWidth = 11;
        const lineHeight = 24;
        const padding = 32;
        const totalArea = textLength * avgCharWidth * lineHeight;
        const targetRatio = 1.2;

        let width = Math.sqrt(totalArea * targetRatio);
        let height = width / targetRatio;

        const headerHeight = 44;
        width = width + padding;
        height = height + padding + headerHeight;

        width = Math.max(minWidth, Math.min(maxWidth, width));
        height = Math.max(minHeight, Math.min(maxHeight, height));

        width = Math.round(width / 10) * 10;
        height = Math.round(height / 10) * 10;

        return { width, height };
    },

    calculateTitleWidth(title) {
        if (!title || !title.trim()) return 80;
        const titleWidth = this.calculateTextWidth(title, 15, 600);
        const titlePadding = 16 * 2 + 5 * 2;
        const calculatedWidth = titleWidth + titlePadding + 24;
        return Math.max(80, Math.min(240, calculatedWidth));
    },

    calculateContentWidth(content) {
        if (!content || !content.trim()) return 80;
        const lines = content.split('\n');
        let maxWidth = 0;
        for (const line of lines) {
            if (line.trim()) {
                const lineWidth = this.calculateTextWidth(line, 14, 400);
                if (lineWidth > maxWidth) {
                    maxWidth = lineWidth;
                }
            }
        }
        const contentPadding = 16 * 2;
        const calculatedWidth = maxWidth + contentPadding + 24;
        return Math.max(80, Math.min(240, calculatedWidth));
    },

    generateId(prefix = 'card') {
        return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    },

    distance(x1, y1, x2, y2) {
        return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
    },

    getRectCenter(rect) {
        return {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2
        };
    }
};

export { CardUtils };
