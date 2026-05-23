/**
 * @module result-renderer.js
 * @description 
 *   1. 解析 AI 输出并渲染到画板
 *   2. 支持文本、图片、多卡片等结果类型
 *   3. 通过事件触发卡片创建，不直接操作状态
 * @入口 ResultRenderer 类
 * @核心能力 将 AI 执行结果转换为可视化卡片
 */

const CARD_GAP = 20;
const DEFAULT_CARD_WIDTH = 280;
const DEFAULT_CARD_HEIGHT = 160;

class ResultRenderer {
    constructor({ eventBus }) {
        this.eventBus = eventBus;
    }

    render(sourceCardId, result) {
        const resultType = result.data?.resultType || 'text';
        const resultData = result.data?.result;

        switch (resultType) {
            case 'image':
                return this.renderImage(sourceCardId, Array.isArray(resultData) ? resultData[0] : resultData);
            case 'images':
                return this.renderImages(sourceCardId, Array.isArray(resultData) ? resultData : [resultData]);
            case 'multi-cards':
                return this.renderMultiCards(sourceCardId, result);
            default:
                return this.renderText(sourceCardId, resultData);
        }
    }

    renderText(sourceCardId, text) {
        if (!text) return null;

        this.eventBus.emit('CARD_CREATE_REQUEST', {
            sourceCardId,
            cardData: {
                title: '📝 AI 结果',
                content: typeof text === 'string' ? text : JSON.stringify(text, null, 2),
                color: 'blue',
                width: DEFAULT_CARD_WIDTH,
                gap: CARD_GAP
            }
        });

        return { type: 'text', sourceCardId };
    }

    renderImage(sourceCardId, imageUrl) {
        this.eventBus.emit('CARD_CREATE_REQUEST', {
            sourceCardId,
            cardData: {
                title: '',
                content: '',
                image: imageUrl,
                color: 'default',
                width: 200,
                height: 200,
                gap: CARD_GAP
            }
        });

        return { type: 'image', sourceCardId, imageUrl };
    }

    renderImages(sourceCardId, imageUrls) {
        if (!imageUrls || imageUrls.length === 0) return null;

        if (imageUrls.length === 1) {
            return this.renderImage(sourceCardId, imageUrls[0]);
        }

        this._showImagePicker(sourceCardId, imageUrls);
        return { type: 'picker', urls: imageUrls };
    }

    renderMultiCards(sourceCardId, result) {
        const pendingCards = result.data?.pendingCards || [];
        const pendingConnections = result.data?.pendingConnections || [];

        if (pendingCards.length === 0) return [];

        this.eventBus.emit('MULTI_CARDS_CREATE_REQUEST', {
            sourceCardId,
            cards: pendingCards,
            connections: pendingConnections,
            gap: CARD_GAP
        });

        return { type: 'multi-cards', sourceCardId, count: pendingCards.length };
    }

    _createConnection(fromId, toId, options = {}) {
        this.eventBus.emit('CONNECTION_CREATE_REQUEST', {
            fromId,
            toId,
            options
        });

        return { id: options.id || `conn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, from: fromId, to: toId };
    }

    _showImagePicker(cardId, imageUrls) {
        let panel = document.getElementById('image-picker-panel');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'image-picker-panel';
            panel.className = 'image-picker-panel';
            document.body.appendChild(panel);
        }

        panel.innerHTML = `
            <div class="image-picker-header">
                <span>选择要添加的图片</span>
                <button class="image-picker-close" onclick="this.parentElement.parentElement.remove()">×</button>
            </div>
            <div class="image-picker-content">
                ${imageUrls.map((url, i) => `
                    <div class="image-picker-item" data-url="${url}" data-index="${i}">
                        <img src="${url}" alt="AI 生成图片 ${i + 1}" />
                        <div class="image-picker-overlay">点击选择</div>
                    </div>
                `).join('')}
            </div>
        `;

        panel.querySelectorAll('.image-picker-item').forEach(item => {
            item.addEventListener('click', () => {
                const url = item.dataset.url;
                this.renderImage(cardId, url);
                this.eventBus.emit('TOAST_SHOW', { message: '✅ 已添加图片卡片' });
                this.eventBus.emit('STORAGE_SAVE_REQUEST');
                panel.remove();
            });
        });

        panel.style.display = 'block';
    }
}

export { ResultRenderer };
