/**
 * 卡片类型配置
 * 
 * 使用方式：
 * import { CardType, getCardType, CARD_TYPE_CONFIG } from './constants/card-types.js';
 * const type = getCardType(cardData);
 * 
 * ⚠️ CARD_TYPE_CONFIG 已废弃 - 请使用 cards/configs/*.config.js
 * 
 * 新的使用方式：
 * import { CardRegistry } from '../core/card-registry.js';
 * import { registerAllCards, cardConfigs } from './cards/configs/index.js';
 * 
 * const registry = new CardRegistry();
 * registerAllCards(registry);
 * const config = registry.get(cardType);
 * 
 * @deprecated CARD_TYPE_CONFIG 已迁移到 cards/configs/*.config.js
 */

const CardType = {
    TEXT: 'text',
    IMAGE: 'image',
    TEXT_IMAGE: 'text-image',
    AI_PROMPT: 'ai-prompt',
    AI_RESULT: 'ai-result'
};

function getCardType(card) {
    if (!card) return CardType.TEXT;
    
    if (card.type) {
        return card.type;
    }
    
    if (card.aiType) {
        return card.aiType;
    }
    
    const hasImage = !!card.image;
    const titleText = (card.title || '').trim();
    const hasTitle = titleText !== '' && titleText !== '📷';
    const hasContent = !!(card.content && card.content.trim() !== '');
    
    if (hasImage && !hasTitle && !hasContent) {
        return CardType.IMAGE;
    }
    
    if (hasImage && hasTitle) {
        return CardType.TEXT_IMAGE;
    }
    
    return CardType.TEXT;
}

const CARD_TYPE_CONFIG = {
    [CardType.TEXT]: {
        displayName: '文字卡片',
        icon: '📝',
        cssClass: 'card-text',
        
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
    
    [CardType.IMAGE]: {
        displayName: '图片卡片',
        icon: '📷',
        cssClass: 'card-image',
        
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
    
    [CardType.TEXT_IMAGE]: {
        displayName: '图文卡片',
        icon: '🖼️',
        cssClass: 'card-text-image',
        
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
    
    [CardType.AI_PROMPT]: {
        displayName: 'AI 提示词',
        icon: '🤖',
        cssClass: 'card-ai card-ai-prompt',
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
    
    [CardType.AI_RESULT]: {
        displayName: 'AI 结果',
        icon: '📊',
        cssClass: 'card-ai card-ai-result',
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
    }
};

function getCardConfig(card) {
    const type = getCardType(card);
    return CARD_TYPE_CONFIG[type] || CARD_TYPE_CONFIG[CardType.TEXT];
}

function isRunnableCard(card) {
    const config = getCardConfig(card);
    return config.runnable === true;
}

function isAICard(card) {
    const type = getCardType(card);
    return type === CardType.AI_PROMPT || 
           type === CardType.AI_RESULT;
}

export { 
    CardType, 
    getCardType, 
    CARD_TYPE_CONFIG, 
    getCardConfig, 
    isRunnableCard,
    isAICard 
};
