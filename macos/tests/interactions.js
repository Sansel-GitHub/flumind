// The smoke executable uses its own empty database. Test a pair of offset branches.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const get = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const event = (node, type, x, y) => node.dispatchEvent(new MouseEvent(type, {
    clientX: x, clientY: y, button: 0, buttons: ['mousedown','mousemove'].includes(type) ? 1 : 0,
    bubbles: true, cancelable: true
}));
function check(condition, message) {
    if (!condition) failures.push(message);
}
const point = el => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width/2, r.top + r.height/2];
};
const hit = (x, y) => document.elementFromPoint(x, y);
const count = () => all('.card').length;
try {
    await wait(550);
    const cards = [
        { id:'card-1', x:189, y:147, title:'山野咖啡', color:'mint' },
        { id:'card-2', x:592, y:154, width:156, color:'mint' },
        { id:'card-3', x:580, y:222, width:160, color:'mint' },
    ];
    const info = await window.webkit.messageHandlers.storage.postMessage({
        op:'create', title:'连线测试', data:JSON.stringify({cards, connections:[],
            canvas:{scale:0.94, offsetX:-30, offsetY:0}})
    });
    get('#myBoardsBtn').click();
    await wait(200);
    get('.board-info[data-board-id="' + info.id + '"]').click();
    await wait(400);
    const [source, upper, lower] = all('.card');
    const connector = source.querySelector('.connector.right');
    const [sx, sy] = point(connector);
    const original = source.offsetWidth;
    const hits = [-5,0,5].map(dy => hit(sx, sy + dy));
    check(hits.every(el => el === connector && getComputedStyle(el).cursor === 'crosshair'),
        '右侧节点命中 ' + hits.map(el => el?.className).join(', '));
    for (const corner of ['top-left','bottom-left','top-right','bottom-right']) {
        const handle = source.querySelector('.card-resize-handle.' + corner);
        check(hit(...point(handle)) === handle, '缩放手柄 ' + corner);
    }
    for (const target of [upper, lower]) {
        const [tx, ty] = point(target.querySelector('.connector.left'));
        event(hit(sx, sy + 5), 'mousedown', sx, sy + 5);
        event(hit(sx + 45, sy), 'mousemove', sx + 45, sy);
        check(get('.connection-temp'), '首次拖出节点显示预览线');
        event(hit(tx - 22, ty), 'mousemove', tx - 22, ty);
        event(hit(tx, ty - 5), 'mouseup', tx, ty - 5);
        await wait(120);
    }
    check(source.offsetWidth === original && all('.connection').length === 2, '节点拖动连线');
    for (const [i,path] of all('.connection').entries()) {
        const [x,y,c1x,c1y,c2x,c2y,tx,ty] = path.getAttribute('d').match(/-?[\d.]+/g).map(Number);
        check(x <= c1x && c1x <= c2x && c2x <= tx && c1y === y && c2y === ty, '横向连线绕行 ' + path.getAttribute('d'));
        check(path.getAttribute('d') === all('.connection-hitbox')[i].getAttribute('d'), '连线与点击区域');
        check(path.getAttribute('d') === all('.navigator-connection')[i]?.getAttribute('d'), '小地图路径');
    }
    get('#presentBtn').click();
    await wait(200);
    check(document.body.classList.contains('presentation-mode'), '进入演示');
    const canvas = get('#canvas-container');
    const before = count();
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'z',metaKey:true,bubbles:true}));
    check(all('.connection').length === 2 && source.isConnected, '演示中撤销了连线');
    event(canvas,'dblclick',420,500);
    check(count() === before, '演示中双击空白新增了卡片');
    event(canvas,'contextmenu',420,500);
    check(getComputedStyle(get('#canvas-context-menu')).display === 'none','演示中打开了编辑菜单');
    event(source.querySelector('.card-header'),'dblclick',...point(source));
    await wait(1050);
    check(source.classList.contains('card-focused'), '双击聚焦');
    check(count() === before, '双击聚焦后卡片数');
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    await wait(350);
    check(!document.body.classList.contains('presentation-mode'), '退出演示');
    event(canvas,'dblclick',450,565);
    check(count() === before + 1, '退出演示后双击创建');
    await wait(220);
    const fresh = all('.card').at(-1).querySelector('.connector.right');
    const [fx, fy] = point(fresh);
    check(hit(fx, fy + 5) === fresh && hit(fx, fy - 5) === fresh, '新建空标题卡右侧节点命中');
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'z',metaKey:true,bubbles:true}));
    await wait(400);
    check(count() === before, '撤销测试卡片');
    check(all('.connection').length === 2, '撤销后连线数量');
    return failures.length ? 'FAIL ' + JSON.stringify(failures) : 'PASS interactions';
} catch (error) {
    return 'FAIL ' + error + ' ' + error.stack + JSON.stringify(failures);
}
