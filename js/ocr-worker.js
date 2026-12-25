/* 文字の読み取り（別の作業スレッド）。読み取り中も画面が固まらないようにする。
   モデルは国立国会図書館 NDLOCR-Lite（CC BY 4.0）。最初の1回だけ受け取り（約157MB）、ブラウザの中に保存する。
   画像やPDFを外へ送ることはない */
importScripts('../vendor/ort.wasm.min.js', '../data/ocr-chars.js', 'ocr-engine.js');
const BASE = 'https://raw.githubusercontent.com/ndl-lab/ndlocr-lite/339d8e458774f8f63b833135df16ccae500eb04a/src/model/', CACHE = 'testpatch-ocr-1';
const FILES = {
  det: ['deim-s-1024x1024-261124.onnx', 'f9a41c8453dd687f370bee199fd6d47ecf583cc14f1d839a0b416db39b356e8c'],
  r30: ['parseq-ndl-24x256-30-tiny-499epoch-261124.onnx', '063ec5b3201bce79d56c3ad73b5726cf76ec6a82f42e11a89466ae683755296c'],
  r50: ['parseq-ndl-24x384-50-tiny-278epoch-261124.onnx', 'd3dd9e7733aeff5c9f50687c7da6e8d01915a0bf07cfbefe1d9ac58241c61471'],
  r100: ['parseq-ndl-24x768-100-tiny-153epoch-261124.onnx', '06462b0dbd5b0b8508545c8c3d485cf20dbf4ffa652fe145e69c9e7457080602']
};
ort.env.wasm.wasmPaths = new URL('../vendor/', self.location.href).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
async function model([name, sha], tell) {
  const cache = await caches.open(CACHE).catch(() => null), hit = cache && await cache.match(BASE + name); if (hit) return hit.arrayBuffer();
  let r; try { r = await fetch(BASE + name); } catch (e) { throw new Error('文字を読み取る部品を受け取れませんでした。インターネットの接続を確認してください。'); }
  if (!r.ok) throw new Error(`文字を読み取る部品を受け取れませんでした（${r.status}）。`);
  const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; tell(value.length); }
  const b = new Uint8Array(n); let at = 0; parts.forEach(p => { b.set(p, at); at += p.length; });
  const got = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  if (got !== sha) throw new Error('受け取った部品の中身が想定と違うため、使わずに中止しました。');
  if (cache) await cache.put(BASE + name, new Response(b.slice().buffer)).catch(() => {}); // 保存できなくても、今回の読み取りは続ける
  return b.buffer;
}
let ready = null; const memos = new Map();
const prepare = () => ready = ready || (async () => {
  let got = 0; const tell = n => { got += n; postMessage({ loading: Math.min(99, Math.round(got / 157e6 * 100)) }); }, sessions = {};
  for (const [k, f] of Object.entries(FILES)) sessions[k] = await ort.InferenceSession.create(await model(f, tell), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false });
  postMessage({ loading: 100 }); OcrEngine.init({ ort, sessions, chars: OCR_CHARS });
})().catch(e => { ready = null; throw e; });
let queue = Promise.resolve();
onmessage = ({ data: m }) => {
  queue = queue.then(async () => {
    await prepare(); if (!memos.has(m.doc)) { memos.clear(); memos.set(m.doc, {}); } // 同じPDFの中で、一度読めた化け文字を使い回す
    return OcrEngine.readPage({ w: m.w, h: m.h, px: m.px }, { table: m.table, emHint: m.em || 0, chars: m.chars || [], memo: memos.get(m.doc) });
  }).then(r => postMessage({ id: m.id, r }), e => postMessage({ id: m.id, error: String(e && e.message || e) }));
};
