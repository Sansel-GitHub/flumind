import { BoardSidebar } from '../ui/board-sidebar.js';
import { ServiceLocator } from '../core/service-locator.js';

const emptyBoard = () => ({
    cards: [], connections: [], cardGroups: [],
    canvas: { scale: 1, offsetX: 0, offsetY: 0 }
});

export function readDataURL(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

export class LocalBoards extends BoardSidebar {
    constructor(request) {
        super();
        this.request = request;
        this.localDesktop = true;
        this.currentUser = { id: 'local', role: 'user' };
        this.boardsList = [];
        this.pending = Promise.resolve();
        this.busy = false;
    }

    async start(board) {
        this.board = board;
        document.getElementById('saveCloudBtn').style.display = 'inline-flex';
        const started = await this.transition(async () => {
            await this.loadUserBoards();
            const id = localStorage.getItem('lastOpenedBoardId');
            const target = this.boardsList.find(b => b.id === id) || this.boardsList[0];
            await this.open(target ? await this.request({ op: 'get', id: target.id }) : await this.create());
        });
        board.hideLoadingOverlay();
        if (!started) {
            document.body.inert = true;
            alert('白板读取失败。请退出后重新打开，检查磁盘空间和数据目录权限。');
            return;
        }
        window.addEventListener('blur', () => this.saveOnBlur());
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.saveOnBlur();
        });
        for (const field of [board.editTitleInput, board.editContentInput]) {
            field.addEventListener('input', () => this.triggerAutoSave());
        }
    }

    saveOnBlur() {
        if (!this.busy && !this.board.uploadingCount) this.immediateSave(false);
    }

    async loadUserBoards() {
        this.boardsList = await this.request({ op: 'list' });
        this.renderBoardsList();
    }

    snapshot() {
        const data = this.board.exportData();
        // The modal normally commits only on dismissal. Also capture text still being typed.
        const editing = this.board.currentEditingCard;
        if (editing && this.board.hasEditChanges()) {
            const card = data.cards.find(c => c.id === editing.id);
            if (card) Object.assign(card, {
                title: this.board.editTitleInput.value,
                content: this.board.editContentInput.value,
                color: this.board.selectedColor
            });
        }
        if (data.cards.some(c => [c.image].flat().some(url => typeof url === 'string' && url.startsWith('blob:')))) {
            throw new Error('图片尚未写入，请稍后重试');
        }
        return JSON.stringify(data);
    }

    triggerAutoSave() {
        if (!this.currentBoardId || this.busy) return;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.immediateSave(false), 350);
    }

    // Save immutable snapshots in order. A failed write must not poison the next retry.
    flush() {
        clearTimeout(this.timer);
        if (!this.currentBoardId) return Promise.resolve();
        const id = this.currentBoardId;
        const data = this.snapshot();
        const write = this.pending.then(async () => {
            if (id !== this.currentBoardId) throw new Error('白板已切换');
            if (data === this.saved) return;
            const result = await this.request({ op: 'save', id, data, version: this.version });
            this.version = result.version;
            this.saved = data;
        });
        this.pending = write.catch(() => {});
        return write;
    }

    async immediateSave(celebrate = true) {
        if (this.busy || !this.currentBoardId) return false;
        try {
            await this.flush();
            if (celebrate) this.showSaveFireworks();
            return true;
        } catch (error) {
            this.board.showToast('保存失败，请重试。' + error.message);
            return false;
        }
    }

    async prepareToClose() {
        if (!this.board) return true;
        if (this.busy || this.board.uploadingCount || this.board.isOrganizing || this.board._isAnimating) return false;
        if (!this.currentBoardId) return true;
        document.body.inert = true;
        const saved = await this.immediateSave(false);
        if (!saved) document.body.inert = false;
        return saved;
    }

    // Switching, deleting and copying all wait for the previous board's last write.
    async transition(action) {
        if (this.busy || this.board.uploadingCount || this.board.isOrganizing || this.board._isAnimating) {
            this.board.showToast('请等待当前操作完成');
            return false;
        }
        this.busy = true;
        document.body.inert = true;
        try {
            await this.flush();
            await action();
            return true;
        } catch (error) {
            this.board.showToast('操作失败。' + error.message);
            return false;
        } finally {
            this.busy = false;
            document.body.inert = false;
        }
    }

    async open(record) {
        const data = JSON.parse(record.data);
        if (!Array.isArray(data.cards) || !Array.isArray(data.connections)) throw new Error('白板格式错误');
        const previous = this.saved;
        try {
            this.board.importData(data, { restoring: true });
        } catch (error) {
            if (previous) this.board.importData(JSON.parse(previous), { restoring: true });
            throw error;
        }
        const { id, version, title } = record;
        this.saved = this.snapshot();
        this.version = version;
        this.currentBoardId = this.board.currentBoardId = id;
        this.board.currentBoard = { id, title };
        document.title = title + ' | Flumind';
        localStorage.setItem('lastOpenedBoardId', id);
        this.closeBoardsSidebar();
        await this.loadUserBoards();
    }

    create(title = '未命名白板', data = JSON.stringify(emptyBoard())) {
        return this.request({ op: 'create', title, data });
    }

    createNewBoard(useCurrent = false) {
        return this.transition(async () => {
            const record = await this.create('未命名白板', useCurrent ? this.saved : undefined);
            await this.open(record);
            this.board.showToast('✅ 新白板已创建');
        });
    }

    loadBoard(id) {
        return this.transition(async () => {
            if (id === this.currentBoardId) return this.closeBoardsSidebar();
            await this.open(await this.request({ op: 'get', id }));
        });
    }

    duplicateBoard(id) {
        return this.transition(async () => {
            const source = await this.request({ op: 'get', id });
            await this.create(source.title + ' (副本)', source.data);
            await this.loadUserBoards();
            this.board.showToast('✅ 白板已复制');
        });
    }

    renameBoard(id, name) {
        const title = name.trim();
        if (!title) return this.board.showToast('名称不能为空');
        return this.transition(async () => {
            await this.request({ op: 'rename', id, title });
            if (this.currentBoardId === id) {
                this.board.currentBoard.title = title;
                document.title = title + ' | Flumind';
            }
            await this.loadUserBoards();
        });
    }

    async deleteBoard(id, title) {
        if (!await ServiceLocator.get('showConfirm')(`确定要删除白板 “${title}” 吗？此操作不可恢复。`)) return false;
        return this.transition(async () => {
            if (id === this.currentBoardId) {
                const next = this.boardsList.find(b => b.id !== id);
                await this.open(next ? await this.request({ op: 'get', id: next.id }) : await this.create());
            }
            await this.request({ op: 'delete', id });
            await this.loadUserBoards();
            this.board.showToast('✅ 白板已删除');
        });
    }

    async uploadImage(file) {
        return this.request({ op: 'image', data: await readDataURL(file) });
    }

    async exportPNG(blob, filename) {
        return this.request({ op: 'export', data: await readDataURL(blob), filename });
    }
}
