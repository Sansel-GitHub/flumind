/**
 * 模块名称：AI 追问渲染器
 * 职责：根据用户选择的格式渲染 AI 生成的内容
 * 
 * 依赖：
 * - board.supabaseManager（通过 board 参数访问）
 * 
 * 使用方式：
 * import { AIExpansionRenderer } from './ai/expansion-renderer.js';
 * const renderer = new AIExpansionRenderer();
 * await renderer.render(aiData, 'mindmap', parentCardId, board);
 */
class AIExpansionRenderer {
    async render(aiData, format, parentCardId, board) {
        if (!aiData || !aiData.contentBlocks || !Array.isArray(aiData.contentBlocks)) {
            throw new Error('无效的 AI 数据格式');
        }

        if (!parentCardId || !board) {
            throw new Error('缺少必需参数：parentCardId 或 board');
        }

        const contentBlocks = aiData.contentBlocks;

        if (format === 'mindmap') {
            return await this.renderAsMindmap(contentBlocks, parentCardId, board);
        } else if (format === 'text') {
            return await this.renderAsText(contentBlocks, parentCardId, board);
        } else {
            throw new Error(`不支持的输出格式: ${format}`);
        }
    }

    async renderAsMindmap(contentBlocks, parentCardId, board) {
        const createdCardIds = [];
        const parentCard = board.cards.find(c => c.id === parentCardId);

        if (!parentCard) {
            throw new Error(`父节点不存在: ${parentCardId}`);
        }

        const existingChildren = board.connections.filter(conn => conn.from === parentCardId);
        const startIndex = existingChildren.length;

        for (let i = 0; i < contentBlocks.length; i++) {
            const block = contentBlocks[i];
            const childIndex = startIndex + i;
            const totalChildren = startIndex + contentBlocks.length;

            const position = this.calculateNodePosition(
                parentCard,
                childIndex,
                totalChildren,
                board
            );

            const newCard = {
                id: `card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                title: block.title || '',
                content: block.content || '',
                x: position.x,
                y: position.y,
                color: parentCard.color || 'default',
                size: parentCard.size || 'medium',
                width: 280,
                height: 'auto'
            };

            board.coreCards.addCard(newCard, { skipEvent: true });
            board.renderCard(newCard);

            board.createConnection(
                parentCardId,
                newCard.id,
                'right',
                'left',
                { skipSave: true }
            );

            const cardElement = board.cardsLayer.querySelector(`[data-id="${newCard.id}"]`);
            if (cardElement) {
                await this.animateFadeIn(cardElement);
            }

            createdCardIds.push(newCard.id);
        }

        board.saveToStorage();

        if (board.supabaseManager) {
            try {
                board.hasUnsavedAIContent = true;
                board.supabaseManager.triggerAutoSave();
                
                setTimeout(() => {
                    if (board.hasUnsavedAIContent && !board.supabaseManager.isSaving) {
                        console.warn('[AI Expansion] 自动保存可能失败，提示用户手动保存');
                    }
                }, 3000);
            } catch (error) {
                console.error('[AI Expansion] 触发自动保存失败:', error);
                board.hasUnsavedAIContent = true;
            }
        }

        return createdCardIds;
    }

    async renderAsText(contentBlocks, parentCardId, board) {
        const parentCard = board.cards.find(c => c.id === parentCardId);

        if (!parentCard) {
            throw new Error(`父节点不存在: ${parentCardId}`);
        }

        let markdownContent = '';
        contentBlocks.forEach((block, index) => {
            markdownContent += `### ${block.title}\n\n`;
            markdownContent += `${block.content}\n\n`;
        });

        const position = {
            x: parentCard.x,
            y: parentCard.y + 200
        };

        const textCard = {
            id: `card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            title: '📝 AI 追问结果',
            content: markdownContent.trim(),
            x: position.x,
            y: position.y,
            color: 'blue',
            size: 'large',
            width: 400,
            height: 'auto'
        };

        board.coreCards.addCard(textCard, { skipEvent: true });
        board.renderCard(textCard);

        board.createConnection(
            parentCardId,
            textCard.id,
            'bottom',
            'top',
            { skipSave: true }
        );

        const cardElement = board.cardsLayer.querySelector(`[data-id="${textCard.id}"]`);
        if (cardElement) {
            await this.animateFadeIn(cardElement);
        }

        board.saveToStorage();

        if (board.supabaseManager) {
            try {
                board.hasUnsavedAIContent = true;
                board.supabaseManager.triggerAutoSave();
                
                setTimeout(() => {
                    if (board.hasUnsavedAIContent && !board.supabaseManager.isSaving) {
                        console.warn('[AI Expansion] 自动保存可能失败，提示用户手动保存');
                    }
                }, 3000);
            } catch (error) {
                console.error('[AI Expansion] 触发自动保存失败:', error);
                board.hasUnsavedAIContent = true;
            }
        }

        return [textCard.id];
    }

    calculateNodePosition(parentCard, childIndex, totalChildren, board) {
        const horizontalSpacing = 350;
        const verticalSpacing = 150;

        const baseX = parentCard.x + (parentCard.width || 280) + horizontalSpacing;
        const totalHeight = (totalChildren - 1) * verticalSpacing;
        const startY = parentCard.y - (totalHeight / 2);
        const baseY = startY + (childIndex * verticalSpacing);

        let finalX = baseX;
        let finalY = baseY;
        let attempts = 0;
        const maxAttempts = 10;

        while (attempts < maxAttempts) {
            const hasOverlap = board.cards.some(card => {
                if (card.id === parentCard.id) return false;

                const cardWidth = card.width || 280;
                const cardHeight = card.height === 'auto' ? 120 : (card.height || 120);

                const overlapX = Math.abs(card.x - finalX) < (cardWidth + 50);
                const overlapY = Math.abs(card.y - finalY) < (cardHeight + 50);

                return overlapX && overlapY;
            });

            if (!hasOverlap) {
                break;
            }

            finalY += verticalSpacing;
            attempts++;
        }

        return {
            x: finalX,
            y: finalY
        };
    }

    animateFadeIn(element) {
        return new Promise((resolve) => {
            if (!element) {
                resolve();
                return;
            }

            element.style.opacity = '0';
            element.style.transform = 'scale(0.95)';
            element.style.transition = 'opacity 300ms ease-out, transform 300ms ease-out';

            element.offsetHeight;

            requestAnimationFrame(() => {
                element.style.opacity = '1';
                element.style.transform = 'scale(1)';

                setTimeout(() => {
                    element.style.transition = '';
                    resolve();
                }, 300);
            });
        });
    }
}

export { AIExpansionRenderer };
