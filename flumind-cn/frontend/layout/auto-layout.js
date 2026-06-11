/**
 * 模块名称：LayoutManager
 */

import { ServiceLocator } from '../core/service-locator.js';

let dagreModule = null;
async function getDagre() {
    if (!dagreModule) {
        try {
            // 优先尝试从本地加载 dagre
            dagreModule = await loadDagreFromLocal();
            console.log('[LayoutManager] 从本地成功加载 dagre');
            return dagreModule;
        } catch (localError) {
            console.error('[LayoutManager] 本地加载 dagre 模块失败:', localError);
            // 提供一个简单的回退实现
            return {
                graphlib: {
                    Graph: function() {
                        return {
                            setGraph: function() {},
                            setDefaultEdgeLabel: function() {},
                            setNode: function() {},
                            setEdge: function() {},
                            nodes: function() { return []; }
                        };
                    }
                },
                layout: function() {}
            };
        }
    }
    return dagreModule;
}

async function loadDagreFromLocal() {
    return new Promise((resolve, reject) => {
        // 检查是否已经加载了
        if (window.dagre) {
            resolve(window.dagre);
            return;
        }
        
        const script = document.createElement('script');
        // 使用本地的 dagre.min.js
        script.src = './lib/dagre.min.js';
        script.async = true;
        
        script.onload = () => {
            if (window.dagre) {
                resolve(window.dagre);
            } else {
                reject(new Error('dagre 未正确加载到 window'));
            }
        };
        
        script.onerror = () => {
            reject(new Error('本地脚本加载失败'));
        };
        
        document.head.appendChild(script);
        
        // 设置超时，10秒后失败
        setTimeout(() => {
            reject(new Error('本地加载超时'));
        }, 10000);
    });
}

class LayoutManager {
    constructor(board, { supabaseManager, getViewportSize } = {}) {
        this.board = board;
        this._supabaseManager = supabaseManager;
        this._getViewportSize = getViewportSize;
    }

    get supabaseManager() {
        if (this._supabaseManager) return this._supabaseManager;
        return ServiceLocator.has('supabase') ? ServiceLocator.get('supabase') : null;
    }

    getViewportSize() {
        if (this._getViewportSize) {
            return this._getViewportSize();
        }
        return {
            width: window.innerWidth,
            height: window.innerHeight
        };
    }

