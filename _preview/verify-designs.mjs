// 设计稿预览验证：静态服务 + CDP 截图 + 基础断言
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'E:/work_space/YdzzProject/bazi_main_web';
const SHOT = ROOT + '/_preview/shots';
const PORT = 4173;
const CDP = 9333;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.resolve(ROOT, '.' + p);
  if (!file.startsWith(path.resolve(ROOT)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

let ws, id = 0;
const pending = new Map();
const results = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('JS异常: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
  return r.result.value;
}
function check(name, ok, extra = '') { results.push({ name, ok, extra }); }
async function shot(name, full) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full });
  fs.mkdirSync(SHOT, { recursive: true });
  fs.writeFileSync(`${SHOT}/${name}.png`, Buffer.from(r.data, 'base64'));
}
async function setViewport(w, h, mobile) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile });
}

const pages = ['index', 'a-paper', 'b-green', 'c-white', 'd-warm'];

async function main() {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const tl = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json();
  const target = tl.find(t => t.type === 'page');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id).resolve(m.result); pending.delete(m.id); }
  };
  await send('Page.enable'); await send('Runtime.enable');

  for (const p of pages) {
    const url = `http://127.0.0.1:${PORT}/designs/${p}.html`;
    // 桌面
    await setViewport(1440, 1000, false);
    await send('Page.navigate', { url });
    await sleep(2600);
    const secList = p === 'b-green' ? ['features', 'download', 'faq', 'about'] : ['features', 'screens', 'download', 'faq', 'about'];
    const info = await ev(`(async () => {
      await document.fonts.ready;
      const imgs = [...document.images];
      const bad = imgs.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src.split('/').pop());
      const secs = ${JSON.stringify(secList)}.filter(id => !document.getElementById(id));
      return {
        bad, secs,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        serif: document.fonts.check('600 20px "Yide Serif"'),
        qr: !!document.querySelector('#download img, .qr-card img, .dl-qr img'),
        height: document.documentElement.scrollHeight
      };
    })()`);
    check(`${p} 桌面:图片全部加载`, info.bad.length === 0, info.bad.join(','));
    check(`${p} 桌面:五区块齐全`, info.secs.length === 0 || p === 'index', info.secs.join(','));
    check(`${p} 桌面:无横向溢出`, info.overflow <= 1, 'overflow=' + info.overflow);
    if (p !== 'c-white') check(`${p} 桌面:宋体子集已加载`, info.serif);
    if (p !== 'index') check(`${p} 桌面:下载区含二维码`, info.qr);
    await shot(`${p}-desktop`, false);
    await shot(`${p}-full`, true);
    // 移动端
    await setViewport(390, 844, true);
    await send('Page.navigate', { url });
    await sleep(2200);
    const m = await ev(`({ overflow: document.documentElement.scrollWidth - window.innerWidth })`);
    check(`${p} 移动:无横向溢出`, m.overflow <= 1, 'overflow=' + m.overflow);
    await shot(`${p}-mobile`, false);
    await shot(`${p}-mobile-full`, true);
    console.log('done', p, 'height=' + info.height);
  }
}

function report() {
  let fail = 0;
  for (const r of results) { if (!r.ok) fail++; console.log((r.ok ? 'PASS' : 'FAIL') + ' | ' + r.name + (r.extra ? ' | ' + r.extra : '')); }
  console.log(`\n${results.length - fail}/${results.length} passed`);
  return fail;
}

main().then(() => { ws?.close(); server.close(); process.exit(report() ? 1 : 0); })
  .catch(e => { console.error('DRIVER ERROR', e); if (results.length) report(); ws?.close(); server.close(); process.exit(2); });