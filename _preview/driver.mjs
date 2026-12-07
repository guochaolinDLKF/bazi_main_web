// 本地 WebGL 真包驱动：静态服务(br/gz) + 版本门拦截 + CDP 控制口
// 控制口 4175: GET /shot?name=  POST /click /drag /eval  GET /logs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const ROOT = path.resolve('E:/work_space/YdzzProject/Client/Builds/WebGL/WxWeb/Debug/1.0.0');
const OUT = path.resolve('E:/work_space/YdzzProject/bazi_main_web/_preview/live');
fs.mkdirSync(OUT, {recursive: true});
const MIME = {'.html': 'text/html', '.js': 'application/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.data': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css'};

const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.resolve(ROOT, '.' + p);
  let file = f;
  if (!fs.existsSync(file) && /StreamingAssets[\/\\]aa[\/\\]WebGL[\/\\]defaultlocalgroup__.*\.bundle$/.test(f)) {
    file = path.join(ROOT, 'StreamingAssets', 'aa', 'WebGL', 'defaultlocalgroup_.bundle');
  }
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  const h = {'Content-Type': MIME[path.extname(f)] || 'application/octet-stream'};
  if (f.endsWith('.br')) { h['Content-Encoding'] = 'br'; h['Content-Type'] = MIME[path.extname(f.slice(0, -3))] || 'application/octet-stream'; }
  if (f.endsWith('.gz')) { h['Content-Encoding'] = 'gzip'; h['Content-Type'] = MIME[path.extname(f.slice(0, -3))] || 'application/octet-stream'; }
  res.writeHead(200, h);
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => srv.listen(4174, '127.0.0.1', r));

const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--disable-gpu', '--remote-debugging-port=9222',
  '--window-size=440,967', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required',
  'http://127.0.0.1:4174/'
]);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let list;
for (let i = 0; i < 30; i++) { await sleep(500); try { list = await (await fetch('http://127.0.0.1:9222/json')).json(); break; } catch {} }
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0;
const pend = new Map();
const logs = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.args.map(a => a.value || a.description || '').join(' ').slice(0, 200));
  if (m.method === 'Fetch.requestPaused') handlePaused(m.params);
};
const send = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({id: i, method, params})); });

async function handlePaused(p) {
  try {
    const r = await fetch(p.request.url);
    let text = await r.text();
    if (text.includes('"exeVersion"')) {
      text = text.replace(/"exeVersion"\s*:\s*"[^"]*"/g, '"exeVersion":"1.0.0"');
      logs.push('[gate] rewrote exeVersion in ' + p.request.url);
    }
    await send('Fetch.fulfillRequest', {
      requestId: p.requestId, responseCode: 200,
      responseHeaders: [{name: 'Content-Type', value: 'application/json'}, {name: 'Access-Control-Allow-Origin', value: '*'}],
      body: Buffer.from(text, 'utf8').toString('base64')
    });
    logs.push('[gate] fulfilled ' + p.request.url);
  } catch (e) {
    logs.push('[gate] ERR ' + p.request.url + ' ' + String(e).slice(0, 120));
    try { await send('Fetch.continueRequest', {requestId: p.requestId}); } catch {}
  }
}
await send('Runtime.enable');
await send('Fetch.enable', {patterns: [{urlPattern: 'https://oss.ydzz.cc/config/*', requestStage: 'Request'}]});

const mouse = (type, x, y, buttons = 0) => send('Input.dispatchMouseEvent', {type, x, y, button: 'left', buttons, clickCount: 1});
const ctrl = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const json = o => { res.writeHead(200, {'Content-Type': 'application/json'}); res.end(JSON.stringify(o)); };
  try {
    if (u.pathname === '/shot') {
      const name = u.searchParams.get('name') || 'step';
      const clip = u.searchParams.get('clip') ? JSON.parse(u.searchParams.get('clip')) : undefined;
      const r = await send('Page.captureScreenshot', {format: 'png', ...(clip ? {clip, captureBeyondViewport: true} : {})});
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
      json({saved: path.join(OUT, name + '.png')});
    } else if (u.pathname === '/click') {
      const b = await readBody(req);
      await mouse('mousePressed', b.x, b.y, 1); await sleep(60); await mouse('mouseReleased', b.x, b.y, 0);
      json({ok: true});
    } else if (u.pathname === '/drag') {
      const b = await readBody(req);
      const steps = b.steps || 24;
      await mouse('mousePressed', b.x1, b.y1, 1);
      for (let i = 1; i <= steps; i++) {
        await mouse('mouseMoved', b.x1 + (b.x2 - b.x1) * i / steps, b.y1 + (b.y2 - b.y1) * i / steps, 1);
        await sleep(16);
      }
      await mouse('mouseReleased', b.x2, b.y2, 0);
      json({ok: true});
    } else if (u.pathname === '/eval') {
      const b = await readBody(req);
      const r = await send('Runtime.evaluate', {expression: b.expr, returnByValue: true});
      json({value: r.result.result.value, exc: r.result.exceptionDetails || null});
    } else if (u.pathname === '/logs') {
      json({logs: logs.slice(-Number(u.searchParams.get('n') || 20))});
    } else json({error: 'unknown'});
  } catch (e) { json({error: String(e)}); }
});
function readBody(req) { return new Promise(r => { let s = ''; req.on('data', c => s += c); req.on('end', () => r(JSON.parse(s || '{}'))); }); }
await new Promise(r => ctrl.listen(4175, '127.0.0.1', r));
console.log('driver ready: static 4174, control 4175');