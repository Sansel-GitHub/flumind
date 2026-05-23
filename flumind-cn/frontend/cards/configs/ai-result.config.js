/**
 * 模块名称：AI Result Card Config
 * 职责：AI 结果卡片配置
 */

import { CardType } from '../../constants/card-types.js';
import { renderContentWithLinks, autoResizeCard } from '../utils/index.js';

export const aiResultCardConfig = {
    type: CardType.AI_RESULT,
    
    metadata: {
        displayName: 'AI 结果',
        icon: '📊',
        cssClass: 'card-ai card-ai-result',
        description: 'AI 执行结果卡片，由系统自动创建',
        defaultColor: 'mint',
        display: {
            showTitle: true,
            showContent: true,
            showImage: false,
            showStatusIndicator: true,
            readonly: true
        },
        editor: {
            title: { show: true, readonly: true },
            content: { show: true, readonly: true },
            image: { show: false },
            color: { show: false }
        },
        runnable: false
    },
    
    defaultProps: {
        color: 'mint',
        size: 'medium'
    },
    
    renderer: (card, container, options = {}) => {
        const {
            cardTemplate,
            bindCardEvents,
            updateNavigator,
            connections = [],
            renderConnection
        } = options;
        
        let cardEl;
        
        if (cardTemplate && cardTemplate.content) {
            const template = cardTemplate.content.cloneNode(true);
            cardEl = template.querySelector('.card');
        }
        
        if (!cardEl) {
            cardEl = document.createElement('div');
            cardEl.className = 'card card-ai card-ai-result';
            cardEl.innerHTML = `
                <div class="card-header">
                    <div class="card-title"></div>
                </div>
                <div class="card-content"></div>
                <div class="card-image-container" style="display: none;">
                    <img class="card-image" />
                </div>
            `;
        }
        
        cardEl.dataset.id = card.id;
        cardEl.dataset.type = CardType.AI_RESULT;
        cardEl.setAttribute('data-ai-type', card.aiType || CardType.AI_RESULT);
        cardEl.setAttribute('data-ai-status', card.aiStatus || 'pending');
        cardEl.classList.add('ai-card');
        cardEl.classList.add(`ai-card-${card.aiType || CardType.AI_RESULT}`);
        
        cardEl.style.left = `${card.x || 0}px`;
        cardEl.style.top = `${card.y || 0}px`;
        
        if (card.width) cardEl.style.width = `${card.width}px`;
        if (card.height && card.height !== 'auto') {
            cardEl.style.height = `${card.height}px`;
        } else {
            cardEl.style.height = 'auto';
        }
        
        const color = card.color || 'mint';
        cardEl.setAttribute('data-color', color);
        
        if (card.status) cardEl.setAttribute('data-status', card.status);
        
        const titleText = (card.title || '').trim();
        const hasTitle = titleText !== '';
        const hasContent = !!(card.content && card.content.trim() !== '');
        
        cardEl.setAttribute('data-has-content', hasContent ? 'true' : 'false');
        
        if (card.highlight) {
            cardEl.classList.add('highlight');
        }

        const titleEl = cardEl.querySelector('.card-title');
        const contentEl = cardEl.querySelector('.card-content');

        if (hasTitle) {
            titleEl.textContent = card.title;
            titleEl.style.display = 'block';
        } else {
            titleEl.textContent = 'AI 结果';
            titleEl.style.display = 'block';
        }

        if (hasContent) {
            contentEl.innerHTML = renderContentWithLinks(card.content);
            contentEl.style.display = 'block';
        } else {
            contentEl.style.display = 'none';
        }

        const statusIndicator = document.createElement('div');
        statusIndicator.className = `ai-card-status ${card.aiStatus || 'pending'}`;
        cardEl.appendChild(statusIndicator);

        if (bindCardEvents) {
            bindCardEvents(cardEl, card);
        }

        container.appendChild(cardEl);
        
        if (!card.manuallyResized) {
            autoResizeCard(card, cardEl, { connections, renderConnection });
        } else if (renderConnection) {
            setTimeout(() => {
                const relatedConns = connections.filter(c => c.from === card.id || c.to === card.id);
                relatedConns.forEach(conn => renderConnection(conn));
            }, 100);
        }

        if (updateNavigator) {
            updateNavigator();
        }
        
        return cardEl;
    },
    
    editor: null,
    
    executor: null,
    
    validator: (card) => {
        return { valid: true };
    }
};

export default aiResultCardConfig;
