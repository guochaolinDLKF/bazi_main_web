import {spawn} from 'child_process';
import fs from 'fs';

const [,, url, width, out, full, yOff] = process.argv;
const W = Number(width);
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--disable-gpu', '--remote-debugging-port=9222',
  '--window-size=1200,900', '--hide-scrollbars', url
]);
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
const send = (method, params = {}) => new Promise(res => {
  const i = ++id; pending.set(i, res);
  ws.send(JSON.stringify({id: i, method, params}));
});

await send('Emulation.setDeviceMetricsOverride', {width: W, height: 844, deviceScaleFactor: 1, mobile: true});
await sleep(2000);
const metrics = await send('Runtime.evaluate', {expression: 'JSON.stringify({sw:document.documentElement.scrollWidth,h:document.body.scrollHeight})', returnByValue: true});
const {sw, h} = JSON.parse(metrics.result.result.value);
const height = full ? h : (yOff ? 1100 : 844);
const y = Number(yOff || 0);
const shot = await send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true, clip: {x: 0, y, width: W, height, scale: 1}});
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log(JSON.stringify({viewport: W, scrollWidth: sw, pageHeight: h, saved: out}));
chrome.kill();
process.exit(0);