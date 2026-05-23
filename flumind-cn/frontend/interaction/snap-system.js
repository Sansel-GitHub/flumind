/**
 * 模块名称：吸附系统
 * 职责：管理卡片拖拽时的吸附对齐功能
 * 
 * 依赖：无全局依赖，通过参数传入数据
 * 
 * 使用方式：
 * const snapManager = new SnapStateManager({ snapThreshold: 10 });
 * const result = snapManager.update(currentPos, draggedRect, referenceLines, scale);
 * 
 * 导出函数：
 * - findNearestSnap：查找最近的吸附点
 * - applySnap：应用吸附结果
 * - calculateBoundingBox：计算多卡片边界框
 * - filterStaticCards：过滤静态卡片
 * - filterCardsInRange：过滤视口范围内的卡片
 */

/**
 * 查找最近的吸附点
 * @param {Object} draggedRect - 被拖拽卡片的 CardRect
 * @param {Object} referenceLines - 参考线 { verticalLines, horizontalLines }
 * @param {number} threshold - 吸附阈值
 * @param {number} scale - 画布缩放因子
 * @returns {Object} { vertical, horizontal }
 */
function findNearestSnap(draggedRect, referenceLines, threshold, scale = 1) {
    const scaledThreshold = threshold / Math.max(scale, 0.1);
    
    let bestVertical = null;
    let bestHorizontal = null;
    
    const draggedVerticalPoints = [
        { value: draggedRect.left, type: 'left' },
        { value: draggedRect.right, type: 'right' },
        { value: draggedRect.centerX, type: 'center' }
    ];
    
    const draggedHorizontalPoints = [
        { value: draggedRect.top, type: 'top' },
        { value: draggedRect.bottom, type: 'bottom' },
        { value: draggedRect.centerY, type: 'center' }
    ];
    
    referenceLines.verticalLines.forEach(line => {
        draggedVerticalPoints.forEach(point => {
            const distance = Math.abs(point.value - line.x);
            if (distance < scaledThreshold) {
                if (!bestVertical || distance < bestVertical.distance) {
                    bestVertical = {
                        line,
                        distance,
                        pointType: point.type,
                        offset: line.x - point.value
                    };
                }
            }
        });
    });
    
    referenceLines.horizontalLines.forEach(line => {
        draggedHorizontalPoints.forEach(point => {
            const distance = Math.abs(point.value - line.y);
            if (distance < scaledThreshold) {
                if (!bestHorizontal || distance < bestHorizontal.distance) {
                    bestHorizontal = {
                        line,
                        distance,
                        pointType: point.type,
                        offset: line.y - point.value
                    };
                }
            }
        });
    });
    
    return { vertical: bestVertical, horizontal: bestHorizontal };
}

/**
 * 根据吸附结果调整卡片位置
 * @param {Object} originalPosition - 原始位置 { x, y }
 * @param {Object} snapResult - findNearestSnap 返回的结果 { vertical, horizontal }
 * @returns {Object} 吸附后的位置 { x, y, snappedX, snappedY, activeSnaps }
 */
function applySnap(originalPosition, snapResult) {
    let snappedX = originalPosition.x;
    let snappedY = originalPosition.y;
    
    const activeSnaps = {
        vertical: null,
        horizontal: null
    };
    
    if (snapResult.vertical) {
        snappedX = originalPosition.x + snapResult.vertical.offset;
        activeSnaps.vertical = snapResult.vertical.line;
    }
    
    if (snapResult.horizontal) {
        snappedY = originalPosition.y + snapResult.horizontal.offset;
        activeSnaps.horizontal = snapResult.horizontal.line;
    }
    
    return {
        x: snappedX,
        y: snappedY,
        snappedX: snapResult.vertical !== null,
        snappedY: snapResult.horizontal !== null,
        activeSnaps
    };
}

/**
 * 计算多卡片的边界框
 * @param {Array} cardRects - CardRect 数组
 * @returns {Object|null} 合并后的边界框，如果输入为空则返回 null
 */
function calculateBoundingBox(cardRects) {
    if (!cardRects || cardRects.length === 0) {
        return null;
    }
    
    let minLeft = Infinity;
    let maxRight = -Infinity;
    let minTop = Infinity;
    let maxBottom = -Infinity;
    
    cardRects.forEach(rect => {
        if (rect.left < minLeft) minLeft = rect.left;
        if (rect.right > maxRight) maxRight = rect.right;
        if (rect.top < minTop) minTop = rect.top;
        if (rect.bottom < maxBottom) maxBottom = rect.bottom;
    });
    
    const width = maxRight - minLeft;
    const height = maxBottom - minTop;
    
    return {
        id: 'bounding-box',
        left: minLeft,
        right: maxRight,
        top: minTop,
        bottom: maxBottom,
        centerX: minLeft + width / 2,
        centerY: minTop + height / 2,
        width,
        height
    };
}

