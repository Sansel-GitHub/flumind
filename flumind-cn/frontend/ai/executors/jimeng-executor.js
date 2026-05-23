/**
 * @module jimeng-executor.js
 * @description 即梦 AI 执行器（文生图 / 图生图）
 *   1. 文生图：纯文字提示词 → 即梦 t2i 生成图片
 *   2. 图生图：上游图片 + 文字提示词 → 即梦生成图片
 *   3. 上下文由 BaseExecutor.prepareContext() 统一收集
 * @入口 execute(card, context)
 * @核心能力 图片生成执行
 */

import { BaseExecutor } from './base-executor.js';

const AI_TIMEOUT_MS = 5 * 60 * 1000;

export class JimengExecutor extends BaseExecutor {
    constructor(deps = {}) {
        super(deps);
    }

    async execute(card, context = {}) {
        const validation = await this.validate(card);
        if (!validation.valid) {
            this.showToast(`❌ ${validation.error}`);
            return { success: false, error: validation.error };
        }

        const boardId = this.apiManager?.currentBoardId;
        if (!boardId) {
            this.showToast('❌ 请先创建或加载一个白板');
            return { success: false, error: '缺少 boardId' };
        }

        console.log('[JimengExecutor] 执行生图卡片:', card.id);
        
        this.updateCardStatus(card.id, 'executing');
        this.startAnimation(card.id);

        try {
            await this.saveBoard();

            const ctx = this.prepareContext(card.id);

            const abortController = this.createAbortController(card.id);

            const timeoutId = setTimeout(() => {
                abortController.abort();
                this.showToast('⏱️ 生图超时（超过 5 分钟），请重试');
            }, AI_TIMEOUT_MS);

            const response = await fetch(`${this.apiBase}/ai/cards/execute`, {
                method: 'POST',
                signal: abortController.signal,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
                },
                body: JSON.stringify({
                    boardId,
                    cardId: card.id,
                    prompt: card.content || card.title,
                    context: ctx.boardContext,
                    inlineImages: ctx.hasUpstreamImages ? ctx.upstreamImages : undefined,
                    upstreamTextContents: ctx.hasUpstreamText ? ctx.upstreamTexts : undefined,
                    cardSnapshot: {
                        id: card.id,
                        aiType: card.aiType,
                        aiStatus: card.aiStatus,
                        aiConfig: card.aiConfig,
                        content: card.content,
                        title: card.title
                    },
                    boardSnapshot: {
                        cards: this.board.cards,
                        connections: this.board.connections
                    }
                })
            });

            clearTimeout(timeoutId);
            const result = await response.json();

            console.log('[JimengExecutor] 执行结果:', {
                success: result.success,
                resultType: result.data?.resultType,
                hasResult: !!result.data?.result
            });

            if (!result.success) {
                throw new Error(result.error?.message || '生图失败');
            }

            return await this.handleResult(card, result);

        } catch (error) {
            if (error.name === 'AbortError') {
                console.log('[JimengExecutor] 用户终止执行:', card.id);
                this.updateCardStatus(card.id, 'draft');
                this.showToast('⏹ 已终止执行');
                return { success: false, aborted: true };
            } else {
                this.handleError(card.id, error, '生图失败');
                return { success: false, error: error.message };
            }
        } finally {
            this.removeAbortController(card.id);
        }
    }

    async handleResult(card, result) {
        const resultType = result.data.resultType || 'text';
        const resultData = result.data.result;

        card.aiStatus = 'completed';
        card.aiMetadata = this.buildMetadata(result);
        this.stopAnimation(card.id);
        this.board.rerenderCard?.(card.id);

        if (resultType === 'image') {
            const singleUrl = Array.isArray(resultData) ? resultData[0] : resultData;
            console.log('[JimengExecutor] 创建图片卡片，URL:', singleUrl);
            this.showToast('🖼️ AI 图片生成成功');
            this.createImageResultCard(card.id, singleUrl);
        } else if (resultType === 'images') {
            const urls = Array.isArray(resultData) ? resultData : [resultData];
            this.showToast(`🖼️ AI 生成了 ${urls.length} 张图片，请选择`);
            this.showImagePickerPanel(card.id, urls);
        } else {
            this.showToast('✅ 执行完成');
            if (resultData) {
                this.createResultCard(card.id, resultData);
            }
        }

        this.board.saveToStorage?.();
        await this.saveBoard();

        return { success: true, data: result.data };
    }

    showImagePickerPanel(cardId, imageUrls) {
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
                this.addImageToCard(cardId, url);
                panel.remove();
            });
        });

        panel.style.display = 'block';
    }

    addImageToCard(cardId, imageUrl) {
        this.createImageResultCard(cardId, imageUrl);
        this.showToast('✅ 已添加图片卡片');
        this.board.dataManager.saveToStorage();
    }

    async validate(card) {
        const baseValidation = await super.validate(card);
        if (!baseValidation.valid) return baseValidation;

        if (!card.aiType) {
            return { valid: false, error: '缺少 AI 类型' };
        }

        return { valid: true };
    }
}
