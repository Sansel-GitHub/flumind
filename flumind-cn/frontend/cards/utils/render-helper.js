/**
 * @module render-helper.js
 * @description 卡片渲染统一辅助函数
 *   1. 提供统一的标题渲染逻辑（含占位符管理）
 *   2. 提供统一的内容区域渲染逻辑
 *   3. 提供卡片基础属性设置（位置、尺寸、颜色等）
 *   4. 所有卡片类型的 renderer 和编辑同步都应通过本模块完成
 * @入口 renderCardTitle
 * @核心能力 消除 6 种卡片类型之间的渲染逻辑重复，确保行为一致
 */

const TITLE_EXCLUDE_VALUES = ['📷'];

export function renderCardTitle(titleEl, title, placeholder = '双击/回车编辑') {
    if (!titleEl) return;

    const titleText = (title || '').trim();
    const hasTitle = titleText !== '' && !TITLE_EXCLUDE_VALUES.includes(titleText);

    if (hasTitle) {
        titleEl.textContent = titleText;
        titleEl.removeAttribute('data-empty');
        titleEl.style.display = 'block';
    } else {
        titleEl.textContent = '';
        titleEl.setAttribute('data-empty', 'true');
        titleEl.setAttribute('data-placeholder', placeholder);
        titleEl.style.display = 'block';
    }
}

export function renderCardContent(contentEl, content, options = {}) {
    if (!contentEl) return;

    const { renderContentWithLinks = null } = options;
    const hasContent = !!(content && content.trim() !== '');

    if (hasContent) {
        if (renderContentWithLinks) {
            contentEl.innerHTML = renderContentWithLinks(content);
        } else {
            contentEl.textContent = content;
        }
        contentEl.style.display = 'block';
    } else {
        contentEl.innerHTML = '';
        contentEl.style.display = 'none';
    }

    return hasContent;
}

export function setCardBaseAttributes(cardEl, card, defaults = {}) {
    if (!cardEl) return;

    const color = card.color || defaults.color || 'default';
    const size = card.size || defaults.size || 'medium';

    cardEl.dataset.id = card.id;
    cardEl.style.left = `${card.x || 0}px`;
    cardEl.style.top = `${card.y || 0}px`;

    if (card.width) cardEl.style.width = `${card.width}px`;
    if (card.height && card.height !== 'auto') {
        cardEl.style.height = `${card.height}px`;
    } else {
        cardEl.style.height = 'auto';
    }

    cardEl.setAttribute('data-color', color);
    cardEl.setAttribute('data-size', size);
    if (card.status) cardEl.setAttribute('data-status', card.status);
    if (card.highlight) cardEl.classList.add('highlight');
}
