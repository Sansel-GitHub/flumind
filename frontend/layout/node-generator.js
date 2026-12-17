/**
 * 模块名称：节点生成器
 * 职责：根据解析结果创建卡片和连接
 * 
 * 依赖：SuperBoard 实例、TreeLayout 实例
 * 
 * 使用方式：
 * import { NodeGenerator } from './layout/node-generator.js';
 * const generator = new NodeGenerator();
 * const result = generator.generate(nodes, rootCardId, board, layout);
 */
import { renderContentWithLinks } from '../cards/utils/content.js';

class NodeGenerator {
    constructor() {
        this.colorMap = {
            1: 'blue',
            2: 'green',
            3: 'yellow',
            4: 'purple'
        };
        this.defaultColor = 'default';
    }

    generate(nodes, rootCardId, board, layout) {
        const cards = [];
        const connections = [];

        try {
            const rootCard = board.cards.find(c => c.id === rootCardId);
            if (!rootCard) {
                return {
                    cards: [],
                    connections: [],
                    success: false,
                    message: '根卡片不存在'
                };
            }

            let actualNodes = nodes;
            let actualRootCardId = rootCardId;
            
            if (nodes.length === 1) {
                const singleNode = nodes[0];
                const rootCardEl = board.cardsLayer.querySelector(`[data-id="${rootCardId}"]`);
                
                if (!rootCard.title || rootCard.title.trim() === '') {
                    rootCard.title = singleNode.text;
                    if (rootCardEl) {
                        const titleEl = rootCardEl.querySelector('.card-title');
                        if (titleEl) {
                            titleEl.textContent = singleNode.text;
                        }
                    }
                } else {
                    if (rootCard.content && rootCard.content.trim() !== '') {
                        rootCard.content = rootCard.content + '\n' + singleNode.text;
                    } else {
                        rootCard.content = singleNode.text;
                    }
                    if (rootCardEl) {
                        const contentEl = rootCardEl.querySelector('.card-content');
                        if (contentEl) {
                            contentEl.innerHTML = renderContentWithLinks(rootCard.content);
                            contentEl.style.display = 'block';
                        }
                    }
                }
                
                actualNodes = singleNode.children || [];
            }

            if (actualNodes.length === 0) {
                return {
                    cards: [],
                    connections: [],
                    success: true,
                    message: nodes.length === 1 ? 'Root card title updated' : 'No nodes to generate'
                };
            }

            const maxDepth = this.getMaxDepth(actualNodes);

            const processedNodes = this.mergeLastTwoLevels(actualNodes, maxDepth);

            const rootPosition = {
                x: rootCard.x + (rootCard.width || 250),
                y: rootCard.y
            };
            const positions = layout.calculate(processedNodes, rootPosition);

            const rootColor = rootCard.color || 'default';

            const cardMap = new Map();
            this.generateCards(processedNodes, board, positions, cards, cardMap, maxDepth, rootColor);

            this.generateConnections(processedNodes, actualRootCardId, board, connections, cardMap);

            return {
                cards,
                connections,
                success: true,
                message: `成功生成 ${cards.length} 个节点`
            };
        } catch (error) {
            console.error('[NodeGenerator] 生成失败:', error);
            return {
                cards,
                connections,
                success: false,
                message: `生成失败: ${error.message}`
            };
        }
    }

    getMaxDepth(nodes) {
        if (!nodes || nodes.length === 0) return 0;
        
        let maxDepth = 0;
        
        const traverse = (nodeList, depth) => {
            nodeList.forEach(node => {
                maxDepth = Math.max(maxDepth, depth);
                if (node.children && node.children.length > 0) {
                    traverse(node.children, depth + 1);
                }
            });
        };
        
        traverse(nodes, 1);
        return maxDepth;
    }

    mergeLastTwoLevels(nodes, maxDepth) {
        if (maxDepth < 2) {
            return nodes;
        }

        const processNode = (node, currentDepth) => {
            if (currentDepth === maxDepth - 1 && node.children && node.children.length > 0) {
                const contentTexts = node.children.map(child => child.text);
                return {
                    ...node,
                    content: contentTexts.join('\n'),
                    children: [],
                    _merged: true
                };
            }

            if (node.children && node.children.length > 0) {
                return {
                    ...node,
                    children: node.children.map(child => processNode(child, currentDepth + 1))
                };
            }

            return node;
        };

        return nodes.map(node => processNode(node, 1));
    }

    getColorForLevel(level) {
        return this.colorMap[level] || this.defaultColor;
    }

    generateCards(nodes, board, positions, cards, cardMap, maxDepth, rootColor) {
        nodes.forEach(node => {
            const position = positions.get(node.id);
            if (!position) return;

            const card = board.createCard(position.x, position.y, {
                title: node.text,
                content: node.content || '',
                color: rootColor,
                width: 200,
                skipSave: true
            });

            cards.push(card);
            cardMap.set(node.id, card.id);

            if (node.children && node.children.length > 0) {
                this.generateCards(node.children, board, positions, cards, cardMap, maxDepth, rootColor);
            }
        });
    }

    generateConnections(nodes, rootCardId, board, connections, cardMap) {
        nodes.forEach(node => {
            const cardId = cardMap.get(node.id);
            if (!cardId) return;

            const conn = board.createConnection(rootCardId, cardId, 'right', 'left', { skipSave: true });
            if (conn) {
                connections.push(conn);
            }

            this.generateChildConnections(node, board, connections, cardMap);
        });
    }

    generateChildConnections(parentNode, board, connections, cardMap) {
        if (!parentNode.children || parentNode.children.length === 0) return;

        const parentCardId = cardMap.get(parentNode.id);
        if (!parentCardId) return;

        parentNode.children.forEach(childNode => {
            const childCardId = cardMap.get(childNode.id);
            if (!childCardId) return;

            const conn = board.createConnection(parentCardId, childCardId, 'right', 'left', { skipSave: true });
            if (conn) {
                connections.push(conn);
            }

            this.generateChildConnections(childNode, board, connections, cardMap);
        });
    }
}

export { NodeGenerator };

console.log('[NodeGenerator] 模块已加载');
