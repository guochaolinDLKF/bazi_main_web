// f-ondemand.html 交互自检：加载 / 深度切换 / 简繁 / 锚点 / 摇卦演示 / 双视口溢出
import {spawn} from 'child_process';
import fs from 'fs';

const URL = 'file:///E:/work_space/YdzzProject/bazi_main_web/designs/f-ondemand.html';
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--disable-gpu', '--remote-debugging-port=9222',
  '--window-size=1200,900', '--hide-scrollbars', URL
]);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => results.push({name, ok, extra});

const list = await (async () => {
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    try { return await (await fetch('http://127.0.0.1:9222/json')).json(); } catch {}
  }
  throw new Error('chrome not ready');
})();
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 200));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description).join(' ').slice(0, 200));
};
const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({id: i, method, params})); });
const ev = async expr => {
  const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true});
  if (r.exceptionDetails) throw new Error('JS异常: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
  return r.result.result.value;
};
const setViewport = (w, h, mobile) => send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile});

await send('Runtime.enable');
await setViewport(1440, 1000, false);
await sleep(2500);

const load = await ev(`(async () => {
  await document.fonts.ready;
  return {
    bad: [...document.images].filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src.split('/').pop()),
    serif: document.fonts.check('600 20px "Yide Serif"'),
    overflow: document.documentElement.scrollWidth - innerWidth
  };
})()`);
check('桌面:图片全部加载', load.bad.length === 0, load.bad.join(','));
check('桌面:宋体子集已加载', load.serif);
check('桌面:无横向溢出', load.overflow <= 1, 'overflow=' + load.overflow);
check('加载:无 JS 报错', errors.length === 0, errors.join(' | '));

const tabs = await ev(`(() => {
  const vis = sel => getComputedStyle(document.querySelector(sel)).display;
  document.querySelector('label[for=d2]').click();
  const t2 = [vis('.p1'), vis('.p2'), vis('.p3')].join(',');
  document.querySelector('label[for=d3]').click();
  const t3 = [vis('.p1'), vis('.p2'), vis('.p3')].join(',');
  document.querySelector('label[for=d1]').click();
  return {t2, t3, t1: [vis('.p1'), vis('.p2'), vis('.p3')].join(',')};
})()`);
check('深度切换:tab2 只显示 p2', tabs.t2 === 'none,grid,none', tabs.t2);
check('深度切换:tab3 只显示 p3', tabs.t3 === 'none,none,grid', tabs.t3);
check('深度切换:tab1 复位', tabs.t1 === 'grid,none,none', tabs.t1);

await ev(`document.querySelector('[data-lang=traditional]').click()`);
await sleep(900);
const trad = await ev(`document.querySelector('.hero h1').textContent`);
check('简繁:切繁體后标题转换', trad.includes('準'), trad.replace(/\s/g, ''));
await ev(`document.querySelector('[data-lang=simplified]').click()`);
await sleep(900);
const simp = await ev(`document.querySelector('.hero h1').textContent`);
check('简繁:切回简体', simp.includes('准'), simp.replace(/\s/g, ''));

await ev(`document.querySelector('.nav nav a[href="#liuyao"]').click()`);
await sleep(1200);
const anchor = await ev(`Math.round(document.getElementById('liuyao').getBoundingClientRect().top)`);
check('锚点:不被 sticky 顶栏遮挡', anchor >= 60 && anchor <= 90, 'top=' + anchor);

const ly = await ev(`(() => {
  const rows = [...document.querySelectorAll('.liuyao .plate .row')];
  const r = document.getElementById('liuyao').getBoundingClientRect();
  return {
    rows: rows.length,
    rules: document.querySelectorAll('.liuyao .legend-line span').length,
    marks: rows.map(x => x.querySelector('.mark').textContent).join(','),
    moves: rows.filter(x => x.querySelector('.bar.move')).length,
    changed: rows.filter(x => x.querySelector('.ch').textContent.trim()).length,
    shakeBtn: !!document.getElementById('shakeBtn'),
    clip: {x: 0, y: Math.max(0, Math.round(r.top + scrollY)), width: 1440, height: Math.min(1600, Math.round(r.height)), scale: 1}
  };
})()`);
check('六爻:卦盘六爻', ly.rows === 6, 'rows=' + ly.rows);
check('六爻:四象规则四行', ly.rules === 4, 'rules=' + ly.rules);
check('六爻:世应俱备', ly.marks.includes('世') && ly.marks.includes('应'), ly.marks);
check('六爻:两动爻两变', ly.moves === 2 && ly.changed === 2, 'moves=' + ly.moves + ' changed=' + ly.changed);
check('六爻:无网页摇卦残留', ly.shakeBtn === false);
const lyShot = await send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true, clip: ly.clip});
fs.writeFileSync('E:/work_space/YdzzProject/bazi_main_web/_preview/shots/f-liuyao.png', Buffer.from(lyShot.result.data, 'base64'));
const dd = await ev(`(() => { const r = document.getElementById('doodle').getBoundingClientRect(); return {x: 0, y: Math.max(0, Math.round(r.top + scrollY)), width: 1440, height: Math.min(1100, Math.round(r.height)), scale: 1}; })()`);
const ddShot = await send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true, clip: dd});
fs.writeFileSync('E:/work_space/YdzzProject/bazi_main_web/_preview/shots/f-doodle.png', Buffer.from(ddShot.result.data, 'base64'));

await setViewport(390, 844, true);
await sleep(1200);
const m = await ev(`document.documentElement.scrollWidth - innerWidth`);
check('移动:无横向溢出', m <= 1, 'overflow=' + m);
await setViewport(320, 700, true);
await sleep(1200);
const m320 = await ev(`document.documentElement.scrollWidth - innerWidth`);
check('移动 320px:无横向溢出', m320 <= 1, 'overflow=' + m320);

let fail = 0;
for (const r of results) { if (!r.ok) fail++; console.log((r.ok ? 'PASS' : 'FAIL') + ' | ' + r.name + (r.extra ? ' | ' + r.extra : '')); }
console.log(`\n${results.length - fail}/${results.length} passed`);
chrome.kill();
process.exit(fail ? 1 : 0);