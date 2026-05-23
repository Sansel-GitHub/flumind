/**
 * 模块名称：ImageUploader
 */

import { ServiceLocator } from '../core/service-locator.js';

class ImageUploader {
    constructor(board, { apiManager, supabaseManager } = {}) {
        this.board = board;
        this._apiManager = apiManager;
        this._supabaseManager = supabaseManager;
    }

    get apiManager() {
        if (this._apiManager) return this._apiManager;
        return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
    }

    get supabaseManager() {
        if (this._supabaseManager) return this._supabaseManager;
        return ServiceLocator.has('supabase') ? ServiceLocator.get('supabase') : null;
    }

    async uploadImageToStorageInBackground(file, card) {
        const { uploadingCount, cards, cardsLayer, saveToStorage, showToast } = this.board;
        
        this.board.uploadingCount++;
        console.log('[Upload] 上传任务开始，当前上传中任务数:', this.board.uploadingCount);

        try {
            console.log('[Background Upload] 开始后台上传');

            const publicUrl = await this.uploadImageToStorage(file);

            if (!publicUrl) {
                throw new Error('上传失败');
            }

            console.log('[Background Upload] 上传成功，准备替换 URL');

            const targetCard = cards.find(c => c.id === card.id);
            if (!targetCard) {
                console.error('[Background Upload] 找不到卡片:', card.id);
                return;
            }

            targetCard.image = publicUrl;
            console.log('[Background Upload] ✓ 主数组已更新:', {
                cardId: card.id,
                oldUrl: card.image?.substring(0, 30) + '...',
                newUrl: publicUrl.substring(0, 30) + '...'
            });

            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (!cardEl) {
                console.error('[Background Upload] 找不到卡片DOM元素:', card.id);
                return;
            }

            const imgElement = cardEl.querySelector('.card-image');
            if (imgElement) {
                imgElement.src = publicUrl;
            }

            cardEl.classList.remove('uploading');
            console.log('[Background Upload] ✓ URL 已替换，样式已移除');

            saveToStorage.call(this.board);

            if (this.supabaseManager) {
                this.supabaseManager.triggerAutoSave();
            }

            showToast.call(this.board, '✅ 图片上传成功！');

        } catch (error) {
            console.error('[Background Upload] 上传失败:', error);

            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (cardEl) {
                cardEl.classList.remove('uploading');
                cardEl.classList.add('upload-error');
            }

            showToast.call(this.board, '❌ 图片上传失败: ' + error.message);
        } finally {
            this.board.uploadingCount--;
            console.log('[Upload] 上传任务结束，当前上传中任务数:', this.board.uploadingCount);
        }
    }

    async compressImage(file, quality = 0.8, maxWidth = 1920) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = (e) => {
                const img = new Image();

                img.onload = () => {
                    let width = img.width;
                    let height = img.height;

                    if (width > maxWidth) {
                        height = (height * maxWidth) / width;
                        width = maxWidth;
                    }

                    console.log('[Image Compression] 原始尺寸:', {
                        width: img.width,
                        height: img.height,
                        size: file.size,
                        type: file.type
                    });

                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;

                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);

                    canvas.toBlob((blob) => {
                        if (!blob) {
                            reject(new Error('图片压缩失败'));
                            return;
                        }

                        console.log('[Image Compression] 压缩完成:', {
                            newWidth: width,
                            newHeight: height,
                            originalSize: file.size,
                            compressedSize: blob.size,
                            compressionRatio: ((file.size - blob.size) / file.size * 100).toFixed(2) + '%',
                            format: 'image/webp'
                        });

                        const compressedFile = new File([blob], file.name.replace(/\.[^.]+$/, '.webp'), {
                            type: 'image/webp',
                            lastModified: Date.now()
                        });

                        resolve(compressedFile);
                    }, 'image/webp', quality);
                };

                img.onerror = () => {
                    reject(new Error('图片加载失败'));
                };

                img.src = e.target.result;
            };

            reader.onerror = () => {
                reject(new Error('文件读取失败'));
            };

            reader.readAsDataURL(file);
        });
    }

    async uploadImageToStorage(file) {
        const { showToast } = this.board;

        console.log('[Storage] 调试信息:', {
            hasApiManager: !!this.apiManager,
            hasCurrentUser: !!(this.apiManager?.currentUser)
        });

        if (!this.apiManager || !this.apiManager.currentUser) {
            console.error('[Storage] 用户未登录');
            showToast.call(this.board, '⚠️ 请先登录后再上传图片');
            return null;
        }

        try {
            showToast.call(this.board, '📦 正在压缩图片...');
            const compressedFile = await this.compressImage(file, 0.8, 1920);

            console.log('[Storage] 开始上传压缩后的图片:', {
                originalSize: file.size,
                compressedSize: compressedFile.size,
                compressionRatio: ((file.size - compressedFile.size) / file.size * 100).toFixed(2) + '%',
                fileType: compressedFile.type
            });

            const publicUrl = await this.apiManager.uploadImage(compressedFile);

            console.log('[Storage] 上传成功，公共 URL:', publicUrl);

            return publicUrl;

        } catch (error) {
            console.error('[Storage] 上传失败:', error);
            showToast.call(this.board, '❌ 图片上传失败: ' + error.message);
            throw error;
        }
    }
}

export { ImageUploader };
