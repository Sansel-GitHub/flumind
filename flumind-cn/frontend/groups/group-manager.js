/**
 * 模块名称：GroupManager
 * 职责：负责卡片组的创建、删除、更新、选择等功能（纯 ES6 模块）
 * 
 * 依赖：
 * - board.cardGroups: 卡片组数组
 * - board.cards: 卡片数组
 * - board.cardsLayer: 卡片层 DOM
 * - board.groupsLayer: 组层 DOM
 * - board.groupTemplate: 组模板 DOM
 * - board.groupContextMenu: 组上下文菜单 DOM
 * - board.selectedGroup: 选中的组
 * - board.selectedCards: 选中的卡片
 * - board.isSingleGroupMode: 单组模式
 * - board.presentationMode: 演示模式
 * - board.isSpacePressed: 空格键状态
 * - board.dragState: 拖拽状态
 * - board.groupIdCounter: 组ID计数器
 * - board.supabaseManager: Supabase管理器
 * - board.showToast(): 方法
 * - board.saveToStorage(): 方法
 * - board.clearSelection(): 方法
 * - board.updateCardSelection(): 方法
 * - board.saveToHistory(): 方法
 * 
 * 使用方式：
 * import { GroupManager } from './groups/group-manager.js';
 * const groupManager = new GroupManager(board);
 * groupManager.createGroup(cardIds);
 */

class GroupManager {
    constructor(board) {
        this.board = board;
    }

    canCreateNewGroup(cardIds) {
        const { cardGroups } = this.board;
        
        if (!cardIds || cardIds.length < 2) {
            return { allowed: false, reason: '请至少选择2张卡片' };
        }
        
        for (const group of cardGroups) {
            if (group.cardIds.length === cardIds.length) {
                const isIdentical = cardIds.every(id => group.cardIds.includes(id));
                if (isIdentical) {
                    return { allowed: false, reason: `已存在相同的组"${group.label}"` };
                }
            }
        }
        
        const cardGroupSets = cardIds.map(cardId => {
            const groups = this.getGroupsByCardId(cardId);
            return new Set(groups.map(g => g.id));
        });
        
        if (cardGroupSets.length > 0 && cardGroupSets[0].size > 0) {
            let commonGroups = new Set(cardGroupSets[0]);
            for (let i = 1; i < cardGroupSets.length; i++) {
                commonGroups = new Set([...commonGroups].filter(gId => cardGroupSets[i].has(gId)));
            }
            
            for (const groupId of commonGroups) {
                const group = cardGroups.find(g => g.id === groupId);
                if (group) {
                    const allInThisGroup = cardIds.every(id => group.cardIds.includes(id));
                    if (allInThisGroup) {
                        return { allowed: false, reason: `所有卡片都已在组"${group.label}"中` };
                    }
                }
            }
        }
        
        return { allowed: true, reason: '' };
    }

    createGroup(cardIds) {
        const { cardGroups, groupIdCounter, supabaseManager } = this.board;
        
        const canCreate = this.canCreateNewGroup(cardIds);
        if (!canCreate.allowed) {
            this.board.notification.show(`⚠️ ${canCreate.reason}`);
            return null;
        }

        const cardsInOtherGroups = cardIds.filter(cardId => {
            return this.getGroupByCardId(cardId) !== null;
        });

        const id = `group-${this.board.groupIdCounter++}`;
        const group = {
            id: id,
            label: '未命名分组',
            cardIds: [...cardIds],
            color: 'blue',
            glow: false,
            borderWidth: 'medium',
            element: null
        };

        this.board.cardGroups.push(group);
        this.renderGroup(group);
        this.board.dataManager.saveToStorage();

        if (supabaseManager) {
            supabaseManager.triggerAutoSave();
        }

        if (cardsInOtherGroups.length > 0) {
            this.board.notification.show(`📦 已创建分组（${cardIds.length} 张卡片，${cardsInOtherGroups.length} 张与其他分组共享）`);
        } else {
            this.board.notification.show(`📦 已创建分组（${cardIds.length} 张卡片）`);
        }
        return group;
    }
    
    getGroupsByCardId(cardId) {
        const { cardGroups } = this.board;
        return cardGroups.filter(group => group.cardIds.includes(cardId));
    }

    calculateGroupBounds(cardIds) {
        const { cards, cardsLayer } = this.board;
        
        if (!cardIds || cardIds.length === 0) return null;

        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;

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

        const padding = 20;
        return {
            x: minX - padding,
            y: minY - padding,
            width: maxX - minX + padding * 2,
            height: maxY - minY + padding * 2
        };
    }

