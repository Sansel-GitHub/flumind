/**
 * 模块名称：ShareManager
 * 职责：分享功能管理（创建分享链接、加载分享白板、撤销分享）
 * 依赖：HttpClient
 * 
 * 使用方式：
 * const shareManager = new ShareManager(httpClient, options);
 * await shareManager.createShareLink(boardId);
 */

class ShareManager {
    constructor(httpClient, options = {}) {
        this.http = httpClient;
        this.isShareMode = false;
        
        this.onShowToast = options.onShowToast || null;
        this.onLoadSharedBoard = options.onLoadSharedBoard || null;
        this.getCurrentBoardId = options.getCurrentBoardId || null;
    }

    async createShareLink(boardId) {
        try {
            const result = await this.http.post(`/share/${boardId}`, { expiresInDays: 30 });
            
            if (result.success && result.data) {
                const shareUrl = this._buildShareUrl(result.data.token);
                return { success: true, url: shareUrl, token: result.data.token };
            }
        } catch (error) {
            console.error('[ShareManager] 创建分享链接失败:', error);
            return { success: false, error: error.message };
        }
    }

    async revokeShareLink(boardId) {
        try {
            const result = await this.http.delete(`/share/${boardId}`);
            return result.success;
        } catch (error) {
            console.error('[ShareManager] 取消分享失败:', error);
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
            console.error('[ShareManager] 获取分享信息失败:', error);
        }
        return null;
    }

    async loadSharedBoard(token) {
        try {
            console.log('[ShareManager] 正在加载分享白板...');
            
            const result = await this.http.get(`/share/${token}`);
            
            if (result.success && result.data) {
                const board = result.data.board || result.data;
                this.isShareMode = true;
                
                if (this.onLoadSharedBoard) {
                    const importData = {
                        ...board.data,
                        cardGroups: board.data.groups || board.data.cardGroups || [],
                        canvas: board.data.viewport || board.data.canvas || { scale: 1, offsetX: 0, offsetY: 0 }
                    };
                    this.onLoadSharedBoard(importData, board);
                }
                
                console.log('[ShareManager] 分享白板加载成功:', board.title);
                return { success: true, board };
            }
        } catch (error) {
            console.error('[ShareManager] 加载分享白板失败:', error);
            return { success: false, error: error.message };
        }
    }

    checkShareToken() {
        const urlParams = new URLSearchParams(window.location.search);
        const queryToken = urlParams.get('token');
        if (queryToken) return queryToken;
        
        const pathMatch = window.location.pathname.match(/\/share\/([a-zA-Z0-9_-]+)/);
        if (pathMatch) return pathMatch[1];
        
        return null;
    }

    async copyToClipboard(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (error) {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            return true;
        }
    }

    _buildShareUrl(token) {
        return `${window.location.origin}?token=${token}`;
    }

    _showToast(message) {
        if (this.onShowToast) {
            this.onShowToast(message);
        }
    }
}

export { ShareManager };

console.log('[ShareManager] 模块已加载');
