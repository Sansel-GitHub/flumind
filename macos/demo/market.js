// Played only in FlumindDemo.app, using the same bundled HTML, CSS and JS as the Mac release.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const get = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const capture = name => window.webkit.messageHandlers.demo.postMessage(name);
const assert = (value, msg) => { if (!value) throw Error(msg); };
const cards = [
    [559, 249, 226, 'mint', '☕️  山野咖啡 · 周末市集', '周六 10:00 — 17:00\n河畔公园 · 08 号摊位'],
    [331, 159, 138, 'orange', '限定菜单'],
    [331, 407, 138, 'sky', '开摊准备'],
    [887, 159, 138, 'purple', '来客互动'],
    [887, 407, 138, 'coral', '收摊复盘'],
    [47, 49, 212, 'orange', '桂花冷萃', '每杯 26 元 · 限量 60 杯'],
    [47, 188, 212, 'orange', '燕麦拿铁', '每杯 28 元 · 备料 80 杯'],
    [47, 362, 212, 'sky', '09:00  搭好吧台', '阿川接水，小满试磨豆。\n开摊前拍一张菜单照。'],
    [1085, 49, 212, 'purple', '公园寻豆卡', '集齐三枚印章换挂耳。'],
    [1085, 188, 212, 'purple', '手冲小课堂', '14:00 开始 · 留 8 个座位'],
    [1085, 343, 212, 'coral', '17:00  清点销量', '记下两款咖啡的销量。']
].map(([x,y,width,color,title,content=''],i) => ({id:'card-'+(i+1),x,y,width,color,title,content,height:'auto'}));
const connections = [[1,2],[1,3],[1,4],[1,5],[2,6],[2,7],[3,8],[4,9],[4,10],[5,11]]
    .map(([a,b],i)=>({id:'conn-'+(i+1), from:'card-'+a, to:'card-'+b}));
const point = el => {
    const rect = el.getBoundingClientRect();
    return [rect.x+rect.width/2, rect.y+rect.height/2];
};
const geometry = () => all('.card').map(el => {
    const {x,y,width,height} = el.getBoundingClientRect();
    return [x,y,width,height].map(Math.round).join(',');
}).join(' | ');
await wait(700);
const board = await window.webkit.messageHandlers.storage.postMessage({
    op:'create', title:'山野咖啡 · 周末市集（虚构示例）',
    data:JSON.stringify({cards,connections,cardGroups:[],canvas:{scale:1,offsetX:0,offsetY:0}})
});
get('#myBoardsBtn').click();
await wait(200);
get('.board-info[data-board-id="'+board.id+'"]').click();
await wait(900);
assert(all('.card').length === 11 && all('.connection').length === 10, '无法载入演示白板');
if (preview) {
    await capture('preview');
    return 'PASS ' + geometry();
}

// MouseEvent does not move the hardware cursor. Draw its path and clicks in the recording layer.
const overlay = document.createElement('div');
overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none';
overlay.innerHTML = `
    <div id="demo-caption" style="position:absolute;bottom:30px;left:50%;transform:translateX(-50%);padding:12px 21px;border-radius:24px;background:#202933f5;color:white;font:500 16px -apple-system;letter-spacing:.35px;box-shadow:0 4px 18px #0a0e1926;white-space:nowrap;transition:opacity .22s">
        <b style="color:#88f1c5;margin-right:14px;font-size:15px"></b><span></span>
    </div>
    <div id="demo-pointer" style="position:absolute;top:0;left:0;width:26px;height:32px;filter:drop-shadow(0 1px 2px #1114)">
        <svg width="25" height="31" viewBox="0 0 25 31"><path d="M2 2 L3 24 L9 18 L14 29 L19 26 L14 16 L23 16 Z" fill="#152331" stroke="white" stroke-width="1.9" stroke-linejoin="round"/></svg>
    </div>`;