    renderGroup(groupData) {
        const { groupsLayer, groupTemplate } = this.board;
        
        const bounds = this.calculateGroupBounds(groupData.cardIds);
        if (!bounds) return;

        const template = groupTemplate.content.cloneNode(true);
        const groupEl = template.querySelector('.card-group');

        groupEl.dataset.id = groupData.id;
        groupEl.dataset.color = groupData.color || 'blue';
        groupEl.dataset.borderWidth = groupData.borderWidth || 'medium';
        groupEl.dataset.glow = groupData.glow ? 'true' : 'false';

        groupEl.style.left = `${bounds.x}px`;
        groupEl.style.top = `${bounds.y}px`;

        const borderEl = groupEl.querySelector('.group-border');
        borderEl.style.width = `${bounds.width}px`;
        borderEl.style.height = `${bounds.height}px`;

        const labelEl = groupEl.querySelector('.group-label');
        labelEl.textContent = groupData.label || '未命名分组';

        this.bindGroupEvents(groupEl, groupData);

        groupsLayer.appendChild(groupEl);
        groupData.element = groupEl;
    }

    deleteGroup(groupId) {
        const { cardGroups, selectedGroup, supabaseManager } = this.board;
        
        const groupIndex = cardGroups.findIndex(g => g.id === groupId);
        if (groupIndex === -1) return;

        const group = cardGroups[groupIndex];
        
        const exclusiveCards = group.cardIds.filter(cardId => {
            const otherGroups = this.getGroupsByCardId(cardId).filter(g => g.id !== groupId);
            return otherGroups.length === 0;
        });
        const sharedCards = group.cardIds.length - exclusiveCards.length;
        
        if (group.element) {
            group.element.remove();
        }

        this.board.cardGroups.splice(groupIndex, 1);

        if (selectedGroup === groupId) {
            this.board.selectedGroup = null;
        }

        this.board.dataManager.saveToStorage();

        if (supabaseManager) {
            supabaseManager.triggerAutoSave();
        }

        if (sharedCards > 0) {
            this.board.notification.show(`📤 已解散分组（${sharedCards} 张卡片仍在其他分组中）`);
        } else {
            this.board.notification.show('📤 已解散分组');
        }
    }

    updateGroupBounds(groupId) {
        const { cardGroups, cards } = this.board;
        
        const group = cardGroups.find(g => g.id === groupId);
        if (!group || !group.element) return;

        group.cardIds = group.cardIds.filter(cardId => 
            cards.some(c => c.id === cardId)
        );

        if (group.cardIds.length < 2) {
            const remainingCard = group.cardIds[0];
            if (remainingCard) {
                const otherGroups = this.getGroupsByCardId(remainingCard).filter(g => g.id !== groupId);
                if (otherGroups.length > 0) {
                    console.log(`[组更新] 组 "${group.label}" 只剩1个卡片，但该卡片属于其他 ${otherGroups.length} 个组，自动解散`);
                }
            }
            this.deleteGroup(groupId);
            return;
        }

        const bounds = this.calculateGroupBounds(group.cardIds);
        if (!bounds) return;

        group.element.style.left = `${bounds.x}px`;
        group.element.style.top = `${bounds.y}px`;

        const borderEl = group.element.querySelector('.group-border');
        borderEl.style.width = `${bounds.width}px`;
        borderEl.style.height = `${bounds.height}px`;
    }

    getGroupByCardId(cardId) {
        const { cardGroups } = this.board;
        return cardGroups.find(g => g.cardIds.includes(cardId));
    }

    addCardToGroup(cardId, groupId) {
        const { cardGroups } = this.board;
        
        const group = cardGroups.find(g => g.id === groupId);
        if (!group) return;

        if (!group.cardIds.includes(cardId)) {
            group.cardIds.push(cardId);
            this.updateGroupBounds(groupId);
            this.board.dataManager.saveToStorage();
        }
    }

    removeCardFromGroup(cardId, groupId) {
        const { cardGroups } = this.board;
        
        const group = cardGroups.find(g => g.id === groupId);
        if (!group) return;

        const index = group.cardIds.indexOf(cardId);
        if (index > -1) {
            group.cardIds.splice(index, 1);
            this.updateGroupBounds(groupId);
        }
    }

    selectGroup(groupId) {
        const { cardGroups, selectedCards, selectedGroup, isSingleGroupMode } = this.board;
        
        const group = cardGroups.find(g => g.id === groupId);
        if (!group) return;

        this.board.cardOperations.clearSelection();

        const connectedGroups = this.getConnectedGroups(groupId);
        
        const allCardIds = new Set();
        connectedGroups.forEach(g => {
            g.cardIds.forEach(cardId => allCardIds.add(cardId));
        });
        
        allCardIds.forEach(cardId => {
            this.board.selectedCards.add(cardId);
        });

        this.board.selectedGroup = groupId;
        this.board.isSingleGroupMode = false;
        this.board.cardOperations.updateCardSelection();
        this.updateGroupSelection();

        if (connectedGroups.length > 1) {
            this.board.notification.show(`📦 已选中 ${connectedGroups.length} 个关联分组（${allCardIds.size} 张卡片）`);
        } else {
            this.board.notification.show(`📦 已选中分组（${group.cardIds.length} 张卡片）`);
        }
    }
    
