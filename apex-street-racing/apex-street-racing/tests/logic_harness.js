/* Logic harness (NOT a browser): runs the real frontend/game.js with stubbed WebGL/DOM against the REAL Flask+SQLite server.
   Usage: node tests/logic_harness.js   (needs python3 + Flask) */
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), PORT = 5000 + 100 + Math.floor(Math.random() * 800), DB = path.join(os.tmpdir(), 'apex_h_' + process.pid + '.db');
let srv = null;
const startServer = () => new Promise((res, rej) => {
  srv = spawn(process.env.PYTHON || 'python3', [path.join(ROOT, 'backend', 'app.py')], { env: { ...process.env, APEX_DB: DB, APEX_PORT: PORT }, stdio: 'ignore' });
  const t0 = Date.now(); (function poll() { fetch(`http://127.0.0.1:${PORT}/api/health`).then(r => r.ok ? res() : Promise.reject()).catch(() => Date.now() - t0 > 15000 ? rej(new Error('server did not start')) : setTimeout(poll, 150)); })();
});
const stopServer = () => new Promise(r => { if (!srv) return r(); srv.once('exit', r); srv.kill(); srv = null; });
function mk() { const st = {}; const f = function () {}; return new Proxy(f, { get(t, k) { if (k in st) return st[k]; if (k === Symbol.toPrimitive) return () => 0; if (k === Symbol.iterator) return function* () {}; if (k === 'then') return undefined; return st[k] = mk(); }, set(t, k, v) { st[k] = v; return true; }, apply() { return mk(); }, construct() { return mk(); } }); }
const els = globalThis.els = {};
const el = id => els[id] || (els[id] = { id, style: {}, classList: { _on: false, add() { this._on = true; }, remove() { this._on = false; }, contains() { return this._on; } }, dataset: {}, value: 'normal', checked: false, textContent: '', innerHTML: '', width: 180, height: 180, firstChild: { style: {} }, getContext: () => mk(), getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 720 }), addEventListener() {}, closest() { return null; } });
const doc = { getElementById: el, createElement: () => el('c' + Math.random()), querySelectorAll: () => [], addEventListener() {} };
const realFetch = globalThis.fetch;
Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {}, fetch: (u, o) => realFetch(String(u).startsWith('/') ? `http://127.0.0.1:${PORT}${u}` : u, o), requestAnimationFrame: cb => { if (!globalThis.__booted) setTimeout(() => cb(0), 0); } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, failN = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : failN++; };
globalThis.__ok = ok; globalThis.__sleep = sleep; globalThis.__restartServer = async () => { await stopServer(); await startServer(); };
const TEST = fs.readFileSync(path.join(__dirname, 'logic_tests.js'), 'utf8');
(async () => {
  await startServer();
  let src = fs.readFileSync(path.join(ROOT, 'frontend', 'game.js'), 'utf8').replace('boot().catch(', 'globalThis.__bp=boot().catch(');
  const fn = new Function('THREE', 'document', 'localStorage', 'window', src + '\n;return globalThis.__bp.then(async()=>{globalThis.__booted=true;try{' + TEST + '}catch(e){console.log("FAIL test exception",e.stack);}});');
  await fn(mk(), doc, { getItem: () => null, setItem() {} }, { THREE: mk() });
  await stopServer(); try { fs.unlinkSync(DB); } catch (e) {}
  console.log(`\n${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
})().catch(e => { console.log('FAIL harness', e); stopServer().then(() => process.exit(1)); });
