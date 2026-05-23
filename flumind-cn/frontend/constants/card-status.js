/**
 * 卡片状态枚举
 * 
 * 使用方式：
 * import { CardStatus } from './constants/card-status.js';
 * const status = CardStatus.DRAFT;
 */
const CardStatus = {
    DRAFT: 'draft',
    CONFIRMED: 'confirmed',
    LOCKED: 'locked',
    OUTDATED: 'outdated'
};

export { CardStatus };