document.body.appendChild(overlay);
const cursor = get('#demo-pointer');
const caption = get('#demo-caption');
function title(label='', detail='') {
    caption.style.opacity = label ? '1' : '0';
    if (label) {
        caption.querySelector('b').textContent = label;
        caption.querySelector('span').textContent = detail;
    }
}
let x = 746, y = 504;
function position(a,b) {
    x = a; y = b;
    cursor.style.transform = 'translate('+(x-2)+'px,'+(y-2)+'px)';
}
const hit = () => document.elementFromPoint(x,y);
const emit = (type, el=hit()) => el.dispatchEvent(new MouseEvent(type, {
    clientX:x,clientY:y,button:0,buttons:['mousedown','mousemove'].includes(type)?1:0,
    bubbles:true,cancelable:true
}));
function pulse() {
    const ring = document.createElement('i');
    ring.style.cssText = 'position:absolute;border-radius:50%;width:44px;height:44px;border:3px solid #00ad87;background:#00d6a126;left:'+(x-22)+'px;top:'+(y-22)+'px';
    overlay.appendChild(ring);
    ring.animate([{transform:'scale(.25)',opacity:1},{transform:'scale(1.35)',opacity:0}],{duration:520}).onfinish=()=>ring.remove();
}
async function move([a,b],duration=680,drag=false) {
    const sx=x, sy=y, start=performance.now();
    await new Promise(done=>{
        function frame(t) {
            const r=Math.max(0, Math.min(1,(t-start)/duration)), u=r*r*(3-2*r);
            position(sx+(a-sx)*u,sy+(b-sy)*u-12*Math.sin(u*Math.PI));
            if (drag) emit('mousemove');
            if (r<1) requestAnimationFrame(frame);
            else done();
        }
        requestAnimationFrame(frame);
    });
    await wait(135);
}
async function click(el) {
    await move(point(el));
    pulse();
    el.click();
    await wait(300);
}
async function double(el) {
    pulse();
    await wait(155);
    pulse();
    emit('dblclick',el);
    await wait(400);
}
async function type(el,text) {
    await move(point(el),480);
    pulse();
    el.focus();
    for (const c of text) {
        el.value+=c;
        el.dispatchEvent(new Event('input',{bubbles:true}));
        await wait(112);
    }
    await wait(280);
}
async function still(name) {
    await capture('pause');
    overlay.style.visibility = 'hidden';
    await wait(120);
    await capture(name);
    overlay.style.visibility = '';
    await wait(60);
    await capture('resume');
}
const key = key => document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
try {
    position(x,y);
    title('Flumind','用一张白板，筹备周末咖啡市集');
    await wait(400);
    await capture('begin');
    await wait(2100);
    title('01  新建卡片','双击空白处，补一项收摊任务');
    const canvas = get('#canvas-container');
    await move([1085,canvas.getBoundingClientRect().top+505],950);
    await double(hit());
    const fresh = get('.card[data-id="card-12"]');
    assert(fresh && all('.card').length===12,'创建卡片失败');
    await move(point(fresh),520);
    await double(fresh.querySelector('.card-header'));
    assert(getComputedStyle(get('#edit-modal')).display!=='none','编辑框未打开');
    title('02  编辑','写下任务，选取同组卡片的颜色');
    await type(get('#edit-title'),'整理顾客留言');
    await type(get('#edit-content'),'挑 3 条建议改下周菜单。');
    await click(get('.color-option[data-color="coral"]'));
    await wait(440);
    await still('edit');
    await wait(400);
    title();
    key('Escape');
    await wait(720);
    const source = get('.card[data-id="card-5"]');
    const start = source.querySelector('.connector.right');
    const end = fresh.querySelector('.connector.left');
    title('03  连线','从标题卡右侧拖到新卡片');
    await move(point(start),880);
    assert(hit()===start,'连接点未命中');
    start.style.opacity='1';
    await wait(520);
    pulse();
    emit('mousedown');
    await move(point(end),1280,true);
    assert(hit()===end,'目标连接点未命中');
    emit('mouseup');
    start.style.opacity='';
    pulse();
    await wait(420);
    await move([728,453],600);
    emit('click',canvas);
    await wait(750);
    assert(all('.connection').length===11,'连线失败');
    title('04  适应视图','回到全图，检查四组任务');
    await wait(650);
    await move(point(get('#fitViewBtn')),930);
    title();
    await wait(240);
    pulse();
    get('#fitViewBtn').click();
    await move([765,190],690);
    await wait(2650);
    assert(all('.card').every(el => {
        const r = el.getBoundingClientRect();
        return r.left>0 && r.right<innerWidth && r.top>60 && r.bottom<innerHeight;
    }), '白板未完整显示');
    await still('map');
    title('05  关灯','切换到深色白板');
    await wait(600);
    await move(point(get('#darkModeBtn')),850);
    title();
    await wait(250);
    pulse();
    get('#darkModeBtn').click();
    await move([775,153],650);
    await wait(2700);
    assert(document.body.classList.contains('dark-mode'),'深色模式未开启');
    await still('dark');
    title();
    await click(get('#darkModeBtn'));
    await wait(450);
    await move(point(get('#presentBtn')),650);
    pulse();
    await wait(185);
    // Skip the transient notification and shortcut overlay at presentation startup.
    await capture('pause');
    get('#presentBtn').click();
    assert(document.body.classList.contains('presentation-mode'),'未进入演示');
    await wait(3700);
    await capture('resume');
    await move([752,480],830);
    title('06  演示','双击主题卡，聚焦活动时间与地点');
    const root = get('.card[data-id="card-1"]');
    await move(point(root),730);
    await double(root.querySelector('.card-header'));
    await move([875,486],690);
    await wait(700);
    assert(root.classList.contains('card-focused'),'聚焦失败');
    await still('focus');
    await wait(1350);
    title();
    key('Escape');
    await wait(720);
    await move([771,532],560);
    cursor.style.opacity='0';
    await wait(3200);
    await capture('end');
    assert(await window.flumindFlush(),'演示数据未写入');
    return 'PASS ' + geometry();
} catch(e) {
    await capture('end');
    await still('preview');
    return 'FAIL ' + e + ' ' + e.stack + ' ' + geometry();
}
