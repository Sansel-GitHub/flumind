/**
 * 模块名称：Image Card Config
 * 职责：图片卡片配置
 */

import { CardType } from '../../constants/card-types.js';
import { autoResizeCard } from '../utils/index.js';

export const imageCardConfig = {
    type: CardType.IMAGE,
    
    metadata: {
        displayName: '图片卡片',
        icon: '📷',
        cssClass: 'card-image',
        description: '纯图片卡片',
        display: {
            showTitle: false,
            showContent: false,
            showImage: true,
            imageRequired: true
        },
        editor: {
            title: { show: false },
            content: { show: false },
            image: { show: true, required: true },
            color: { show: false },
            size: { show: false }
        },
        runnable: false
    },
    
    defaultProps: {
        showTitle: false,
        showContent: false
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
            cardEl.className = 'card card-image';
            cardEl.innerHTML = `
                <div class="card-header" style="display: none;">
                    <div class="card-title"></div>
                </div>
                <div class="card-content" style="display: none;"></div>
                <div class="card-image-container">
                    <img class="card-image" />
                </div>
            `;
        }
        
        cardEl.dataset.id = card.id;
        cardEl.dataset.type = CardType.IMAGE;
        cardEl.setAttribute('data-pure-image', 'true');
        cardEl.setAttribute('data-has-image', 'true');
        cardEl.setAttribute('data-has-content', 'false');
        
        cardEl.style.left = `${card.x || 0}px`;
        cardEl.style.top = `${card.y || 0}px`;
        
        // 设置默认尺寸，确保卡片一开始就有尺寸，不会导致连接渲染超时
        const defaultWidth = 250;
        const defaultHeight = 180;
        
        if (!card.width) {
            card.width = defaultWidth;
        }
        if (!card.height || card.height === 'auto') {
            card.height = defaultHeight;
        }
        
        cardEl.style.width = `${card.width}px`;
        cardEl.style.height = `${card.height}px`;
        
        const color = card.color || 'default';
        cardEl.setAttribute('data-color', color);
        
        if (card.status) cardEl.setAttribute('data-status', card.status);
        
        const imageContainer = cardEl.querySelector('.card-image-container');
        const imageEl = cardEl.querySelector('.card-image');
        
        imageEl.src = card.image || '';
        imageEl.alt = card.title || '';
        imageContainer.style.display = 'block';
        imageContainer.style.height = '100%';
        imageContainer.style.borderTop = 'none';
        imageContainer.style.borderRadius = 'var(--radius-lg)';
        
        const headerEl = cardEl.querySelector('.card-header');
        if (headerEl) headerEl.style.display = 'none';
        
        imageEl.onload = () => {
            const naturalWidth = imageEl.naturalWidth;
            const naturalHeight = imageEl.naturalHeight;
            
            if (naturalWidth > 0 && naturalHeight > 0 && !card.imageAspectRatio) {
                card.imageAspectRatio = naturalWidth / naturalHeight;
                
                if (!card.manuallyResized && card.height === 'auto') {
                    const currentWidth = card.width || 200;
                    const newHeight = Math.round(currentWidth / card.imageAspectRatio);
                    card.height = newHeight;
                    cardEl.style.height = `${newHeight}px`;
                }
            }
            
            if (renderConnection) {
                const relatedConns = connections.filter(c => c.from === card.id || c.to === card.id);
                relatedConns.forEach(conn => renderConnection(conn));
            }
        };

        imageEl.onerror = () => {
            console.warn('[ImageCard] 图片加载失败:', card.image);
            // 图片加载失败时，确保卡片有合理尺寸
            if (!card.width) {
                card.width = 250;
                cardEl.style.width = '250px';
            }
            if (!card.height || card.height === 'auto') {
                card.height = 180;
                cardEl.style.height = '180px';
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

        if (bindCardEvents) {
            bindCardEvents(cardEl, card);
        }

        container.appendChild(cardEl);
        
        if (!card.manuallyResized) {
            autoResizeCard(card, cardEl, { connections, renderConnection });
        }

        if (updateNavigator) {
            updateNavigator();
        }
        
        return cardEl;
    },
    
    editor: null,
    
    executor: null,
    
    validator: (card) => {
        if (!card.image) {
            return { valid: false, error: '图片卡片需要图片 URL' };
        }
        return { valid: true };
    }
};

export default imageCardConfig;
