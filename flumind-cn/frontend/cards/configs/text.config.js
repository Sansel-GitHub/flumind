/**
 * @module text.config.js
 * @description 文字卡片配置
 *   1. 定义文字卡片的元数据、默认属性、渲染器、校验器
 *   2. 渲染器负责创建/克隆 DOM、设置属性、渲染标题和内容
 *   3. 标题渲染使用统一辅助函数 renderCardTitle，确保占位符行为一致
 *   4. 内容渲染使用统一辅助函数 renderCardContent
 * @入口 textCardConfig.renderer
 * @核心能力 提供文字卡片的完整渲染配置
 *
 * renderer 依赖（通过 options 传入）：
 * - container: DOM 容器
 * - cardTemplate: 模板元素（可选，用于克隆模板）
 * - bindCardEvents: 绑定卡片事件的函数
 * - updateNavigator: 更新导航器的函数
 * - connections: 连接线数据
 * - renderConnection: 渲染连接线的函数
 */

import { CardType } from '../../constants/card-types.js';
import { renderContentWithLinks, autoResizeCard, renderCardTitle, renderCardContent, setCardBaseAttributes } from '../utils/index.js';

export const textCardConfig = {
    type: CardType.TEXT,
    
    metadata: {
        displayName: '文字卡片',
        icon: '📝',
        cssClass: 'card-text',
        description: '基础文字卡片，支持标题和内容',
        titlePlaceholder: '双击/回车编辑',
        display: {
            showTitle: true,
            showContent: true,
            showImage: false,
            titleRequired: true,
            contentRequired: false
        },
        editor: {
            title: { show: true, required: false, placeholder: '输入标题' },
            content: { show: true, required: false, placeholder: '输入内容，支持 Markdown' },
            image: { show: false },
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
            cardEl.className = 'card card-text';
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
        
        cardEl.dataset.type = CardType.TEXT;
        setCardBaseAttributes(cardEl, card, textCardConfig.defaultProps);
        
        const hasContent = !!(card.content && card.content.trim() !== '');
        cardEl.setAttribute('data-has-content', hasContent ? 'true' : 'false');

        if (card.emoji) {
            const badge = document.createElement('div');
            badge.className = 'card-emoji-badge';
            badge.textContent = card.emoji;
            cardEl.appendChild(badge);
        }

        const titleEl = cardEl.querySelector('.card-title');
        const contentEl = cardEl.querySelector('.card-content');

        renderCardTitle(titleEl, card.title, textCardConfig.metadata.titlePlaceholder);
        renderCardContent(contentEl, card.content, { renderContentWithLinks });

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
        
        if (!hasTitle && !hasContent) {
            return { valid: false, error: '标题或内容至少需要填写一项' };
        }
        
        return { valid: true };
    }
};

export default textCardConfig;
