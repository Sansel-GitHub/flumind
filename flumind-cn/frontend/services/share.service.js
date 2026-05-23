/**
 * 模块名称：ShareService
 * 职责：分享功能服务层 - 封装分享链接创建、加载、撤销
 * 依赖：HttpClient, EventBus
 */

import { Events } from '../core/event-bus.js';

export class ShareService {
    constructor(config = {}) {
        this.http = config.http;
        this.eventBus = config.eventBus;
        this.isShareMode = false;
        
        this.onShowToast = config.onShowToast || null;
        this.onLoadSharedBoard = config.onLoadSharedBoard || null;
        this.getCurrentBoardId = config.getCurrentBoardId || null;
    }

    async createShareLink(boardId) {
        try {
            const result = await this.http.post(`/share/${boardId}`, { expiresInDays: 30 });
            
            if (result.success && result.data) {
                const shareUrl = this._buildShareUrl(result.data.token);
                
                if (this.eventBus) {
                    this.eventBus.emit(Events.SHARE_CREATED, { boardId, token: result.data.token });
                }
                
                return { success: true, url: shareUrl, token: result.data.token };
            }
        } catch (error) {
            console.error('[ShareService] 创建分享链接失败:', error);
            return { success: false, error: error.message };
        }
    }

    async revokeShareLink(boardId) {
        try {
            const result = await this.http.delete(`/share/${boardId}`);
            
            if (this.eventBus) {
                this.eventBus.emit(Events.SHARE_REVOKED, { boardId });
            }
            
            return result.success;
        } catch (error) {
            console.error('[ShareService] 取消分享失败:', error);
            return false;
        }
    }

    async getShareInfo(boardId) {
        try {
            const result = await this.http.get(`/share/${boardId}/info`);
            
            if (result.success && result.data) {
                return result.data;
            }
        } catch (error) {
            console.error('[ShareService] 获取分享信息失败:', error);
        }
        return null;
    }

    async loadSharedBoard(token) {
        try {
            console.log('[ShareService] 正在加载分享白板...');
            
            const result = await this.http.get(`/share/${token}`);
            
            if (result.success && result.data) {
                const board = result.data.board || result.data;
                this.isShareMode = true;
                
                if (this.eventBus) {
                    this.eventBus.emit(Events.SHARE_LOADED, { token, board });
                }
                
                if (this.onLoadSharedBoard) {
                    const importData = {
                        ...board.data,
                        cardGroups: board.data.groups || board.data.cardGroups || [],
                        canvas: board.data.viewport || board.data.canvas || { scale: 1, offsetX: 0, offsetY: 0 }
                    };
                    this.onLoadSharedBoard(importData, board);
                }
                
                console.log('[ShareService] 分享白板加载成功:', board.title);
                return { success: true, board };
            }
        } catch (error) {
            console.error('[ShareService] 加载分享白板失败:', error);
            return { success: false, error: error.message };
        }
    }

    async generateAndCopyShare(boardId) {
        const result = await this.createShareLink(boardId);
        
        if (result.success && result.url) {
            await this._copyToClipboard(result.url);
            
            if (this.onShowToast) {
                this.onShowToast('🔗 分享链接已复制到剪贴板');
            }
            
            return result;
        }
        
        if (this.onShowToast) {
            this.onShowToast('❌ 创建分享链接失败');
        }
        
        return result;
    }

    _buildShareUrl(token) {
        const baseUrl = window.location.origin;
        return `${baseUrl}/share/${token}`;
    }

    async _copyToClipboard(text) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
            } else {
                const textarea = document.createElement('textarea');
                textarea.value = text;
                textarea.style.position = 'fixed';
                textarea.style.left = '-9999px';
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
            }
            return true;
        } catch (error) {
            console.error('[ShareService] 复制失败:', error);
            return false;
        }
    }

    isInShareMode() {
        return this.isShareMode;
    }

    exitShareMode() {
        this.isShareMode = false;
    }
}

export default ShareService;
