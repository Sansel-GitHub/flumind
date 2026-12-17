// Web client only. The standalone Mac build does not create network shares.
export class ShareManager {
    constructor(http, {onShowToast, onLoadSharedBoard} = {}) {
        this.http = http;
        this.onShowToast = onShowToast;
        this.onLoadSharedBoard = onLoadSharedBoard;
        this.isShareMode = false;
    }

    checkShareToken() {
        const {search, pathname} = window.location;
        return new URLSearchParams(search).get('token') ||
            pathname.match(/^\/share\/([a-z0-9_-]+)\/?$/i)?.[1] || null;
    }

    _buildShareUrl(token) {
        return window.location.origin + '?token=' + encodeURIComponent(token);
    }

    async createShareLink(id) {
        try {
            const result = await this.http.post('/share/' + encodeURIComponent(id), {});
            const token = result.data?.token;
            if (!result.success || !token) throw new Error('无法生成分享链接');
            return { success: true, token, url: this._buildShareUrl(token) };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    async revokeShareLink(id) {
        try {
            return !!(await this.http.delete('/share/' + encodeURIComponent(id))).success;
        } catch {
            return false;
        }
    }

    async getShareInfo(id) {
        try {
            const result = await this.http.get('/share/' + encodeURIComponent(id) + '/info');
            return result.success ? result.data : null;
        } catch {
            return null;
        }
    }

    async loadSharedBoard(token) {
        try {
            const result = await this.http.get('/share/' + encodeURIComponent(token));
            const board = result.data?.board ?? result.data;
            if (!result.success || !board?.data) throw new Error('无法读取分享白板');
            const data = board.data;
            await this.onLoadSharedBoard?.({
                ...data,
                cardGroups: data.groups ?? data.cardGroups ?? [],
                canvas: data.viewport ?? data.canvas
            }, board);
            this.isShareMode = true;
            return {success: true, board};
        } catch (error) {
            return {success: false, error: error.message};
        }
    }

    async copyToClipboard(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            const input = document.createElement('textarea');
            input.value = text;
            document.body.appendChild(input);
            try {
                input.select();
                return document.execCommand('copy');
            } finally {
                document.body.removeChild(input);
            }
        }
    }
}