    organizeCards() {
        const { cards, isOrganizing, cardGroups, selectedCards, connections, cardsLayer } = this.board;
        
        if (cards.length === 0) {
            this.board.notification.show('💡 没有卡片可整理');
            return;
        }

        if (cards.length === 1) {
            this.board.notification.show('💡 只有一张卡片，无需整理');
            return;
        }

        if (isOrganizing) {
            this.board.notification.show('⏳ 正在整理中...');
            return;
        }

        this.board.isOrganizing = true;

        const virtualNodes = [];
        const groupedCardIds = new Set();

        const calculateBounds = (cardIds) => {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            cardIds.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                if (!card) return;
                const cardEl = cardsLayer.querySelector(`[data-id="${cardId}"]`);
                const width = cardEl ? cardEl.offsetWidth : (card.width || 200);
                const height = cardEl ? cardEl.offsetHeight : 150;
                minX = Math.min(minX, card.x);
                minY = Math.min(minY, card.y);
                maxX = Math.max(maxX, card.x + width);
                maxY = Math.max(maxY, card.y + height);
            });
            return { minX, minY, maxX, maxY };
        };

        const visitedGroups = new Set();
        const superGroups = [];

        cardGroups.forEach(group => {
            if (visitedGroups.has(group.id)) return;
            if (group.cardIds.length < 2) return;

            const connectedGroups = this.board.getConnectedGroups(group.id);
            connectedGroups.forEach(g => visitedGroups.add(g.id));

            const allCardIds = new Set();
            connectedGroups.forEach(g => {
                g.cardIds.forEach(cardId => allCardIds.add(cardId));
            });

            superGroups.push({
                groups: connectedGroups,
                cardIds: Array.from(allCardIds),
                labels: connectedGroups.map(g => g.label)
            });
        });

        superGroups.forEach((superGroup, index) => {
            const groupCards = cards.filter(c => superGroup.cardIds.includes(c.id));
            if (groupCards.length < 2) return;

            const bounds = calculateBounds(superGroup.cardIds);
            const groupNode = {
                id: `__supergroup_${index}__`,
                isGroup: true,
                cardIds: [...superGroup.cardIds],
                x: bounds.minX,
                y: bounds.minY,
                width: bounds.maxX - bounds.minX,
                height: bounds.maxY - bounds.minY,
                offsets: new Map()
            };

            groupCards.forEach(card => {
                groupNode.offsets.set(card.id, {
                    x: card.x - bounds.minX,
                    y: card.y - bounds.minY
                });
                groupedCardIds.add(card.id);
            });

            virtualNodes.push(groupNode);

            if (superGroup.labels.length > 1) {
                console.log(`[整理] 超级节点包含 ${superGroup.labels.length} 个连通组（${superGroup.labels.join(', ')}），共 ${superGroup.cardIds.length} 张卡片`);
            } else {
                console.log(`[整理] 卡片组 "${superGroup.labels[0]}" 包含 ${superGroup.cardIds.length} 张卡片，作为整体处理`);
            }
        });

        const selectedCardIds = new Set(selectedCards);
        const ungroupedSelectedIds = new Set(
            Array.from(selectedCardIds).filter(id => !groupedCardIds.has(id))
        );

        if (ungroupedSelectedIds.size >= 2) {
            const selectedCardsList = cards.filter(c => ungroupedSelectedIds.has(c.id));
            const bounds = this.board.calculateCardsBounds(selectedCardsList);
            const selectionGroup = {
                id: '__selection_group__',
                isGroup: true,
                cardIds: Array.from(ungroupedSelectedIds),
                x: bounds.minX,
                y: bounds.minY,
                width: bounds.maxX - bounds.minX,
                height: bounds.maxY - bounds.minY,
                offsets: new Map()
            };
            selectedCardsList.forEach(card => {
                selectionGroup.offsets.set(card.id, {
                    x: card.x - bounds.minX,
                    y: card.y - bounds.minY
                });
                groupedCardIds.add(card.id);
            });
            virtualNodes.push(selectionGroup);
            console.log(`[整理] 框选组包含 ${ungroupedSelectedIds.size} 张卡片，作为整体处理`);
        }

        cards.forEach(card => {
            if (!groupedCardIds.has(card.id)) {
                virtualNodes.push({
                    id: card.id,
                    isGroup: false,
                    cardIds: [card.id],
                    x: card.x,
                    y: card.y,
                    width: 0,
                    height: 0
                });
            }
        });

        const nodeCount = virtualNodes.length;
        const cardCount = cards.length;
        const isLargeSet = nodeCount > 50;

        let MAX_FRAMES, HIGH_TEMP_FRAMES, MIN_SPACING, REPULSION_CUTOFF, DOM_UPDATE_INTERVAL;

        if (isLargeSet) {
            MAX_FRAMES = 40;
            HIGH_TEMP_FRAMES = 10;
            MIN_SPACING = 50;
            REPULSION_CUTOFF = 600;
            DOM_UPDATE_INTERVAL = 3;
            console.log(`[性能优化] 大量卡片模式：${nodeCount}个节点（${cardCount}张卡片），使用高性能参数`);
        } else {
            MAX_FRAMES = 60;
            HIGH_TEMP_FRAMES = 15;
            MIN_SPACING = 50;
            REPULSION_CUTOFF = 400;
            DOM_UPDATE_INTERVAL = 1;
            console.log(`[性能优化] 标准模式：${nodeCount}个节点（${cardCount}张卡片）`);
        }

        const IDEAL_CONNECTION_DISTANCE = 250;
        let frame = 0;
        const convergenceThreshold = 0.1;

        const cardSizes = new Map();
        cards.forEach(card => {
            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (cardEl) {
                cardSizes.set(card.id, {
                    width: cardEl.offsetWidth || 250,
                    height: cardEl.offsetHeight || 150
                });
            } else {
                cardSizes.set(card.id, {
                    width: card.width || 250,
                    height: card.height === 'auto' ? 150 : (card.height || 150)
                });
            }
        });

        virtualNodes.forEach(node => {
            if (!node.isGroup) {
                const size = cardSizes.get(node.id);
                if (size) {
                    node.width = size.width;
                    node.height = size.height;
                }
            }
        });

        const viewport = this.getViewportSize();
        const canvasCenterX = viewport.width / 2;
        const canvasCenterY = (viewport.height - 60) / 2;

        const cardElements = new Map();
        cards.forEach(card => {
            cardElements.set(card.id, cardsLayer.querySelector(`[data-id="${card.id}"]`));
        });

        const animate = () => {
            frame++;

            let temperature, repulsionStrength, springStrength;

            if (frame <= HIGH_TEMP_FRAMES) {
                temperature = 1.0;
                repulsionStrength = isLargeSet ? 3.0 : 2.0;
                springStrength = isLargeSet ? 0.3 : 0.2;
            } else {
                const coolingProgress = (frame - HIGH_TEMP_FRAMES) / (MAX_FRAMES - HIGH_TEMP_FRAMES);
                temperature = 1.0 - coolingProgress * 0.95;
                repulsionStrength = (isLargeSet ? 3.0 : 2.0) * (1.0 - coolingProgress * 0.8);
                springStrength = (isLargeSet ? 0.3 : 0.2) * (1.0 - coolingProgress * 0.6);
            }

            const DAMPING = isLargeSet ? 0.6 : 0.8;

            const forces = new Map();
            virtualNodes.forEach(node => {
                forces.set(node.id, { x: 0, y: 0 });
            });

            for (let i = 0; i < virtualNodes.length; i++) {
                for (let j = i + 1; j < virtualNodes.length; j++) {
                    const nodeA = virtualNodes[i];
                    const nodeB = virtualNodes[j];

                    const widthA = nodeA.width;
                    const heightA = nodeA.height;
                    const widthB = nodeB.width;
                    const heightB = nodeB.height;

                    if (!widthA || !heightA || !widthB || !heightB) continue;

                    const centerA = { x: nodeA.x + widthA / 2, y: nodeA.y + heightA / 2 };
                    const centerB = { x: nodeB.x + widthB / 2, y: nodeB.y + heightB / 2 };

                    const dx = centerB.x - centerA.x;
                    const dy = centerB.y - centerA.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);

                    if (distance > REPULSION_CUTOFF) continue;

                    if (distance < 0.1) {
                        const angle = Math.random() * Math.PI * 2;
                        const pushForce = isLargeSet ? 80 : 50;

                        forces.get(nodeA.id).x -= Math.cos(angle) * pushForce;
                        forces.get(nodeA.id).y -= Math.sin(angle) * pushForce;
                        forces.get(nodeB.id).x += Math.cos(angle) * pushForce;
                        forces.get(nodeB.id).y += Math.sin(angle) * pushForce;
                        continue;
                    }

                    const leftA = nodeA.x;
                    const rightA = nodeA.x + widthA;
                    const topA = nodeA.y;
                    const bottomA = nodeA.y + heightA;

                    const leftB = nodeB.x;
                    const rightB = nodeB.x + widthB;
                    const topB = nodeB.y;
                    const bottomB = nodeB.y + heightB;

                    const overlapX = Math.max(0, Math.min(rightA, rightB) - Math.max(leftA, leftB));
                    const overlapY = Math.max(0, Math.min(bottomA, bottomB) - Math.max(topA, topB));

                    if (overlapX > 0 && overlapY > 0) {
                        const maxOverlap = Math.max(overlapX, overlapY);
                        const force = maxOverlap * (isLargeSet ? 3.0 : 2.0);

                        const fx = (dx / distance) * force;
                        const fy = (dy / distance) * force;

                        forces.get(nodeA.id).x -= fx;
                        forces.get(nodeA.id).y -= fy;
                        forces.get(nodeB.id).x += fx;
                        forces.get(nodeB.id).y += fy;
                    } else {
                        const gapX = Math.max(leftB - rightA, leftA - rightB, 0);
                        const gapY = Math.max(topB - bottomA, topA - bottomB, 0);
                        const edgeDist = Math.sqrt(gapX * gapX + gapY * gapY);

                        const effectiveMinSpacing = (nodeA.isGroup && nodeB.isGroup)
                            ? MIN_SPACING * 1.5
                            : MIN_SPACING;

                        if (edgeDist < effectiveMinSpacing && distance > 0) {
                            const groupMultiplier = (nodeA.isGroup && nodeB.isGroup) ? 2.0 : 1.0;
                            const force = (effectiveMinSpacing - edgeDist) * repulsionStrength * 0.5 * groupMultiplier;

                            const fx = (dx / distance) * force;
                            const fy = (dy / distance) * force;

                            forces.get(nodeA.id).x -= fx;
                            forces.get(nodeA.id).y -= fy;
                            forces.get(nodeB.id).x += fx;
                            forces.get(nodeB.id).y += fy;
                        }
                    }
                }
            }

            connections.forEach(conn => {
                const nodeA = virtualNodes.find(n => n.cardIds.includes(conn.from));
                const nodeB = virtualNodes.find(n => n.cardIds.includes(conn.to));

                if (!nodeA || !nodeB) return;
                if (nodeA.id === nodeB.id) return;

                const widthA = nodeA.width;
                const heightA = nodeA.height;
                const widthB = nodeB.width;
                const heightB = nodeB.height;
                if (!widthA || !heightA || !widthB || !heightB) return;

                const centerA = { x: nodeA.x + widthA / 2, y: nodeA.y + heightA / 2 };
                const centerB = { x: nodeB.x + widthB / 2, y: nodeB.y + heightB / 2 };

                const dx = centerB.x - centerA.x;
                const dy = centerB.y - centerA.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance === 0) return;

                const deviation = distance - IDEAL_CONNECTION_DISTANCE;

                let force;
                if (deviation > 0) {
                    force = deviation * springStrength * (1 + deviation / 100);
                } else {
                    force = deviation * springStrength;
                }

                const fx = (dx / distance) * force;
                const fy = (dy / distance) * force;

                forces.get(nodeA.id).x += fx;
                forces.get(nodeA.id).y += fy;
                forces.get(nodeB.id).x -= fx;
                forces.get(nodeB.id).y -= fy;
            });

            const CENTER_GRAVITY = isLargeSet ? 0.2 : 0.15;
            virtualNodes.forEach(node => {
                const centerX = node.x + node.width / 2;
                const centerY = node.y + node.height / 2;

                const dx = canvasCenterX - centerX;
                const dy = canvasCenterY - centerY;

                forces.get(node.id).x += dx * CENTER_GRAVITY;
                forces.get(node.id).y += dy * CENTER_GRAVITY;
            });

            let maxMovement = 0;
            const MAX_MOVE_PER_FRAME = isLargeSet ? 30 : 50;

            virtualNodes.forEach(node => {
                const force = forces.get(node.id);

                let moveX = force.x * temperature * DAMPING;
                let moveY = force.y * temperature * DAMPING;

                const movement = Math.sqrt(moveX * moveX + moveY * moveY);
                if (movement > MAX_MOVE_PER_FRAME) {
                    const ratio = MAX_MOVE_PER_FRAME / movement;
                    moveX *= ratio;
                    moveY *= ratio;
                }

                node.x += moveX;
                node.y += moveY;

                if (node.isGroup && node.offsets) {
                    node.cardIds.forEach(cardId => {
                        const card = cards.find(c => c.id === cardId);
                        if (card) {
                            const offset = node.offsets.get(cardId);
                            if (offset) {
                                card.x = node.x + offset.x;
                                card.y = node.y + offset.y;
                            }
                        }
                    });
                } else {
                    const card = cards.find(c => c.id === node.id);
                    if (card) {
                        card.x = node.x;
                        card.y = node.y;
                    }
                }

                maxMovement = Math.max(maxMovement, movement);
            });

            const shouldUpdateDOM = (frame % DOM_UPDATE_INTERVAL === 0) || (frame === MAX_FRAMES);

            if (shouldUpdateDOM) {
                cards.forEach(card => {
                    const cardEl = cardElements.get(card.id);
                    if (cardEl) {
                        cardEl.style.left = `${card.x}px`;
                        cardEl.style.top = `${card.y}px`;
                    }
                });
                this.board.connectionManager.updateAllConnections();
            }

            if (frame >= MAX_FRAMES || maxMovement < convergenceThreshold) {
                this.board.isOrganizing = false;
                this.quickFixOverlaps(cardSizes);

                cardGroups.forEach(group => {
                    this.board.groupManager.updateGroupBounds(group.id);
                });

                this.board.dataManager.saveToStorage();
                this.board.notification.show('✅ 整理完成');
                this.board.canvasNavigator.throttledUpdateNavigator();
                setTimeout(() => this.board.fitView(), 100);
            } else {
                requestAnimationFrame(animate);
            }
        };

        requestAnimationFrame(animate);
    }

    quickFixOverlaps(cardSizes) {
        const { cards, cardGroups, cardsLayer } = this.board;
        
        const SAFE_MARGIN = 15;
        const GROUP_PADDING = 15;
        const MAX_ITERATIONS = 10;
        let iteration = 0;
        let hasOverlap = true;

        const buildVirtualNodes = () => {
            const virtualNodes = [];
            const groupedCardIds = new Set();

            const calculateGroupBounds = (cardIds) => {
                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                cardIds.forEach(cardId => {
                    const card = cards.find(c => c.id === cardId);
                    const size = cardSizes.get(cardId);
                    if (!card || !size) return;
                    minX = Math.min(minX, card.x);
                    minY = Math.min(minY, card.y);
                    maxX = Math.max(maxX, card.x + size.width);
                    maxY = Math.max(maxY, card.y + size.height);
                });
                return { minX, minY, maxX, maxY };
            };

            const visitedGroups = new Set();

            cardGroups.forEach(group => {
                if (visitedGroups.has(group.id)) return;
                if (group.cardIds.length < 2) return;

                const connectedGroups = this.board.getConnectedGroups(group.id);
                connectedGroups.forEach(g => visitedGroups.add(g.id));

                const allCardIds = new Set();
                connectedGroups.forEach(g => {
                    g.cardIds.forEach(cardId => allCardIds.add(cardId));
                });

                const cardIdsArray = Array.from(allCardIds);
                const bounds = calculateGroupBounds(cardIdsArray);
                if (bounds.minX === Infinity) return;

                virtualNodes.push({
                    isGroup: true,
                    cardIds: cardIdsArray,
                    x: bounds.minX - GROUP_PADDING,
                    y: bounds.minY - GROUP_PADDING,
                    width: (bounds.maxX - bounds.minX) + GROUP_PADDING * 2,
                    height: (bounds.maxY - bounds.minY) + GROUP_PADDING * 2
                });

                cardIdsArray.forEach(cardId => groupedCardIds.add(cardId));
            });

            cards.forEach(card => {
                if (!groupedCardIds.has(card.id)) {
                    const size = cardSizes.get(card.id);
                    if (!size) return;
                    virtualNodes.push({
                        isGroup: false,
                        cardIds: [card.id],
                        x: card.x,
                        y: card.y,
                        width: size.width,
                        height: size.height
                    });
                }
            });

            return virtualNodes;
        };

        while (hasOverlap && iteration < MAX_ITERATIONS) {
            hasOverlap = false;
            iteration++;

            const virtualNodes = buildVirtualNodes();

            for (let i = 0; i < virtualNodes.length; i++) {
                for (let j = i + 1; j < virtualNodes.length; j++) {
                    const nodeA = virtualNodes[i];
                    const nodeB = virtualNodes[j];

                    const leftA = nodeA.x;
                    const rightA = nodeA.x + nodeA.width;
                    const topA = nodeA.y;
                    const bottomA = nodeA.y + nodeA.height;

                    const leftB = nodeB.x;
                    const rightB = nodeB.x + nodeB.width;
                    const topB = nodeB.y;
                    const bottomB = nodeB.y + nodeB.height;

                    const overlapX = Math.max(0, Math.min(rightA, rightB) - Math.max(leftA, leftB));
                    const overlapY = Math.max(0, Math.min(bottomA, bottomB) - Math.max(topA, topB));

                    if (overlapX > 0 && overlapY > 0) {
                        hasOverlap = true;

                        const centerA = { x: nodeA.x + nodeA.width / 2, y: nodeA.y + nodeA.height / 2 };
                        const centerB = { x: nodeB.x + nodeB.width / 2, y: nodeB.y + nodeB.height / 2 };

                        const dx = centerB.x - centerA.x;
                        const dy = centerB.y - centerA.y;
                        const distance = Math.sqrt(dx * dx + dy * dy) || 1;
                        const dirX = dx / distance;
                        const dirY = dy / distance;

                        let pushAmount;
                        if (overlapX < overlapY) {
                            pushAmount = (overlapX + SAFE_MARGIN) / 2;
                        } else {
                            pushAmount = (overlapY + SAFE_MARGIN) / 2;
                        }

                        const moveCards = (node, moveX, moveY) => {
                            node.cardIds.forEach(cardId => {
                                const card = cards.find(c => c.id === cardId);
                                if (card) {
                                    card.x += moveX;
                                    card.y += moveY;
                                    const cardEl = cardsLayer.querySelector(`[data-id="${cardId}"]`);
                                    if (cardEl) {
                                        cardEl.style.left = `${card.x}px`;
                                        cardEl.style.top = `${card.y}px`;
                                    }
                                }
                            });
                        };

                        moveCards(nodeA, -dirX * pushAmount, -dirY * pushAmount);
                        moveCards(nodeB, dirX * pushAmount, dirY * pushAmount);
                    }
                }
            }
        }

        this.board.connectionManager.updateAllConnections();

        if (iteration > 0) {
            console.log(`[快速修复] 完成 ${iteration} 次迭代`);
        }
    }

    fixOverlappingCards(cardSizes) {
        const { cards, cardGroups, cardsLayer } = this.board;
        
        const SAFE_MARGIN = 40;
        const GROUP_PADDING = 25;
        let hasOverlap = true;
        let iterations = 0;
        const MAX_ITERATIONS = 15;

        const virtualNodes = [];
        const cardToNode = new Map();
        const groupedCardIds = new Set();

        const calculateGroupBounds = (cardIds) => {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            cardIds.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                const size = cardSizes.get(cardId);
                if (!card || !size) return;
                minX = Math.min(minX, card.x);
                minY = Math.min(minY, card.y);
                maxX = Math.max(maxX, card.x + size.width);
                maxY = Math.max(maxY, card.y + size.height);
            });
            return { minX, minY, maxX, maxY };
        };

        const visitedGroups = new Set();
        const superGroups = [];

        cardGroups.forEach(group => {
            if (visitedGroups.has(group.id)) return;
            if (group.cardIds.length < 2) return;

            const connectedGroups = this.board.getConnectedGroups(group.id);
            connectedGroups.forEach(g => visitedGroups.add(g.id));

            const allCardIds = new Set();
            connectedGroups.forEach(g => {
                g.cardIds.forEach(cardId => allCardIds.add(cardId));
            });

            superGroups.push({
                id: `__super_${superGroups.length}__`,
                cardIds: Array.from(allCardIds)
            });
        });

        superGroups.forEach((superGroup) => {
            const bounds = calculateGroupBounds(superGroup.cardIds);
            if (bounds.minX === Infinity) return;

            const nodeIndex = virtualNodes.length;
            virtualNodes.push({
                id: superGroup.id,
                isGroup: true,
                cardIds: [...superGroup.cardIds],
                x: bounds.minX - GROUP_PADDING,
                y: bounds.minY - GROUP_PADDING,
                width: (bounds.maxX - bounds.minX) + GROUP_PADDING * 2,
                height: (bounds.maxY - bounds.minY) + GROUP_PADDING * 2
            });

            superGroup.cardIds.forEach(cardId => {
                cardToNode.set(cardId, nodeIndex);
                groupedCardIds.add(cardId);
            });
        });

        cards.forEach(card => {
            if (!groupedCardIds.has(card.id)) {
                const size = cardSizes.get(card.id);
                if (!size) return;

                const nodeIndex = virtualNodes.length;
                virtualNodes.push({
                    id: card.id,
                    isGroup: false,
                    cardIds: [card.id],
                    x: card.x,
                    y: card.y,
                    width: size.width,
                    height: size.height
                });
                cardToNode.set(card.id, nodeIndex);
            }
        });

        const moveNode = (node, moveX, moveY) => {
            node.x += moveX;
            node.y += moveY;
            node.cardIds.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                if (card) {
                    card.x += moveX;
                    card.y += moveY;
                    const cardEl = cardsLayer.querySelector(`[data-id="${cardId}"]`);
                    if (cardEl) {
                        cardEl.style.left = `${card.x}px`;
                        cardEl.style.top = `${card.y}px`;
                    }
                }
            });
        };

        const updateGroupBounds = (node) => {
            if (!node.isGroup) return;
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            node.cardIds.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                const size = cardSizes.get(cardId);
                if (!card || !size) return;
                minX = Math.min(minX, card.x);
                minY = Math.min(minY, card.y);
                maxX = Math.max(maxX, card.x + size.width);
                maxY = Math.max(maxY, card.y + size.height);
            });
            node.x = minX - GROUP_PADDING;
            node.y = minY - GROUP_PADDING;
            node.width = (maxX - minX) + GROUP_PADDING * 2;
            node.height = (maxY - minY) + GROUP_PADDING * 2;
        };

        while (hasOverlap && iterations < MAX_ITERATIONS) {
            hasOverlap = false;
            iterations++;

            for (let i = 0; i < virtualNodes.length; i++) {
                for (let j = i + 1; j < virtualNodes.length; j++) {
                    const nodeA = virtualNodes[i];
                    const nodeB = virtualNodes[j];

                    const leftA = nodeA.x;
                    const rightA = nodeA.x + nodeA.width;
                    const topA = nodeA.y;
                    const bottomA = nodeA.y + nodeA.height;

                    const leftB = nodeB.x;
                    const rightB = nodeB.x + nodeB.width;
                    const topB = nodeB.y;
                    const bottomB = nodeB.y + nodeB.height;

                    const overlapX = Math.max(0, Math.min(rightA, rightB) - Math.max(leftA, leftB));
                    const overlapY = Math.max(0, Math.min(bottomA, bottomB) - Math.max(topA, topB));

                    if (overlapX > 0 && overlapY > 0) {
                        hasOverlap = true;

                        const centerA = { x: nodeA.x + nodeA.width / 2, y: nodeA.y + nodeA.height / 2 };
                        const centerB = { x: nodeB.x + nodeB.width / 2, y: nodeB.y + nodeB.height / 2 };

                        const dx = centerB.x - centerA.x;
                        const dy = centerB.y - centerA.y;
                        const distance = Math.sqrt(dx * dx + dy * dy) || 1;
                        const dirX = dx / distance;
                        const dirY = dy / distance;

                        let pushAmount;
                        if (overlapX < overlapY) {
                            pushAmount = (overlapX + SAFE_MARGIN) / 2;
                        } else {
                            pushAmount = (overlapY + SAFE_MARGIN) / 2;
                        }

                        moveNode(nodeA, -dirX * pushAmount, -dirY * pushAmount);
                        moveNode(nodeB, dirX * pushAmount, dirY * pushAmount);

                        updateGroupBounds(nodeA);
                        updateGroupBounds(nodeB);
                    }
                }
            }
        }

        this.board.connectionManager.updateAllConnections();

        if (iterations > 0) {
            console.log(`[碰撞修复] 完成 ${iterations} 次迭代，${virtualNodes.length} 个虚拟节点`);
        }
    }

    buildVirtualNodes() {
        const { cards, cardGroups, selectedCards, cardsLayer } = this.board;
        
        const nodes = [];
        const cardToNode = new Map();
        const groupedCardIds = new Set();

        const calculateGroupBounds = (cardIds) => {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            cardIds.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                if (!card) return;
                const cardEl = cardsLayer.querySelector(`[data-id="${cardId}"]`);
                const width = cardEl ? cardEl.offsetWidth : (card.width || 200);
                const height = cardEl ? cardEl.offsetHeight : 150;
                minX = Math.min(minX, card.x);
                minY = Math.min(minY, card.y);
                maxX = Math.max(maxX, card.x + width);
                maxY = Math.max(maxY, card.y + height);
            });
            return { minX, minY, maxX, maxY };
        };

        const boundsOverlap = (a, b) => {
            return !(a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY);
        };

        const groupInfos = [];
        cardGroups.forEach(group => {
            if (group.cardIds.length >= 2) {
                const groupCards = cards.filter(c => group.cardIds.includes(c.id));
                if (groupCards.length < 2) return;
                const bounds = calculateGroupBounds(group.cardIds);
                groupInfos.push({
                    id: group.id,
                    label: group.label,
                    cardIds: [...group.cardIds],
                    bounds: bounds
                });
            }
        });

        const parent = new Map();
        groupInfos.forEach(g => parent.set(g.id, g.id));

        const find = (id) => {
            if (parent.get(id) !== id) {
                parent.set(id, find(parent.get(id)));
            }
            return parent.get(id);
        };

        const union = (id1, id2) => {
            const root1 = find(id1);
            const root2 = find(id2);
            if (root1 !== root2) {
                parent.set(root1, root2);
            }
        };

        for (let i = 0; i < groupInfos.length; i++) {
            for (let j = i + 1; j < groupInfos.length; j++) {
                if (boundsOverlap(groupInfos[i].bounds, groupInfos[j].bounds)) {
                    union(groupInfos[i].id, groupInfos[j].id);
                }
            }
        }

        const mergedGroups = new Map();
        groupInfos.forEach(g => {
            const root = find(g.id);
            if (!mergedGroups.has(root)) {
                mergedGroups.set(root, { cardIds: [], labels: [] });
            }
            mergedGroups.get(root).cardIds.push(...g.cardIds);
            mergedGroups.get(root).labels.push(g.label);
        });

        mergedGroups.forEach((merged, rootId) => {
            const bounds = calculateGroupBounds(merged.cardIds);
            if (bounds.minX === Infinity) return;

            const offsets = new Map();
            merged.cardIds.forEach(cardId => {
                const card = cards.find(c => c.id === cardId);
                if (card) {
                    offsets.set(cardId, {
                        x: card.x - bounds.minX,
                        y: card.y - bounds.minY
                    });
                }
            });

            const node = {
                id: rootId,
                isGroup: true,
                cardIds: [...merged.cardIds],
                x: bounds.minX,
                y: bounds.minY,
                width: bounds.maxX - bounds.minX,
                height: bounds.maxY - bounds.minY,
                offsets: offsets
            };
            nodes.push(node);

            merged.cardIds.forEach(cardId => {
                cardToNode.set(cardId, rootId);
                groupedCardIds.add(cardId);
            });
        });

        const selectedCardIds = new Set(selectedCards);
        const ungroupedSelectedIds = new Set(
            Array.from(selectedCardIds).filter(id => !groupedCardIds.has(id))
        );

        if (ungroupedSelectedIds.size >= 2) {
            const selectedCardsList = cards.filter(c => ungroupedSelectedIds.has(c.id));
            const bounds = this.board.calculateCardsBounds(selectedCardsList);

            const offsets = new Map();
            selectedCardsList.forEach(card => {
                offsets.set(card.id, {
                    x: card.x - bounds.minX,
                    y: card.y - bounds.minY
                });
            });

            const node = {
                id: '__selection__',
                isGroup: true,
                cardIds: Array.from(ungroupedSelectedIds),
                x: bounds.minX,
                y: bounds.minY,
                width: bounds.maxX - bounds.minX,
                height: bounds.maxY - bounds.minY,
                offsets: offsets
            };
            nodes.push(node);

            ungroupedSelectedIds.forEach(cardId => {
                cardToNode.set(cardId, '__selection__');
                groupedCardIds.add(cardId);
            });
        }

        cards.forEach(card => {
            if (!groupedCardIds.has(card.id)) {
                const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
                const width = cardEl ? cardEl.offsetWidth : (card.width || 200);
                const height = cardEl ? cardEl.offsetHeight : 150;

                const node = {
                    id: card.id,
                    isGroup: false,
                    cardIds: [card.id],
                    x: card.x,
                    y: card.y,
                    width: width,
                    height: height,
                    offsets: new Map([[card.id, { x: 0, y: 0 }]])
                };
                nodes.push(node);
                cardToNode.set(card.id, card.id);
            }
        });

        return { nodes, cardToNode, groupedCardIds };
    }

    async calculateDagreLayout(nodes, connections, config = {}) {
        const dagre = await getDagre();
        const defaultConfig = {
            direction: 'TB',
            nodeSpacing: 50,
            rankSpacing: 80,
            marginX: 20,
            marginY: 20
        };
        const cfg = { ...defaultConfig, ...config };

        const g = new dagre.graphlib.Graph();
        g.setGraph({
            rankdir: cfg.direction,
            nodesep: cfg.nodeSpacing,
            ranksep: cfg.rankSpacing,
            marginx: cfg.marginX,
            marginy: cfg.marginY
        });
        g.setDefaultEdgeLabel(() => ({}));

        nodes.forEach(node => {
            g.setNode(node.id, {
                width: node.width,
                height: node.height
            });
        });

        connections.forEach(conn => {
            const fromNode = nodes.find(n => n.cardIds.includes(conn.from));
            const toNode = nodes.find(n => n.cardIds.includes(conn.to));
            if (fromNode && toNode && fromNode.id !== toNode.id) {
                g.setEdge(fromNode.id, toNode.id);
            }
        });

        try {
            dagre.layout(g);
        } catch (e) {
            console.error('[Dagre] 布局计算失败:', e);
            return new Map();
        }

        const positions = new Map();
        g.nodes().forEach(nodeId => {
            const node = g.node(nodeId);
            if (node) {
                positions.set(nodeId, {
                    x: node.x - node.width / 2,
                    y: node.y - node.height / 2
                });
            }
        });

        return positions;
    }

    separateConnectedAndIsolated(nodes, cardToNode) {
        const { connections } = this.board;
        
        const connectedNodeIds = new Set();
        const relevantConnections = [];

        connections.forEach(conn => {
            const fromNodeId = cardToNode.get(conn.from);
            const toNodeId = cardToNode.get(conn.to);

            if (fromNodeId && toNodeId) {
                connectedNodeIds.add(fromNodeId);
                connectedNodeIds.add(toNodeId);
                relevantConnections.push(conn);
            }
        });

        const connectedNodes = nodes.filter(n => connectedNodeIds.has(n.id));
        const isolatedNodes = nodes.filter(n => !connectedNodeIds.has(n.id));

        return { connectedNodes, isolatedNodes, relevantConnections };
    }

    detectLayoutDirection(connections, cardToNode, nodes) {
        if (connections.length === 0) {
            return 'TB';
        }

        const nodePositions = new Map();
        nodes.forEach(node => {
            nodePositions.set(node.id, { x: node.x, y: node.y, width: node.width, height: node.height });
        });

        let horizontalScore = 0;
        let verticalScore = 0;
        let horizontalCount = 0;
        let verticalCount = 0;

        connections.forEach(conn => {
            const fromNodeId = cardToNode.get(conn.from);
            const toNodeId = cardToNode.get(conn.to);

            if (!fromNodeId || !toNodeId || fromNodeId === toNodeId) return;

            const fromPos = nodePositions.get(fromNodeId);
            const toPos = nodePositions.get(toNodeId);

            if (!fromPos || !toPos) return;

            const fromCenterX = fromPos.x + (fromPos.width || 160) / 2;
            const fromCenterY = fromPos.y + (fromPos.height || 100) / 2;
            const toCenterX = toPos.x + (toPos.width || 160) / 2;
            const toCenterY = toPos.y + (toPos.height || 100) / 2;

            const dx = Math.abs(toCenterX - fromCenterX);
            const dy = Math.abs(toCenterY - fromCenterY);

            horizontalScore += dx;
            verticalScore += dy;

            if (dx > dy * 1.5) {
                horizontalCount++;
            } else if (dy > dx * 1.5) {
                verticalCount++;
            }
        });

        const scoreRatio = horizontalScore / (verticalScore || 1);
        const countRatio = horizontalCount / (verticalCount || 1);

        const direction = (scoreRatio > 1.0 || countRatio > 1.0) ? 'LR' : 'TB';

        console.log(`[布局检测] 水平得分: ${horizontalScore.toFixed(0)}, 垂直得分: ${verticalScore.toFixed(0)}, 比例: ${scoreRatio.toFixed(2)}`);
        console.log(`[布局检测] 水平连接: ${horizontalCount}, 垂直连接: ${verticalCount}, 比例: ${countRatio.toFixed(2)} → ${direction}`);

        return direction;
    }

    clusterByY(nodes, threshold) {
        const rows = [];
        const sorted = [...nodes].sort((a, b) => a.y - b.y);

        sorted.forEach(node => {
            let matched = rows.find(row =>
                Math.abs(node.y - row.avgY) <= threshold
            );

            if (matched) {
                matched.nodes.push(node);
                matched.avgY = matched.nodes.reduce((s, n) => s + n.y, 0) / matched.nodes.length;
            } else {
                rows.push({ nodes: [node], avgY: node.y });
            }
        });

        return rows;
    }

    clusterByX(nodes, threshold) {
        const cols = [];
        const sorted = [...nodes].sort((a, b) => a.x - b.x);

        sorted.forEach(node => {
            let matched = cols.find(col =>
                Math.abs(node.x - col.avgX) <= threshold
            );

            if (matched) {
                matched.nodes.push(node);
                matched.avgX = matched.nodes.reduce((s, n) => s + n.x, 0) / matched.nodes.length;
            } else {
                cols.push({ nodes: [node], avgX: node.x });
            }
        });

        return cols;
    }

    alignInPlace(isolatedNodes, config = {}) {
        const defaultConfig = {
            alignThreshold: 30,
            gridSize: 20,
            minSpacing: 40
        };
        const cfg = { ...defaultConfig, ...config };

        const positions = new Map();

        if (isolatedNodes.length === 0) {
            return positions;
        }

        const rows = this.clusterByY(isolatedNodes, cfg.alignThreshold);

        rows.forEach(row => {
            const avgY = row.nodes.reduce((sum, n) => sum + n.y, 0) / row.nodes.length;
            row.targetY = Math.round(avgY / cfg.gridSize) * cfg.gridSize;
        });

        rows.forEach(row => {
            const cols = this.clusterByX(row.nodes, cfg.alignThreshold);

            cols.forEach(col => {
                const avgX = col.nodes.reduce((sum, n) => sum + n.x, 0) / col.nodes.length;
                col.targetX = Math.round(avgX / cfg.gridSize) * cfg.gridSize;

                col.nodes.forEach(node => {
                    positions.set(node.id, {
                        x: col.targetX,
                        y: row.targetY
                    });
                });
            });
        });

        return positions;
    }

    mergeLayouts(dagrePositions, inPlacePositions) {
        const positions = new Map();

        dagrePositions.forEach((pos, id) => positions.set(id, pos));
        inPlacePositions.forEach((pos, id) => positions.set(id, pos));

        return positions;
    }

    resolveOverlaps(nodes, positions, config = {}) {
        const defaultConfig = {
            safeMargin: 40,
            maxIterations: 15
        };
        const cfg = { ...defaultConfig, ...config };

        const nodesCopy = nodes.map(node => {
            const pos = positions.get(node.id) || { x: node.x, y: node.y };
            return {
                ...node,
                x: pos.x,
                y: pos.y
            };
        });

        let hasOverlap = true;
        let iterations = 0;

        while (hasOverlap && iterations < cfg.maxIterations) {
            hasOverlap = false;
            iterations++;

            for (let i = 0; i < nodesCopy.length; i++) {
                for (let j = i + 1; j < nodesCopy.length; j++) {
                    const nodeA = nodesCopy[i];
                    const nodeB = nodesCopy[j];

                    const leftA = nodeA.x;
                    const rightA = nodeA.x + nodeA.width;
                    const topA = nodeA.y;
                    const bottomA = nodeA.y + nodeA.height;

                    const leftB = nodeB.x;
                    const rightB = nodeB.x + nodeB.width;
                    const topB = nodeB.y;
                    const bottomB = nodeB.y + nodeB.height;

                    const overlapX = Math.max(0, Math.min(rightA, rightB) - Math.max(leftA, leftB));
                    const overlapY = Math.max(0, Math.min(bottomA, bottomB) - Math.max(topA, topB));

                    if (overlapX > 0 && overlapY > 0) {
                        hasOverlap = true;

                        const centerA = { x: nodeA.x + nodeA.width / 2, y: nodeA.y + nodeA.height / 2 };
                        const centerB = { x: nodeB.x + nodeB.width / 2, y: nodeB.y + nodeB.height / 2 };

                        const dx = centerB.x - centerA.x;
                        const dy = centerB.y - centerA.y;
                        const distance = Math.sqrt(dx * dx + dy * dy) || 1;
                        const dirX = dx / distance;
                        const dirY = dy / distance;

                        let pushAmount;
                        if (overlapX < overlapY) {
                            pushAmount = (overlapX + cfg.safeMargin) / 2;
                        } else {
                            pushAmount = (overlapY + cfg.safeMargin) / 2;
                        }

                        nodeA.x -= dirX * pushAmount;
                        nodeA.y -= dirY * pushAmount;
                        nodeB.x += dirX * pushAmount;
                        nodeB.y += dirY * pushAmount;
                    }
                }
            }
        }

        const fixedPositions = new Map();
        nodesCopy.forEach(node => {
            fixedPositions.set(node.id, { x: node.x, y: node.y });
        });

        if (iterations > 0) {
            console.log(`[重叠修复] 完成 ${iterations} 次迭代`);
        }

        return fixedPositions;
    }

    animateGridTransition(originalPositions, targetPositions, duration, onComplete) {
        const { cards, cardsLayer } = this.board;
        
        const startTime = performance.now();

        const cardElements = new Map();
        cards.forEach(card => {
            const el = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (el) cardElements.set(card.id, el);
        });

        const cardCount = cards.length;
        const skipFrames = cardCount > 100 ? 2 : (cardCount > 50 ? 1 : 0);
        let frameCount = 0;

        const animate = (currentTime) => {
            frameCount++;

            if (skipFrames > 0 && frameCount % (skipFrames + 1) !== 0) {
                const elapsed = currentTime - startTime;
                if (elapsed < duration) {
                    requestAnimationFrame(animate);
                    return;
                }
            }

            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);

            const easeProgress = 1 - Math.pow(1 - progress, 3);

            cards.forEach(card => {
                const start = originalPositions.get(card.id);
                const end = targetPositions.get(card.id);

                if (!start || !end) return;

                // 动画期间只修改 DOM，不动数据模型，防止自动保存到中间状态
                const animX = start.x + (end.x - start.x) * easeProgress;
                const animY = start.y + (end.y - start.y) * easeProgress;

                const cardEl = cardElements.get(card.id);
                if (cardEl) {
                    cardEl.style.left = `${animX}px`;
                    cardEl.style.top = `${animY}px`;
                }
            });

            if (cardCount <= 50 || frameCount % 2 === 0) {
                this.board.connectionManager.updateAllConnections();
            }

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                this.board.connectionManager.updateAllConnections();
                if (onComplete) {
                    onComplete();
                }
            }
        };

        requestAnimationFrame(animate);
    }

    async organizeCardsByGrid() {
        const { cards, cardGroups } = this.board;

        if (cards.length === 0) {
            this.board.notification.show('💡 没有卡片可整理');
            return;
        }

        if (cards.length === 1) {
            this.board.notification.show('💡 只有一张卡片，无需整理');
            return;
        }

        console.log('[网格对齐] 开始优化布局...');

        const { nodes, cardToNode, groupedCardIds } = this.buildVirtualNodes();
        console.log(`[网格对齐] 构建了 ${nodes.length} 个虚拟节点`);

        const { connectedNodes, isolatedNodes, relevantConnections } =
            this.separateConnectedAndIsolated(nodes, cardToNode);
        console.log(`[网格对齐] 连接节点: ${connectedNodes.length}, 孤立节点: ${isolatedNodes.length}`);

        const originalPositions = new Map();
        cards.forEach(card => {
            originalPositions.set(card.id, { x: card.x, y: card.y });
        });

        let nodePositions = new Map();

        if (connectedNodes.length > 0) {
            try {
                const detectedDirection = this.detectLayoutDirection(relevantConnections, cardToNode, nodes);
                console.log(`[网格对齐] 检测到布局方向: ${detectedDirection}`);

                const dagrePositions = await this.calculateDagreLayout(connectedNodes, relevantConnections, {
                    direction: detectedDirection,
                    nodeSpacing: 60,
                    rankSpacing: 100
                });
                console.log(`[网格对齐] Dagre 布局完成，${dagrePositions.size} 个节点`);

                if (dagrePositions.size > 0) {
                    nodePositions = dagrePositions;
                } else {
                    // Dagre 布局失败，使用简单的网格布局
                    console.log('[网格对齐] Dagre 布局失败，使用简单网格布局');
                    nodePositions = this.simpleGridLayout(nodes);
                }
            } catch (error) {
                console.error('[网格对齐] 布局计算失败:', error);
                // 布局计算失败，使用简单的网格布局
                nodePositions = this.simpleGridLayout(nodes);
            }
        } else if (isolatedNodes.length > 0) {
            // 只有孤立节点，使用就地对齐
            const inPlacePositions = this.alignInPlace(isolatedNodes, {
                alignThreshold: 30,
                gridSize: 20
            });
            console.log(`[网格对齐] 就地对齐完成，${inPlacePositions.size} 个节点`);
            nodePositions = inPlacePositions;
        } else {
            // 所有节点都作为孤立节点处理
            const inPlacePositions = this.alignInPlace(nodes, {
                alignThreshold: 30,
                gridSize: 20
            });
            console.log(`[网格对齐] 全局就地对齐完成，${inPlacePositions.size} 个节点`);
            nodePositions = inPlacePositions;
        }

        const fixedNodePositions = this.resolveOverlaps(nodes, nodePositions, {
            safeMargin: 40,
            maxIterations: 15
        });

        const targetPositions = new Map();
        nodes.forEach(node => {
            const nodePos = fixedNodePositions.get(node.id);
            if (!nodePos) return;

            const deltaX = nodePos.x - node.x;
            const deltaY = nodePos.y - node.y;

            node.cardIds.forEach(cardId => {
                const offset = node.offsets.get(cardId) || { x: 0, y: 0 };
                const original = originalPositions.get(cardId);
                if (original) {
                    targetPositions.set(cardId, {
                        x: original.x + deltaX,
                        y: original.y + deltaY
                    });
                }
            });
        });

        // 确保所有卡片都有目标位置
        cards.forEach(card => {
            if (!targetPositions.has(card.id)) {
                targetPositions.set(card.id, { x: card.x, y: card.y });
            }
        });

        this.board._isAnimating = true;
        const DURATION = 400;
        const { cardsLayer } = this.board;
        this.animateGridTransition(originalPositions, targetPositions, DURATION, () => {
            this.board._isAnimating = false;
            cards.forEach(card => {
                const end = targetPositions.get(card.id);
                if (end) {
                    card.x = end.x;
                    card.y = end.y;
                }
                // 同步 DOM，确保数据模型与视觉位置一致
                const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
                if (cardEl) {
                    cardEl.style.left = `${card.x}px`;
                    cardEl.style.top = `${card.y}px`;
                }
            });

            cardGroups.forEach(group => {
                this.board.groupManager.updateGroupBounds(group.id);
            });

            this.board.dataManager.saveToStorage();
            this.board.notification.show('✅ 网格对齐完成');
            this.board.canvasNavigator.throttledUpdateNavigator();
            setTimeout(() => this.board.fitView(), 100);

            if (this.supabaseManager) {
                this.supabaseManager.triggerAutoSave();
            }

            console.log('[网格对齐] 布局优化完成');
        });
    }

    // 简单的网格布局实现，作为 dagre 失败时的回退
    simpleGridLayout(nodes) {
        const positions = new Map();
        const gridSize = 20;
        const spacing = 60;
        
        // 计算网格布局
        const cols = Math.ceil(Math.sqrt(nodes.length));
        let row = 0;
        let col = 0;
        
        nodes.forEach((node, index) => {
            const x = col * (node.width + spacing);
            const y = row * (node.height + spacing);
            
            positions.set(node.id, {
                x: Math.round(x / gridSize) * gridSize,
                y: Math.round(y / gridSize) * gridSize
            });
            
            col++;
            if (col >= cols) {
                col = 0;
                row++;
            }
        });
        
        console.log(`[网格对齐] 简单网格布局完成，${positions.size} 个节点`);
        return positions;
    }
}

export { LayoutManager };

console.log('[LayoutManager] 自动布局功能模块已加载');
