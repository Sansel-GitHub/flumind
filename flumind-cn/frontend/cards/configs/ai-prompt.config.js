/**
 * 模块名称：AI Prompt Card Config
 * 职责：AI 提示词卡片配置
 */

import { CardType } from '../../constants/card-types.js';
import { renderContentWithLinks, autoResizeCard } from '../utils/index.js';
import { AI_CARD_DEFAULTS } from '../../config/ai.config.js';

export const aiPromptCardConfig = {
    type: CardType.AI_PROMPT,
    
    metadata: {
        displayName: 'AI 提示词',
        icon: '🤖',
        cssClass: 'card-ai card-ai-prompt',
        description: 'AI 提示词卡片，可执行生成结果',
        defaultColor: 'mint',
        display: {
            showTitle: true,
            showContent: true,
            showImage: false,
            showExecuteButton: true,
            showStatusIndicator: true
        },
        editor: {
            title: { show: true, required: false, placeholder: '提示词标题' },
            content: { show: true, required: false, placeholder: '输入你的提示词...', rows: 5 },
            image: { show: false },
            color: { show: true },
            config: { show: true, fields: ['model', 'temperature', 'maxTokens'] }
        },
        runnable: true,
        executor: 'ai-prompt'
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
            renderConnection,
            executeCard,
            cancelAICardExecution
        } = options;
        
        let cardEl;
        
        if (cardTemplate && cardTemplate.content) {
            const template = cardTemplate.content.cloneNode(true);
            cardEl = template.querySelector('.card');
        }
        
        if (!cardEl) {
            cardEl = document.createElement('div');
            cardEl.className = 'card card-ai card-ai-prompt';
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
        cardEl.dataset.type = CardType.AI_PROMPT;
        cardEl.setAttribute('data-ai-type', card.aiType || CardType.AI_PROMPT);
        cardEl.setAttribute('data-ai-status', card.aiStatus || 'draft');
        cardEl.classList.add('ai-card');
        cardEl.classList.add(`ai-card-${card.aiType || CardType.AI_PROMPT}`);
        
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
            titleEl.textContent = 'AI 提示词';
            titleEl.style.display = 'block';
        }

        if (hasContent) {
            contentEl.innerHTML = renderContentWithLinks(card.content);
            contentEl.style.display = 'block';
        } else {
            contentEl.style.display = 'none';
        }

        const statusIndicator = document.createElement('div');
        statusIndicator.className = `ai-card-status ${card.aiStatus || 'draft'}`;
        cardEl.appendChild(statusIndicator);
        
        const executeBtn = document.createElement('button');
        executeBtn.className = 'ai-execute-btn';
        
        if (card.aiStatus === 'executing') {
            executeBtn.innerHTML = '<i class="ri-stop-fill"></i>';
            executeBtn.title = '终止执行';
            executeBtn.dataset.mode = 'stop';
        } else {
            executeBtn.innerHTML = '<i class="ri-play-fill"></i>';
            executeBtn.title = '执行 AI';
            executeBtn.dataset.mode = 'play';
        }
        executeBtn.disabled = false;
        
        executeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (executeBtn.dataset.mode === 'stop') {
                if (cancelAICardExecution) {
                    cancelAICardExecution(card.id);
                }
            } else {
                if (executeCard) {
                    executeCard(card.id);
                }
            }
        });
        
        cardEl.appendChild(executeBtn);
        
        if (card.aiStatus === 'executing') {
            const progressBar = document.createElement('div');
            progressBar.className = 'ai-progress-bar';
            
            const progressFill = document.createElement('div');
            progressFill.className = 'ai-progress-fill';
            progressFill.style.width = '0%';
            
            progressBar.appendChild(progressFill);
            cardEl.appendChild(progressBar);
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
    
    executor: async (card, deps, options) => {
        const { aiService } = deps;
        
        if (!aiService) {
            return { success: false, error: 'AI 服务不可用' };
        }
        
        try {
            const result = await aiService.executePrompt(card.id, {
                prompt: card.content
            });
            
            return { success: true, data: result };
        } catch (error) {
            return { success: false, error: error.message };
        }
    },
    
    validator: (card) => {
        if (!card.content || card.content.trim() === '') {
            return { valid: false, error: '提示词内容不能为空' };
        }
        return { valid: true };
    }
};

export default aiPromptCardConfig;
