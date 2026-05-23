/**
 * 模块名称：Card Configs Index
 * 职责：卡片配置统一入口
 * 
 * 使用方式：
 * import { registerAllCards } from './cards/configs/index.js';
 * registerAllCards(cardRegistry);
 */

import { textCardConfig } from './text.config.js';
import { imageCardConfig } from './image.config.js';
import { textImageCardConfig } from './text-image.config.js';
import { aiPromptCardConfig } from './ai-prompt.config.js';
import { aiResultCardConfig } from './ai-result.config.js';

export const cardConfigs = {
    text: textCardConfig,
    image: imageCardConfig,
    'text-image': textImageCardConfig,
    'ai-prompt': aiPromptCardConfig,
    'ai-result': aiResultCardConfig
};

export function registerAllCards(registry) {
    Object.entries(cardConfigs).forEach(([type, config]) => {
        registry.register(type, config);
    });
    
    return registry;
}

export { 
    textCardConfig, 
    imageCardConfig,
    textImageCardConfig,
    aiPromptCardConfig,
    aiResultCardConfig
};
