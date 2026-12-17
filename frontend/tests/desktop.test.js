import { describe, it, expect, vi } from 'vitest';
import { LocalBoards } from '../desktop/local-boards.js';
import { ExportManager } from '../export/export-manager.js';
import { BoardSidebar } from '../ui/board-sidebar.js';

function fixture() {
    const request = vi.fn().mockResolvedValue({version:'2'});
    const manager = new LocalBoards(request);
    const card = { id:'card-1', title:'first' };
    manager.board = {
        exportData: () => ({ cards:[{...card}], connections:[] }),
        showToast: vi.fn()
    };
    manager.currentBoardId = 'a';
    manager.version = '1';
    return { request, manager, card };
}

describe('Mac 本地白板', () => {
    it('保存按版本顺序写入，正在写入时的修改不会丢失', async () => {
        const { manager, request, card } = fixture();
        let release;
        request.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
        const first = manager.flush();
        card.title = 'second';
        const second = manager.flush();
        await Promise.resolve();
        expect(request).toHaveBeenCalledTimes(1);
        release({version:'2'});
        await Promise.all([first, second]);
        expect(request.mock.calls.map(([m]) => [m.id, m.version, JSON.parse(m.data).cards[0].title]))
            .toEqual([['a','1','first'],['a','2','second']]);
        await manager.flush();
        expect(request).toHaveBeenCalledTimes(2);
    });

    it('写入失败不清空画布，不切换，重试仍能成功', async () => {
        const {manager, request} = fixture();
        request.mockRejectedValueOnce(new Error('磁盘已满'));
        expect(await manager.createNewBoard()).toBe(false);
        expect(manager.currentBoardId).toBe('a');
        expect(request).toHaveBeenCalledTimes(1);
        expect(manager.board.showToast).toHaveBeenCalledWith(expect.stringContaining('磁盘已满'));
        expect(await manager.immediateSave(false)).toBe(true);
        expect(request.mock.calls[1][0]).toEqual(request.mock.calls[0][0]);
    });

    it('退出时保留草稿，提交失败时允许继续编辑', async () => {
        const {manager, request, card} = fixture();
        Object.assign(manager.board, {
            currentEditingCard: card, hasEditChanges: () => true,
            editTitleInput:{value:'草稿'}, editContentInput:{value:'还未关编辑框'}, selectedColor:'blue'
        });
        request.mockRejectedValueOnce(new Error('只读'));
        expect(await manager.prepareToClose()).toBe(false);
        expect(document.body.inert).toBe(false);
        expect(JSON.parse(request.mock.calls[0][0].data).cards[0].content).toBe('还未关编辑框');
    });

    it('阻止把临时图片地址写入数据库', async () => {
        const {manager, request, card} = fixture();
        card.image = ['file.png','blob:temporary'];
        expect(await manager.immediateSave(false)).toBe(false);
        expect(request).not.toHaveBeenCalled();
    });

    it('图片处理时不能切换或退出', async () => {
        const {manager, request} = fixture();
        manager.board.uploadingCount = 1;
        expect(await manager.loadBoard('b')).toBe(false);
        expect(await manager.prepareToClose()).toBe(false);
        expect(request).not.toHaveBeenCalled();
    });

    it('白板名称中的双引号和尖括号可安全显示在侧栏属性里', () => {
        const sidebar = new BoardSidebar();
        expect(sidebar.escapeHtml('"A" <B>')).toBe('&quot;A&quot; &lt;B&gt;');
    });
});

describe('PNG 文件名', () => {
    it('午夜后日期和时间都采用本地时区', () => {
        const original = new Date();
        try {
            vi.setSystemTime(new Date(2026, 11, 18, 0, 3, 48));
            const manager = new ExportManager({});
            expect(manager.generateExportFilename('full', 1)).toBe('superboard_1cards_20261218_000348.png');
        } finally {
            vi.setSystemTime(original);
        }
    });
});
