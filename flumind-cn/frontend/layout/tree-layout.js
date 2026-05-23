/**
 * 模块名称：树形布局器
 * 职责：计算卡片的位置坐标
 * 
 * 使用方式：
 * import { TreeLayout } from './layout/tree-layout.js';
 * const layout = new TreeLayout({ horizontalGap: 200, verticalGap: 80 });
 * const positions = layout.calculate(nodes, rootPosition);
 */
class TreeLayout {
    constructor(options = {}) {
        this.horizontalGap = options.horizontalGap || 200;
        this.verticalGap = options.verticalGap || 80;
        this.cardWidth = options.cardWidth || 200;
        this.cardHeight = options.cardHeight || 60;
    }

    calculate(nodes, rootPosition, options = {}) {
        const positions = new Map();

        const gap = options.horizontalGap || this.horizontalGap;
        const vGap = options.verticalGap || this.verticalGap;

        const startX = rootPosition.x + gap;
        const startY = rootPosition.y;

        this.layoutNodes(nodes, startX, startY, positions, gap, vGap);

        this.centerVertically(nodes, positions, rootPosition.y);

        return positions;
    }

    layoutNodes(nodes, startX, startY, positions, hGap, vGap) {
        let currentY = startY;

        nodes.forEach(node => {
            if (node.children && node.children.length > 0) {
                const childStartX = startX + this.cardWidth + hGap;
                const childStartY = currentY;

                const childrenHeight = this.layoutNodes(
                    node.children,
                    childStartX,
                    childStartY,
                    positions,
                    hGap,
                    vGap
                );

                const nodeY = currentY + (childrenHeight - this.cardHeight) / 2;
                positions.set(node.id, { x: startX, y: nodeY });

                currentY += childrenHeight;
            } else {
                positions.set(node.id, { x: startX, y: currentY });
                currentY += this.cardHeight + vGap;
            }
        });

        return currentY - startY;
    }

    centerVertically(nodes, positions, rootY) {
        if (nodes.length === 0) return;

        let minY = Infinity;
        let maxY = -Infinity;

        positions.forEach(pos => {
            minY = Math.min(minY, pos.y);
            maxY = Math.max(maxY, pos.y + this.cardHeight);
        });

        const treeCenter = (minY + maxY) / 2;
        const offset = rootY + this.cardHeight / 2 - treeCenter;

        positions.forEach(pos => {
            pos.y += offset;
        });
    }
}

export { TreeLayout };

console.log('[TreeLayout] 模块已加载');
