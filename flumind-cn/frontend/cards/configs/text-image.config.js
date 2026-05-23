/**
 * 模块名称：Text-Image Card Config
 * 职责：图文卡片配置
 */

import { CardType } from '../../constants/card-types.js';
import { renderContentWithLinks, autoResizeCard } from '../utils/index.js';

export const textImageCardConfig = {
    type: CardType.TEXT_IMAGE,
    
    metadata: {
        displayName: '图文卡片',
        icon: '🖼️',
        cssClass: 'card-text-image',
        description: '图文卡片，支持标题、内容和图片',
        display: {
            showTitle: true,
            showContent: true,
            showImage: true,
            titleRequired: false
        },
        editor: {
            title: { show: true, required: false, placeholder: '输入标题' },
            content: { show: true, required: false, placeholder: '输入内容' },
            image: { show: true, required: false },
            color: { show: true },
            size: { show: true }
        },
        runnable: false
    },
    
    defaultProps: {
        color: 'default',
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
            cardEl.className = 'card card-text-image';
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
        cardEl.dataset.type = CardType.TEXT_IMAGE;
        cardEl.style.left = `${card.x || 0}px`;
        cardEl.style.top = `${card.y || 0}px`;
        
        // 设置默认尺寸，确保卡片一开始就有尺寸，不会导致连接渲染超时
        const defaultWidth = 250;
        const defaultHeight = 200;
        
        if (!card.width) {
            card.width = defaultWidth;
        }
        if (!card.height || card.height === 'auto') {
            card.height = defaultHeight;
        }
        
        cardEl.style.width = `${card.width}px`;
        cardEl.style.height = `${card.height}px`;
        
        const color = card.color || 'default';
        const size = card.size || 'medium';
        cardEl.setAttribute('data-color', color);
        cardEl.setAttribute('data-size', size);
        
        if (card.status) cardEl.setAttribute('data-status', card.status);
        
        const titleText = (card.title || '').trim();
        const hasTitle = titleText !== '' && titleText !== '📷';
        const hasContent = !!(card.content && card.content.trim() !== '');
        const hasImage = !!card.image;
        
        cardEl.setAttribute('data-pure-image', 'false');
        cardEl.setAttribute('data-has-image', hasImage ? 'true' : 'false');
        cardEl.setAttribute('data-has-content', hasContent ? 'true' : 'false');
        
        if (card.highlight) {
            cardEl.classList.add('highlight');
        }

        if (card.emoji) {
            const badge = document.createElement('div');
            badge.className = 'card-emoji-badge';
            badge.textContent = card.emoji;
            cardEl.appendChild(badge);
        }

        const titleEl = cardEl.querySelector('.card-title');
        const contentEl = cardEl.querySelector('.card-content');

        if (hasTitle) {
            titleEl.textContent = card.title;
            titleEl.style.display = 'block';
        } else {
            titleEl.style.display = 'none';
        }

        if (hasContent) {
            contentEl.innerHTML = renderContentWithLinks(card.content);
            contentEl.style.display = 'block';
        } else {
            contentEl.style.display = 'none';
        }

        if (hasImage) {
            const imageContainer = cardEl.querySelector('.card-image-container');
            const imageEl = cardEl.querySelector('.card-image');
            imageEl.src = card.image;
            imageContainer.style.display = 'block';
            
            imageEl.onload = () => {
                if (renderConnection) {
                    const relatedConns = connections.filter(c => c.from === card.id || c.to === card.id);
                    relatedConns.forEach(conn => renderConnection(conn));
                }
            };

            imageEl.onerror = () => {
                console.warn('[TextImageCard] 图片加载失败:', card.image);
                // 图片加载失败时，确保卡片有合理尺寸
                if (!card.height || card.height === 'auto') {
                    card.height = 200;
                    cardEl.style.height = '200px';
                }
                // 不清空src，让浏览器继续保留图片地址，用户可以看到
                // 只是确保卡片有尺寸，连接可以渲染
                
                if (renderConnection) {
                    setTimeout(() => {
                        const relatedConns = connections.filter(c => c.from === card.id || c.to === card.id);
                        relatedConns.forEach(conn => renderConnection(conn));
                    }, 100);
                }
            };
            
            setTimeout(() => {
                const headerEl = cardEl.querySelector('.card-header');
                const cardHeight = cardEl.offsetHeight || 150;
                const headerHeight = headerEl ? headerEl.offsetHeight : 40;
                const contentHeight = contentEl.style.display !== 'none' ? contentEl.offsetHeight : 0;
                const imageHeight = cardHeight - headerHeight - contentHeight;
                imageContainer.style.height = `${Math.max(0, imageHeight)}px`;
            }, 0);
        }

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
        const hasTitle = card.title && card.title.trim() !== '';
        const hasContent = card.content && card.content.trim() !== '';
        const hasImage = !!card.image;
        
        if (!hasTitle && !hasContent && !hasImage) {
            return { valid: false, error: '标题、内容或图片至少需要一项' };
        }
        
        return { valid: true };
    }
};

export default textImageCardConfig;