    selectSingleGroup(groupId) {
        const { cardGroups, selectedCards, selectedGroup, isSingleGroupMode } = this.board;
        
        const group = cardGroups.find(g => g.id === groupId);
        if (!group) return;

        this.board.cardOperations.clearSelection();

        group.cardIds.forEach(cardId => {
            this.board.selectedCards.add(cardId);
        });

        this.board.selectedGroup = groupId;
        this.board.isSingleGroupMode = true;
        this.board.cardOperations.updateCardSelection();
        this.updateSingleGroupSelection(groupId);

        this.board.notification.show(`📦 已选中单个分组（${group.cardIds.length} 张卡片）`);
    }
    
    getConnectedGroups(groupId) {
        const { cardGroups } = this.board;
        
        const visited = new Set();
        const result = [];
        
        const dfs = (gId) => {
            if (visited.has(gId)) return;
            visited.add(gId);
            
            const group = cardGroups.find(g => g.id === gId);
            if (!group) return;
            
            result.push(group);
            
            group.cardIds.forEach(cardId => {
                const otherGroups = this.getGroupsByCardId(cardId);
                otherGroups.forEach(og => {
                    if (!visited.has(og.id)) {
                        dfs(og.id);
                    }
                });
            });
        };
        
        dfs(groupId);
        return result;
    }

    updateGroupSelection() {
        const { groupsLayer, selectedGroup } = this.board;
        
        const connectedGroupIds = new Set();
        if (selectedGroup) {
            const connectedGroups = this.getConnectedGroups(selectedGroup);
            connectedGroups.forEach(g => connectedGroupIds.add(g.id));
        }
        
        groupsLayer.querySelectorAll('.card-group').forEach(groupEl => {
            const groupId = groupEl.dataset.id;
            const isSelected = connectedGroupIds.has(groupId);
            groupEl.classList.toggle('selected', isSelected);
        });
    }
    
    updateSingleGroupSelection(groupId) {
        const { groupsLayer } = this.board;
        
        groupsLayer.querySelectorAll('.card-group').forEach(groupEl => {
            const gId = groupEl.dataset.id;
            groupEl.classList.toggle('selected', gId === groupId);
        });
    }

    bindGroupEvents(groupEl, groupData) {
        const { presentationMode, selectedCards, cards, dragState } = this.board;
        
        const borderEl = groupEl.querySelector('.group-border');
        const labelEl = groupEl.querySelector('.group-label');
        
        let clickTimer = null;
        const DOUBLE_CLICK_DELAY = 250;

        borderEl.addEventListener('mousedown', (e) => {
            if (presentationMode && presentationMode.isActive) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            
            if (this.board.isSpacePressed) {
                return;
            }
            
            if (e.button !== 0) return;
            e.stopPropagation();
            
            if (e.detail >= 2) {
                return;
            }

            this.selectGroup(groupData.id);

            const initialPositions = new Map();
            this.board.selectedCards.forEach(cardId => {
                const card = this.board.cards.find(c => c.id === cardId);
                if (card) {
                    initialPositions.set(cardId, { x: card.x, y: card.y });
                }
            });

            this.board.dragState = {
                isDragging: true,
                startX: e.clientX,
                startY: e.clientY,
                cardId: null,
                offsetX: 0,
                offsetY: 0,
                initialPositions: initialPositions,
                isGroupDrag: true,
                groupId: groupData.id
            };

            this.board.dataManager.saveToHistory();
        });

        borderEl.addEventListener('contextmenu', (e) => {
            if (presentationMode && presentationMode.isActive) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            
            e.preventDefault();
            e.stopPropagation();
            this.selectGroup(groupData.id);
            this.showGroupContextMenu(groupData.id, e.clientX, e.clientY);
        });

        borderEl.addEventListener('dblclick', (e) => {
            if (presentationMode && presentationMode.isActive) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            
            e.preventDefault();
            e.stopPropagation();
            
            this.selectSingleGroup(groupData.id);
            
            const initialPositions = new Map();
            this.board.selectedCards.forEach(cardId => {
                const card = this.board.cards.find(c => c.id === cardId);
                if (card) {
                    initialPositions.set(cardId, { x: card.x, y: card.y });
                }
            });

            this.board.dragState = {
                isDragging: true,
                startX: e.clientX,
                startY: e.clientY,
                cardId: null,
                offsetX: 0,
                offsetY: 0,
                initialPositions: initialPositions,
                isGroupDrag: true,
                groupId: groupData.id,
                isSingleGroupDrag: true
            };

            this.board.dataManager.saveToHistory();
        });

        labelEl.addEventListener('dblclick', (e) => {
            if (presentationMode && presentationMode.isActive) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            
            e.preventDefault();
            e.stopPropagation();
            this.startEditGroupLabel(groupData.id);
        });
    }

