/**
 * 模块名称：上下文收集器
 * 职责：收集节点的完整上下文信息，用于 AI 追问功能
 * 
 * 依赖：无全局依赖，通过参数传入 board
 * 
 * 使用方式：
 * const collector = new ContextCollector();
 * const context = collector.collectContext(cardId, board);
 */
class ContextCollector {
    constructor() {
        this.MAX_CHAIN_DEPTH = 5;
        this.MAX_SIBLING_NODES = 10;
        this.MAX_TOTAL_NODES = 50;
    }
    
    collectContext(cardId, board) {
        const currentCard = board.cards.find(c => c.id === cardId);
        if (!currentCard) {
            throw new Error(`节点不存在: ${cardId}`);
        }

        const cardsMap = new Map();
        board.cards.forEach(card => {
            cardsMap.set(card.id, card);
        });

        let nodeChain = this.getNodeChain(cardId, board.connections, cardsMap);
        nodeChain = this.limitChainDepth(nodeChain, this.MAX_CHAIN_DEPTH);

        let siblingNodes = this.getSiblingNodes(cardId, board.connections, cardsMap);
        
        if (siblingNodes.length > this.MAX_SIBLING_NODES) {
            siblingNodes = this.filterRelevantSiblings(siblingNodes, currentCard, this.MAX_SIBLING_NODES);
        }

        const scenario = board.scenario || 'general';

        const context = {
            currentNode: {
                id: currentCard.id,
                title: currentCard.title || '',
                content: currentCard.content || '',
                image: currentCard.image || null
            },
            nodeChain: nodeChain.map(card => ({
                id: card.id,
                title: card.title || '',
                content: card.content || '',
                image: card.image || null
            })),
            siblingNodes: siblingNodes.map(card => ({
                id: card.id,
                title: card.title || '',
                content: card.content || '',
                image: card.image || null
            })),
            scenario: scenario
        };

        return context;
    }
    
    filterRelevantSiblings(siblings, currentCard, maxCount) {
        const scoredSiblings = siblings.map(sibling => {
            let score = 0;
            
            if (sibling.content && sibling.content.trim().length > 0) {
                score += 10;
                score += Math.min(sibling.content.length / 10, 20);
            }
            
            if (sibling.title) {
                score += Math.min(sibling.title.length, 10);
            }
            
            return { sibling, score };
        });
        
        scoredSiblings.sort((a, b) => b.score - a.score);
        
        return scoredSiblings.slice(0, maxCount).map(item => item.sibling);
    }

    getNodeChain(cardId, connections, cardsMap) {
        const chain = [];
        let currentId = cardId;

        while (currentId) {
            const card = cardsMap.get(currentId);
            if (!card) break;

            chain.unshift(card);

            const parentConnection = connections.find(conn => conn.to === currentId);
            
            if (parentConnection) {
                currentId = parentConnection.from;
            } else {
                currentId = null;
            }
        }

        return chain;
    }

    getSiblingNodes(cardId, connections, cardsMap) {
        const parentConnection = connections.find(conn => conn.to === cardId);
        
        if (!parentConnection) {
            const allRootNodes = this.findAllRootNodes(connections, cardsMap);
            return allRootNodes.filter(card => card.id !== cardId);
        }

        const parentId = parentConnection.from;

        const siblingConnections = connections.filter(conn => 
            conn.from === parentId && conn.to !== cardId
        );

        const siblings = siblingConnections
            .map(conn => cardsMap.get(conn.to))
            .filter(card => card !== undefined);

        return siblings;
    }

    findAllRootNodes(connections, cardsMap) {
        const childIds = new Set(connections.map(conn => conn.to));

        const rootNodes = [];
        cardsMap.forEach((card, cardId) => {
            if (!childIds.has(cardId)) {
                rootNodes.push(card);
            }
        });

        return rootNodes;
    }

    limitChainDepth(nodeChain, maxDepth = 5) {
        if (nodeChain.length <= maxDepth) {
            return nodeChain;
        }

        return nodeChain.slice(-maxDepth);
    }
}

export { ContextCollector };
export default ContextCollector;
