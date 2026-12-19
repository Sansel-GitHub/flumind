// Exercise the desktop bundle in WebKit and WebView2 without writing to the system clipboard.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const get = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const check = (ok, message) => { if (!ok) failures.push(message); };
const point = el => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
};
function mouse(type, x, y) {
    document.elementFromPoint(x, y).dispatchEvent(new MouseEvent(type, {
        clientX:x, clientY:y, button:0, buttons:type === 'mouseup' ? 0 : 1, bubbles:true, cancelable:true
    }));
}
function paste() {
    const e = new Event('paste', {bubbles:true, cancelable:true});
    e.clipboardData = {items:[{type:'text/plain'}]};
    document.dispatchEvent(e);
}
function checkCopyBlocked(phase) {
    // A copy request can reach either the native Edit menu or the page shortcut.
    check(window.flumindCopy(false) === false, phase + '触发菜单复制');
    const shortcut = new KeyboardEvent('keydown', {key:'c', metaKey:true, bubbles:true, cancelable:true});
    document.dispatchEvent(shortcut);
    if (window.chrome?.webview) check(shortcut.defaultPrevented, phase + '未拦截 Ctrl+C');
}
try {
    const writes = [];
    if (window.chrome?.webview) {
        Object.defineProperty(navigator.clipboard, 'writeText', {value: async text => writes.push(text)});
    }
    await wait(600);
    const cards = [
        {id:'card-1', x:150, y:110, title:'原剪贴板', width:150},
        {id:'card-2', x:480, y:260, title:'操作对象', content:'正文', width:160, height:120},
        {id:'card-3', x:180, y:500, title:'第二组', width:150}
    ];
    const cardGroups = [
        {id:'group-1', cardIds:['card-1','card-2']},
        {id:'group-2', cardIds:['card-2','card-3']}
    ];
    const info = await window.webkit.messageHandlers.storage.postMessage({
        op:'create', title:'卡片交互', data:JSON.stringify({cards, connections:[], cardGroups,
            canvas:{scale:0.9, offsetX:0, offsetY:0}})
    });
    get('#myBoardsBtn').click();
    await wait(200);
    get('.board-info[data-board-id="' + info.id + '"]').click();
    await wait(400);
    const [first, target] = all('.card');
    const groups = all('.group-border');
    check(groups.length === 2, '载入共享分组');
    const copies = () => all('.toast').filter(el => el.textContent.includes('已复制')).length;
    const [x, y] = point(target.querySelector('.card-header'));
    mouse('mousedown', x, y);
    mouse('mousemove', x + 45, y + 18);
    check(window.flumindCopy(true) === false, '移动中响应了 ⌘C');
    checkCopyBlocked('移动中');
    mouse('mouseup', x + 45, y + 18);
    check(parseFloat(target.style.left) > 480, '卡片未移动');
    checkCopyBlocked('移动松手');
    paste();
    check(!copies() && all('.card').length === 3, '移动误复制或粘贴出新卡片');

    const header = first.querySelector('.card-header');
    mouse('mousedown', ...point(header));
    mouse('mouseup', ...point(header));
    check(window.flumindCopy() === '原剪贴板', '点选后立即复制');
    const targetHeader = target.querySelector('.card-header');
    mouse('mousedown', ...point(targetHeader));
    mouse('mouseup', ...point(targetHeader));
    for (const corner of ['top-left','top-right','bottom-left','bottom-right']) {
        const handle = target.querySelector('.card-resize-handle.' + corner);
        const cursor = ['top-left','bottom-right'].includes(corner) ? 'nwse-resize' : 'nesw-resize';
        const [hx, hy] = point(handle);
        check(document.elementFromPoint(hx, hy) === handle && getComputedStyle(handle).cursor.endsWith(cursor),
            corner + ' 对角光标');
        const widths = groups.map(el => el.offsetWidth);
        const heights = groups.map(el => el.offsetHeight);
        const dx = corner.endsWith('right') ? 45 : -45;
        const dy = corner.startsWith('bottom') ? 36 : -36;
        mouse('mousedown', hx, hy);
        mouse('mousemove', hx + dx, hy + dy);
        check(getComputedStyle(targetHeader).cursor.endsWith(cursor), corner + ' 缩放中光标');
        checkCopyBlocked('缩放中');
        const groupIndex = dy > 0 ? 0 : 1;
        check(groups[groupIndex].offsetHeight > heights[groupIndex] + 35, corner + ' 松手前分组高度');
        if (dx > 0) check(groups.every((el, i) => el.offsetWidth > widths[i] + 45), corner + ' 两组宽度');
        mouse('mouseup', hx + dx, hy + dy);
        checkCopyBlocked('缩放松手');
        check(!get('#canvas-container.resizing'), corner + ' 缩放结束');
    }
    check(copies() === 1, '缩放误触复制提示');
    paste();
    check(all('.card').length === 4 && all('.card-title').at(-1).textContent === '原剪贴板', '缩放覆盖已有剪贴板');
    check(window.flumindCopy(true) === '原剪贴板', '松手后立即按 ⌘C');
    const [rx, ry] = point(target.querySelector('.bottom-right'));
    const originalWidth = groups[0].offsetWidth;
    mouse('mousedown', rx, ry);
    mouse('mousemove', rx - 45, ry - 36);
    check(groups[0].offsetWidth < originalWidth - 45, '缩小未选中的卡片时分组未跟随');
    mouse('mousemove', rx, ry);
    mouse('mouseup', rx, ry);
    check(groups[0].offsetWidth === originalWidth, '缩放回原点时组宽未恢复');
    checkCopyBlocked('缩放回原点');
    check(!writes.length, '拖动或缩放时写入了系统剪贴板');
    await wait(400);
    check(window.flumindCopy() === '原剪贴板', '缩放后正常复制');
    if (window.chrome?.webview) {
        document.dispatchEvent(new KeyboardEvent('keydown', {key:'c', ctrlKey:true, bubbles:true, cancelable:true}));
        check(writes.length === 1 && writes[0] === '原剪贴板', 'Ctrl+C 未正确复制一次');
    }
    mouse('mousedown', rx, ry);
    document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
    check(!get('#canvas-container.resizing') && !get('#canvas-container').style.getPropertyValue('--resize-cursor'),
        '按 Escape 后缩放光标未清除');
    return failures.length ? 'FAIL ' + JSON.stringify(failures) : 'PASS gestures';
} catch (error) {
    return 'FAIL ' + error + ' ' + error.stack + JSON.stringify(failures);
}
