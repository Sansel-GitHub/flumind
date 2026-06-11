/**
 * 模块名称：卡片辅助函数
 * 职责：提供卡片相关的辅助函数
 * 
 * 使用方式：
 * import { getCardRect, generateReferenceLines } from './utils/card-helpers.js';
 */

/**
 * 从卡片数据和 DOM 元素计算矩形信息
 * @param {Object} card - 卡片数据对象，包含 id, x, y 属性
 * @param {HTMLElement} [cardEl] - 可选的卡片 DOM 元素，用于获取实际尺寸
 * @returns {Object} CardRect 对象
 */
function getCardRect(card, cardEl = null) {
    let width, height;
    
    if (cardEl) {
        width = cardEl.offsetWidth;
        height = cardEl.offsetHeight;
    } else if (card.width && card.height) {
        width = card.width;
        height = card.height;
    } else {
        width = 200;
        height = 100;
    }
    
    const left = card.x;
    const top = card.y;
    const right = left + width;
    const bottom = top + height;
    const centerX = left + width / 2;
    const centerY = top + height / 2;
    
    return {
        id: card.id,
        left,
        right,
        top,
        bottom,
        centerX,
        centerY,
        width,
        height
    };
}

/**
 * 从静态卡片生成所有可能的参考线
 * @param {Array} staticCards - 静态卡片数组，每个卡片包含 CardRect 信息
 * @returns {Object} { verticalLines, horizontalLines }
 */
function generateReferenceLines(staticCards) {
    const verticalLines = [];
    const horizontalLines = [];
    
    staticCards.forEach(card => {
        const rect = card.rect || card;
        
        if (!rect || rect.width <= 0 || rect.height <= 0) {
            return;
        }
        
        const sourceId = rect.id || card.id;
        
        verticalLines.push({ x: rect.left, type: 'edge', source: sourceId, edge: 'left' });
        verticalLines.push({ x: rect.right, type: 'edge', source: sourceId, edge: 'right' });
        horizontalLines.push({ y: rect.top, type: 'edge', source: sourceId, edge: 'top' });
        horizontalLines.push({ y: rect.bottom, type: 'edge', source: sourceId, edge: 'bottom' });
        
        verticalLines.push({ x: rect.centerX, type: 'center', source: sourceId });
        horizontalLines.push({ y: rect.centerY, type: 'center', source: sourceId });
    });
    
    return { verticalLines, horizontalLines };
}

export { getCardRect, generateReferenceLines };

console.log('[card-helpers] 模块已加载');
