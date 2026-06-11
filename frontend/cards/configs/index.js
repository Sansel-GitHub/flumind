import { textCardConfig } from './text.config.js';
import { imageCardConfig } from './image.config.js';
import { textImageCardConfig } from './text-image.config.js';

export const cardConfigs = {
    text: textCardConfig,
    image: imageCardConfig,
    'text-image': textImageCardConfig
};

export function registerAllCards(registry) {
    Object.entries(cardConfigs).forEach(([type, config]) => {
        registry.register(type, config);
    });
    return registry;
}

export { textCardConfig, imageCardConfig, textImageCardConfig };