    showGroupContextMenu(groupId, x, y) {
        const { groupContextMenu, cardGroups } = this.board;
        
        this.board.groupContextMenuId = groupId;
        const group = cardGroups.find(g => g.id === groupId);
        if (!group) return;

        groupContextMenu.style.display = 'block';
        
        const menuRect = groupContextMenu.getBoundingClientRect();
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        
        let finalX = x;
        let finalY = y;
        
        if (x + menuRect.width > viewportWidth) {
            finalX = x - menuRect.width;
        }
        
        if (y + menuRect.height > viewportHeight) {
            finalY = y - menuRect.height;
        }
        
        finalX = Math.max(0, finalX);
        finalY = Math.max(0, finalY);
        
        groupContextMenu.style.left = `${finalX}px`;
        groupContextMenu.style.top = `${finalY}px`;

        groupContextMenu.querySelectorAll('.group-color').forEach(option => {
            option.classList.toggle('selected', option.dataset.color === group.color);
        });

        groupContextMenu.querySelectorAll('.border-width-option').forEach(option => {
            option.classList.toggle('selected', option.dataset.width === group.borderWidth);
        });

        const glowIndicator = groupContextMenu.querySelector('.glow-toggle-indicator');
        if (glowIndicator) {
            glowIndicator.classList.toggle('active', group.glow);
        }
    }

    hideGroupContextMenu() {
        const { groupContextMenu } = this.board;
        
        if (groupContextMenu) {
            groupContextMenu.style.display = 'none';
        }
        this.board.groupContextMenuId = null;
    }

    changeGroupColor(groupId, color) {
        const { cardGroups, supabaseManager } = this.board;
        
        const group = cardGroups.find(g => g.id === groupId);
        if (!group) return;

        group.color = color;
        if (group.element) {
            group.element.dataset.color = color;
        }

        this.board.dataManager.saveToStorage();
        if (supabaseManager) {
            supabaseManager.triggerAutoSave();
        }
    }

    changeGroupBorderWidth(groupId, width) {
        const { cardGroups, supabaseManager } = this.board;
        
        const group = cardGroups.find(g => g.id === groupId);
        if (!group) return;

        group.borderWidth = width;
        if (group.element) {
            group.element.dataset.borderWidth = width;
        }

        this.board.dataManager.saveToStorage();
        if (supabaseManager) {
            supabaseManager.triggerAutoSave();
        }
    }

    startEditGroupLabel(groupId) {
        const { cardGroups } = this.board;
        
        const group = cardGroups.find(g => g.id === groupId);
        if (!group || !group.element) return;

        this.board.isEditingGroupLabel = true;
        const labelEl = group.element.querySelector('.group-label');
        
        labelEl.classList.add('editing');
        labelEl.contentEditable = 'true';
        labelEl.focus();

        const range = document.createRange();
        range.selectNodeContents(labelEl);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);

        const finishEdit = () => {
            this.finishEditGroupLabel(groupId);
            labelEl.removeEventListener('blur', finishEdit);
            labelEl.removeEventListener('keydown', handleKeydown);
        };

        const handleKeydown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                finishEdit();
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                labelEl.textContent = group.label;
                finishEdit();
            }
        };

        labelEl.addEventListener('blur', finishEdit);
        labelEl.addEventListener('keydown', handleKeydown);
    }

    finishEditGroupLabel(groupId) {
        const { cardGroups, supabaseManager } = this.board;
        
        const group = cardGroups.find(g => g.id === groupId);
        if (!group || !group.element) return;

        this.board.isEditingGroupLabel = false;
        const labelEl = group.element.querySelector('.group-label');
        
        labelEl.classList.remove('editing');
        labelEl.contentEditable = 'false';

        let newLabel = labelEl.textContent.trim();
        if (!newLabel) {
            newLabel = '未命名分组';
            labelEl.textContent = newLabel;
        }

        group.label = newLabel;

        this.board.dataManager.saveToStorage();
        if (supabaseManager) {
            supabaseManager.triggerAutoSave();
        }
    }
}

export { GroupManager };
