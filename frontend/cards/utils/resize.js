import { CardUtils } from '../../utils/card-utils.js';

/**
 * 计算文本宽度（带容错）
 * @param {string} text - 文本
 * @param {number} fontSize - 字体大小
 * @param {number} fontWeight - 字体粗细
 * @returns {number} 文本宽度
 */
function calculateTextWidthSafe(text, fontSize, fontWeight) {
    try {
        return CardUtils.calculateTextWidth(text, fontSize, fontWeight);
    } catch (e) {
        return text.length * fontSize * 0.6;
    }
}

/**
 * 自动调整卡片宽度（根据标题和内容智能调整）
 * @param {Object} card - 卡片数据
 * @param {HTMLElement} cardEl - 卡片 DOM 元素
 * @param {Object} options - 可选配置
 * @param {Array} options.connections - 连接线数组
 * @param {Function} options.renderConnection - 渲染连接线函数
 */
export function autoResizeCard(card, cardEl, options = {}) {
    const { connections = [], renderConnection } = options;
    
    const hasContent = !!(card.content && card.content.trim() !== '');
    const hasImage = !!card.image;
    const hasTitle = card.title && card.title.trim() !== '';
    
    if (hasImage) {
        return;
    }
    
    if (!hasTitle && !hasContent) {
        return;
    }
    
    let maxTextWidth = 0;
    let maxPadding = 0;
    
    if (hasTitle) {
        const titleWidth = calculateTextWidthSafe(card.title, 15, 600);
        const titlePadding = 16 * 2 + 5 * 2;
        if (titleWidth + titlePadding > maxTextWidth + maxPadding) {
            maxTextWidth = titleWidth;
            maxPadding = titlePadding;
        }
    }
    
    if (hasContent) {
        const lines = card.content.split('\n');
        for (const line of lines) {
            if (line.trim()) {
                const lineWidth = calculateTextWidthSafe(line, 14, 400);
                const contentPadding = 16 * 2;
                if (lineWidth + contentPadding > maxTextWidth + maxPadding) {
                    maxTextWidth = lineWidth;
                    maxPadding = contentPadding;
                }
            }
        }
    }
    
    const calculatedWidth = maxTextWidth + maxPadding + 24;
    const minWidth = 80;
    const maxWidth = 240;
    const newWidth = Math.max(minWidth, Math.min(maxWidth, calculatedWidth));
    
    card.width = newWidth;
    if (cardEl) {
        cardEl.style.width = `${newWidth}px`;
    }
    
    card.height = 'auto';
    if (cardEl) {
        cardEl.style.height = 'auto';
    }
    
    if (renderConnection && connections.length > 0) {
        setTimeout(() => {
            const relatedConns = connections.filter(c => c.from === card.id || c.to === card.id);
            relatedConns.forEach(conn => renderConnection(conn));
        }, 100);
    }
}

export default {
    autoResizeCard
};