/**
 * 过滤静态卡片，排除选中的卡片
 * @param {Array} allCards - 所有卡片数组
 * @param {Set} selectedIds - 选中卡片的 ID 集合
 * @returns {Array} 过滤后的静态卡片数组
 */
function filterStaticCards(allCards, selectedIds) {
    return allCards.filter(card => !selectedIds.has(card.id));
}

/**
 * 过滤视口范围内的卡片（性能优化）
 * @param {Array} cards - 卡片数组
 * @param {Object} draggedRect - 被拖拽卡片的 CardRect
 * @param {number} range - 考虑范围（像素）
 * @returns {Array} 范围内的卡片数组
 */
function filterCardsInRange(cards, draggedRect, range = 500) {
    return cards.filter(card => {
        const rect = card.rect || card;
        
        const dx = Math.abs(rect.centerX - draggedRect.centerX);
        const dy = Math.abs(rect.centerY - draggedRect.centerY);
        
        return dx <= range && dy <= range;
    });
}

/**
 * 吸附状态管理器
 */
class SnapStateManager {
    constructor(options = {}) {
        this.snapThreshold = options.snapThreshold || 10;
        this.releaseThreshold = options.releaseThreshold || 20;
        this.velocityThreshold = options.velocityThreshold || 50;
        
        this.currentSnap = { x: null, y: null };
        this.lastPosition = null;
        this.accumulatedOffset = { x: 0, y: 0 };
        this.releasedLines = new Set();
    }
    
    getLineKey(line, axis) {
        if (!line) return null;
        return `${axis}_${line.source}_${line.type}_${axis === 'x' ? line.x : line.y}`;
    }
    
    isLineReleased(line, axis) {
        const key = this.getLineKey(line, axis);
        return key ? this.releasedLines.has(key) : false;
    }
    
    markLineReleased(line, axis) {
        const key = this.getLineKey(line, axis);
        if (key) {
            this.releasedLines.add(key);
        }
    }
    
    update(currentPos, draggedRect, referenceLines, scale = 1) {
        let velocity = { x: 0, y: 0 };
        if (this.lastPosition) {
            velocity.x = Math.abs(currentPos.x - this.lastPosition.x);
            velocity.y = Math.abs(currentPos.y - this.lastPosition.y);
        }
        
        const release = this.shouldRelease(velocity);
        
        if (release.releaseX && this.currentSnap.x) {
            this.markLineReleased(this.currentSnap.x, 'x');
            this.currentSnap.x = null;
            this.accumulatedOffset.x = 0;
        }
        if (release.releaseY && this.currentSnap.y) {
            this.markLineReleased(this.currentSnap.y, 'y');
            this.currentSnap.y = null;
            this.accumulatedOffset.y = 0;
        }
        
        const filteredLines = {
            verticalLines: referenceLines.verticalLines.filter(
                line => !this.isLineReleased(line, 'x')
            ),
            horizontalLines: referenceLines.horizontalLines.filter(
                line => !this.isLineReleased(line, 'y')
            )
        };
        
        const snapResult = findNearestSnap(draggedRect, filteredLines, this.snapThreshold, scale);
        const result = applySnap(currentPos, snapResult);
        
        if (snapResult.vertical) {
            this.currentSnap.x = snapResult.vertical.line;
            if (this.lastPosition) {
                this.accumulatedOffset.x += currentPos.x - this.lastPosition.x;
            }
        } else {
            this.currentSnap.x = null;
            this.accumulatedOffset.x = 0;
        }
        
        if (snapResult.horizontal) {
            this.currentSnap.y = snapResult.horizontal.line;
            if (this.lastPosition) {
                this.accumulatedOffset.y += currentPos.y - this.lastPosition.y;
            }
        } else {
            this.currentSnap.y = null;
            this.accumulatedOffset.y = 0;
        }
        
        this.lastPosition = { ...currentPos };
        
        return result;
    }
    
    shouldRelease(velocity) {
        let releaseX = false;
        let releaseY = false;
        
        if (velocity.x > this.velocityThreshold) {
            releaseX = true;
        }
        if (velocity.y > this.velocityThreshold) {
            releaseY = true;
        }
        
        if (Math.abs(this.accumulatedOffset.x) > this.releaseThreshold) {
            releaseX = true;
        }
        if (Math.abs(this.accumulatedOffset.y) > this.releaseThreshold) {
            releaseY = true;
        }
        
        return { releaseX, releaseY };
    }
    
    reset() {
        this.currentSnap = { x: null, y: null };
        this.lastPosition = null;
        this.accumulatedOffset = { x: 0, y: 0 };
        this.releasedLines.clear();
    }
}

export { 
    findNearestSnap, 
    applySnap, 
    calculateBoundingBox, 
    filterStaticCards, 
    filterCardsInRange, 
    SnapStateManager 
};
