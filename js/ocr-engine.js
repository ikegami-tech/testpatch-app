// 日本語OCR。文字の検出と認識には国立国会図書館の NDLOCR-Lite（CC BY 4.0）のモデルを使い、
// 試験問題に特有の「四角で囲まれた解答記号」「丸数字」「図表」は画像の形から見つける。
// すべてこのブラウザの中で動き、画像を外へ送らない。
// 呼び出す側（ブラウザは ocr-worker.js、テストは Node）が init() で ONNX Runtime とモデルを渡す。
(function (root) {
'use strict';
let ort = null, sessions = null, chars = null;
function init(o) { ort = o.ort; sessions = o.sessions; chars = [...o.chars]; }
async function load() { if (!sessions) throw new Error('文字を読み取る部品が準備できていません。'); return sessions; }
const CLASSES = ['text_block', 'line', 'caption', 'line', 'line', 'line', 'fig', 'fig', 'pillar', 'folio', 'rubi', 'fig', 'eqn', 'cfm', 'eng', 'fig', 'line'];
const KANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン';
const CIRC = '⓪①②③④⑤⑥⑦⑧⑨';
const LET = 'ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙ';

// ---------------------------------------------------------------- 画像の拡大縮小
// 縮小時にも細い線が消えないよう、縮小率に合わせて周りの画素を平均する（Pillowのbicubicと同じ考え方）
function cubic(x) { x = Math.abs(x); const a = -0.5; return x < 1 ? ((a + 2) * x - (a + 3)) * x * x + 1 : x < 2 ? (((x - 5) * x + 8) * x - 4) * a : 0; }
function weights(src, dst) {
  const r = src / dst, s = Math.max(1, r), sup = 2 * s, out = [];
  for (let i = 0; i < dst; i++) {
    const c = (i + 0.5) * r, a = Math.max(0, Math.floor(c - sup)), b = Math.min(src, Math.ceil(c + sup)), w = []; let sum = 0;
    for (let j = a; j < b; j++) { const v = cubic((j + 0.5 - c) / s); w.push(v); sum += v; }
    out.push([a, w.map(v => v / sum)]);
  }
  return out;
}
function resizeSmooth(px, w, h, dw, dh) {
  const wx = weights(w, dw), wy = weights(h, dh), tmp = new Float32Array(dw * h), out = new Float32Array(dw * dh);
  for (let y = 0; y < h; y++) for (let x = 0, o = y * w; x < dw; x++) { const [a, k] = wx[x]; let v = 0; for (let j = 0; j < k.length; j++) v += px[o + a + j] * k[j]; tmp[y * dw + x] = v; }
  for (let y = 0; y < dh; y++) { const [a, k] = wy[y]; for (let x = 0; x < dw; x++) { let v = 0; for (let j = 0; j < k.length; j++) v += tmp[(a + j) * dw + x] * k[j]; out[y * dw + x] = v < 0 ? 0 : v > 255 ? 255 : v; } }
  return out;
}
function resizeLinear(px, w, h, dw, dh) {
  const out = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) * h / dh - 0.5)), y0 = fy | 0, y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < dw; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * w / dw - 0.5)), x0 = fx | 0, x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      out[y * dw + x] = (px[y0 * w + x0] * (1 - tx) + px[y0 * w + x1] * tx) * (1 - ty) + (px[y1 * w + x0] * (1 - tx) + px[y1 * w + x1] * tx) * ty;
    }
  }
  return out;
}
function crop(img, x0, y0, x1, y1) {
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(img.w, Math.round(x1)); y1 = Math.min(img.h, Math.round(y1));
  const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) px.set(img.px.subarray((y0 + y) * img.w + x0, (y0 + y) * img.w + x0 + w), y * w);
  return { px, w, h };
}

// ---------------------------------------------------------------- モデルの実行
async function detect(img) {
  const s = await load(), m = Math.max(img.w, img.h), N = 800;
  const sq = new Uint8Array(m * m); for (let y = 0; y < img.h; y++) sq.set(img.px.subarray(y * img.w, (y + 1) * img.w), y * m);
  const r = resizeSmooth(sq, m, m, N, N), t = new Float32Array(3 * N * N), mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
  for (let c = 0; c < 3; c++) for (let i = 0; i < N * N; i++) t[c * N * N + i] = (r[i] / 255 - mean[c]) / sd[c];
  const out = await s.det.run({ images: new ort.Tensor('float32', t, [1, 3, N, N]), orig_target_sizes: new ort.Tensor('int64', BigInt64Array.from([BigInt(N), BigInt(N)]), [1, 2]) });
  const lab = out.labels.data, box = out.boxes.data, sc = out.scores.data, k = m / N, res = [];
  for (let i = 0; i < sc.length; i++) if (sc[i] > 0.25) res.push({ cls: CLASSES[Number(lab[i]) - 1], score: sc[i], x0: Math.max(0, box[i * 4] * k), y0: Math.max(0, box[i * 4 + 1] * k), x1: Math.min(img.w, box[i * 4 + 2] * k), y1: Math.min(img.h, box[i * 4 + 3] * k) });
  return res;
}
async function logits(c, key) {
  const s = await load(), W = { r30: 256, r50: 384, r100: 768 }[key], H = 24;
  if (c.h > c.w * 0.8) { // モデルの学習時と同じく、縦長・正方形に近いものは反時計回りに90度回す
    const px = new Uint8Array(c.w * c.h); for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) px[(c.w - 1 - x) * c.h + y] = c.px[y * c.w + x];
    c = { px, w: c.h, h: c.w };
  }
  const r = resizeLinear(c.px, c.w, c.h, W, H), t = new Float32Array(3 * W * H);
  for (let i = 0; i < W * H; i++) t[i] = t[W * H + i] = t[2 * W * H + i] = r[i] / 127.5 - 1;
  const out = await s[key].run({ [s[key].inputNames[0]]: new ort.Tensor('float32', t, [1, 3, H, W]) }), o = out[s[key].outputNames[0]];
  return { d: o.data, T: o.dims[1], C: o.dims[2] };
}
async function decode(c, key) {
  const { d, T, C } = await logits(c, key); let s = '', sum = 0;
  for (let i = 0; i < T; i++) {
    let b = 0, v = -Infinity, z = 0; const o = i * C;
    for (let j = 0; j < C; j++) if (d[o + j] > v) { v = d[o + j]; b = j; }
    if (b === 0) break;
    for (let j = 0; j < C; j++) z += Math.exp(d[o + j] - v);
    sum -= Math.log(z); s += chars[b - 1];
  }
  return { s, conf: s ? Math.exp(sum / s.length) : 0 };
}
function align(a, b) { // 最小の編集で a の各文字に対応する b の文字を返す
  const n = a.length, m = b.length, D = Array.from({ length: n + 1 }, (_, i) => { const r = new Uint16Array(m + 1); r[0] = i; return r; });
  for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0), D[i - 1][j] + 1, D[i][j - 1] + 1);
  const map = Array(n).fill(''); let i = n, j = m;
  while (i && j) { if (D[i][j] === D[i - 1][j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0)) { map[i - 1] = b[j - 1]; i--; j--; } else if (D[i][j] === D[i - 1][j] + 1) i--; else j--; }
  return { dist: D[n][m], map };
}
// 1行を読む。長い行は途中が抜けたり数字を読み違えたりしやすいので、切り出し方とモデルを変えて
// 複数回読み、最も食いちがいの少ない結果を土台に、1文字ずつ多数決で決める
// 同じ言葉の読みすぎ（「店店店店」「(B)(B)(B)」「4,4,4,4,」など）を見つける
const LOOP = /([^\d\s.．…・,，\-ー―_＿=*#]{1,6}?)(?:\s*\1){2,}/g, looping = s => (s.match(LOOP) || []).some(m => m.replace(/\s/g, '').length > 3);
// 「6,0000」「6,00」のように、けたの区切りがおかしい数
const badNumber = s => /\d,\d{4,}|\d,0\d?(?!\d)/.test(s.replace(/,\s+/g, '，'));
const suspicious = s => looping(s) || badNumber(s) || /(\d\s*,\s*)\1{4,}/.test(s);
async function readText(img, u, em) {
  const r = await readRun(img, u, em);
  if (looping(r.s)) return { s: r.s.replace(LOOP, (m, a) => m.replace(/\s/g, '').length > 3 ? a : m), conf: r.conf * 0.5, doubt: true };
  return suspicious(r.s) ? { ...r, doubt: true } : r;
}
// PDFに文字が入っているときは、その文字を使い、化けた文字と抜けている所だけを画像から読む
async function readWithText(img, u, em, chars, memo) {
  const cy = (u.y0 + u.y1) / 2, L = chars.filter(c => Math.min(c[1], u.x1) - Math.max(c[0], u.x0) > (/[，、。．,.「」『』（）()［］・：；]/.test(c[4]) ? em * 0.08 : Math.min(c[1] - c[0], u.x1 - u.x0) * 0.35) && Math.abs(c[2] - cy) < em * 0.55 && c[3] > em * 0.4).map(c => ({ x0: c[0], x1: c[1], s: c[4], odd: c[5], h: c[3], base: c[2] + c[3] * 0.36 }));
  if (!L.length) return null;
  // 小さく印刷された数字は、上付き（べき乗）と下付き（N₁など）に分ける
  const top = Math.max(...L.map(c => c.h)), main = median(L.filter(c => c.h > top * 0.85).map(c => c.base));
  const raise = p => { if (!p.h || p.h > top * 0.8 || !/^[0-9n]$/.test(p.s)) return p.s; const k = '0123456789n'.indexOf(p.s); return p.base < main - top * 0.12 ? '⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ'[k] : k < 10 && p.base > main + top * 0.05 ? '₀₁₂₃₄₅₆₇₈₉'[k] : p.s; };
  const cover = o => L.some(c => o.cx > c.x0 - em * 0.25 && o.cx < c.x1 + em * 0.25);
  const lost = u.cs.filter(o => !cover(o) && o.h > em * 0.3 && o.w > em * 0.08);
  if (lost.reduce((s, o) => s + o.w, 0) > (u.x1 - u.x0) * 0.4) return null;
  const parts = L.filter(c => !c.odd), holes = [];
  L.filter(c => c.odd).forEach(c => { const o = u.cs.filter(o => o.cx > c.x0 - 1 && o.cx < c.x1 + 1); if (o.length) holes.push({ x0: Math.min(...o.map(o => o.x0)), x1: Math.max(...o.map(o => o.x1)), odd: c.odd + c.s, h: c.h, base: c.base }); });
  lost.forEach(o => { const h = holes[holes.length - 1]; if (h && !h.odd && o.x0 - h.x1 < em * 0.4) h.x1 = Math.max(h.x1, o.x1); else holes.push({ x0: o.x0, x1: o.x1 }); });
  let doubt = false;
  for (const h of holes) {
    if (h.odd && memo[h.odd]) { parts.push({ ...h, s: memo[h.odd] }); continue; }
    const c = crop(img, ...tight(img, 160, h.x0 - 1, u.y0 - 2, h.x1 + 1, u.y1 + 2));
    if (h.odd) {
      // 「(A)」「(2)」のように、かっこごと1文字になっている横長の記号。小さいものは「2進数」「16進数」の印
      if (c.w > em * 0.85 && c.h < em * 0.98) { const m = c.w * 0.25, r = await readOne(crop(c, m, 0, c.w - m, c.h), '01268'); memo[h.odd] = { 2: '(2)', 8: '(8)' }[r[0][0]] || '(16)'; parts.push({ ...h, s: memo[h.odd] }); continue; }
      if (c.w > em * 1.05) {
        const m = c.w * 0.27, r = (await readOne(crop(c, ...tight(c, 160, m, 0, c.w - m, c.h)), 'ABCDEFabcdef12345')).slice(0, 4), low = Object.values(memo).some(v => /^\([a-f]\)$/.test(v)), up = Object.values(memo).some(v => /^\([A-F]\)$/.test(v));
        let ch = r[0][0]; if (/^c$/i.test(ch) && low !== up) ch = low ? 'c' : 'C'; // Cとcは形が同じなので、ほかの記号に合わせる
        parts.push({ ...h, s: `(${ch})` }); if (r[0][1] > 0.6) memo[h.odd] = `(${ch})`; else doubt = true; continue;
      }
      const lit = h.odd.slice(-1), r = await readOne(c, '0123456789' + (/[()*+,\-./=]/.test(lit) ? lit : '')); parts.push({ ...h, s: r[0][0] }); if (r[0][1] < 0.6) doubt = true; if (r[0][1] > 0.9) memo[h.odd] = r[0][0]; }
    else { const r = (h.x1 - h.x0 < em * 1.3 && await readSingle(c)) || await decode(c, 'r30'), pv = parts.filter(q => q.x1 <= h.x0 + em * 0.3).sort((a, b) => b.x1 - a.x1)[0]; if (r.conf > 0.5) parts.push({ ...h, s: pv && r.s.length > 1 && r.s[0] === pv.s.slice(-1) ? r.s.slice(1) : r.s }); doubt = true; }
  }
  parts.sort((a, b) => a.x0 + a.x1 - b.x0 - b.x1);
  let s = ''; parts.forEach((p, i) => { const g = i ? p.x0 - parts[i - 1].x1 : 0; const v = raise(p); s += (g > em * 0.22 ? ' ' : '') + (/^\((?:16|2|8)\)$/.test(v) && s && !/[0-9A-Fa-f)）]$/.test(s) ? '✓' : v); });
  return { s, conf: 1, doubt };
}
async function readRun(img, u, em) {
  const read = async (c, key) => { const x = await decode(c, key); return suspicious(x.s) ? { ...x, conf: x.conf * 0.3 } : x; }; // 不自然な読みは採用されにくくする
  const n = (u.x1 - u.x0) / em, W = [];
  const c = (dx, dy) => crop(img, u.x0 - dx, u.y0 - dy, u.x1 + dx, u.y1 + dy);
  if (n < 1.3) { const x = await readSingle(c(1, 1)); if (x) return x; }
  if (n < 1.6) { const x = await read(c(2, 1), 'r30'); if (!suspicious(x.s)) return x; }
  if (n < 20) W.push(await read(c(2, 1), 'r30'), await read(c(4, 2), 'r50'));
  else W.push(await read(c(2, 0), 'r50'), await read(c(2, 1), 'r100'));
  // 長い行は半分ずつにも分けて読む（途中が丸ごと抜けるのを防ぐ）
  if (n >= 20 && u.cs) {
    const mid = (u.x0 + u.x1) / 2, cuts = []; let x1 = u.x0;
    u.cs.forEach(o => { if (o.x0 - x1 > em * 0.08 && Math.abs(o.x0 - mid) < em * 3) cuts.push([o.x0 - x1 - Math.abs(o.x0 - mid) / em * 0.4, (o.x0 + x1) / 2]); x1 = Math.max(x1, o.x1); });
    if (cuts.length) {
      const k = cuts.sort((a, b) => b[0] - a[0])[0][1], a = await read(crop(img, u.x0 - 2, u.y0 - 1, k, u.y1 + 1), 'r30'), b = await read(crop(img, k, u.y0 - 1, u.x1 + 2, u.y1 + 1), 'r30');
      W.push({ s: a.s + b.s, conf: Math.min(a.conf, b.conf) });
    }
  }
  const same = (a, b) => a.s.replace(/\s/g, '') === b.s.replace(/\s/g, '');
  if (W.every(x => same(x, W[0]) && !suspicious(x.s))) return W.slice().sort((a, b) => b.conf - a.conf)[0];
  if (W.length > 2 && [[0, 1], [0, 2], [1, 2]].some(([a, b]) => same(W[a], W[b]) && !suspicious(W[a].s) && W[a].s.length >= Math.max(...W.map(x => x.s.length)) - 1 && W[a].conf > 0.8)) return { ...(same(W[0], W[1]) || same(W[0], W[2]) ? W[0] : W[1]), doubt: true };
  if (n < 20) W.push(await read(c(3, 0), 'r30'), await read(c(2, 1), 'r100')); else W.push(await read(c(5, 2), 'r50'), await read(c(4, 2), 'r100'));
  // どの読み方も食いちがう行（プログラムの配列など）は、短く区切って読んだ結果を採用する
  if (n > 8 && u.cs && !W.some((x, i) => W.some((y, j) => j > i && align([...x.s.replace(/\s/g, '')], [...y.s.replace(/\s/g, '')]).dist <= 1))) {
    const parts = []; let a = u.x0, x1 = u.x0, best = null;
    u.cs.forEach(o => { const g = o.x0 - x1; if (g > em * 0.15 && o.x0 - a > em * 5 && (!best || g >= best.g)) best = { g, x: (o.x0 + x1) / 2 }; if (best && o.x1 - a > em * 11) { parts.push([a, best.x]); a = best.x; best = null; } x1 = Math.max(x1, o.x1); });
    parts.push([a, u.x1 + 1]);
    let s = '', conf = 1; for (const [p, q] of parts) { const k = crop(img, p - (p === u.x0 ? 2 : 0), u.y0 - 1, q, u.y1 + 1), x = await read(k, 'r30'), y = await read(k, 'r50'), z = y.conf > x.conf ? y : x; s += z.s; conf = Math.min(conf, z.conf); }
    return { s, conf, doubt: true };
  }
  const max = Math.max(...W.map(x => x.conf > 0.5 ? x.s.replace(/\s/g, '').length : 0));
  const ok = W.filter(x => x.conf > 0.5 && x.s.replace(/\s/g, '').length >= max * (n >= 20 ? 0.95 : 0.88)); // 途中が抜けた結果は使わない
  const V = (ok.length ? ok : W).map(x => ({ ...x, a: [...x.s] }));
  const base = V.map(x => ({ x, d: V.reduce((q, y) => q + align(x.a, y.a).dist, 0) - x.conf })).sort((p, q) => p.d - q.d)[0].x;
  const maps = V.filter(x => x !== base).map(x => ({ m: align(base.a, x.a).map, conf: x.conf }));
  const s = base.a.map((ch, i) => { const v = { [ch]: base.conf }; maps.forEach(({ m, conf }) => { if (m[i]) v[m[i]] = (v[m[i]] || 0) + conf; }); return Object.entries(v).sort((p, q) => q[1] - p[1])[0][0]; }).join('');
  return { s, conf: base.conf, doubt: !W.every(x => same(x, W[0])) }; // 読み方が割れた行は、画面で先生に知らせる
}
// 1文字だけの画像は苦手なモデルなので、同じ文字を4つ横に並べて「ココココ」という言葉に見せて読む
const REP = 4;
function repeat(c) {
  const m = Math.max(c.w, c.h), uw = Math.round(m * 1.12), W = uw * REP, px = new Uint8Array(W * m).fill(255), ox = (uw - c.w) >> 1, oy = (m - c.h) >> 1;
  for (let k = 0; k < REP; k++) for (let y = 0; y < c.h; y++) px.set(c.px.subarray(y * c.w, (y + 1) * c.w), (y + oy) * W + k * uw + ox);
  return { px, w: W, h: m };
}
// 候補の文字を限定して1文字を読む。[[文字, 確からしさ], …] を高い順に返す
async function readOne(c, allowed) {
  // 並べて読んだ結果と、そのまま読んだ結果を合わせて決める（片方だけでは似た字を取りちがえる）
  const { d, C } = await logits(repeat(c), 'r30'), o = await logits(c, 'r30'), al = [...allowed], id = al.map(ch => chars.indexOf(ch) + 1);
  const norm = v => { const m = Math.max(...v), z = Math.log(v.reduce((q, x) => q + Math.exp(x - m), 0)) + m; return v.map(x => Math.max(-6, x - z)); };
  const p1 = norm(id.map(k => { let v = 0; for (let t = 0; t < REP; t++) v += d[t * C + k]; return v / REP; })), p2 = norm(id.map(k => o.d[k]));
  const v = norm(p1.map((x, i) => x + p2[i]));
  return al.map((ch, i) => [ch, Math.round(Math.exp(v[i]) * 1000) / 1000]).sort((x, y) => y[1] - x[1]).slice(0, 8);
}
async function readSingle(c) {
  const r = await decode(repeat(c), 'r30'), n = {}; [...r.s].forEach(ch => { n[ch] = (n[ch] || 0) + 1; });
  const b = Object.entries(n).sort((x, y) => y[1] - x[1])[0];
  return b && b[1] >= 3 && r.s.length <= REP + 2 ? { s: b[0], conf: r.conf } : null;
}

// ---------------------------------------------------------------- 画像の形の分析
function components(img, th) {
  const { w, h, px } = img, lab = new Int32Array(w * h), par = [0];
  const find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (px[i] >= th) continue;
    let l = 0;
    for (const j of [x ? i - 1 : -1, y ? i - w : -1, x && y ? i - w - 1 : -1, y && x < w - 1 ? i - w + 1 : -1]) if (j >= 0 && lab[j]) { const f = find(lab[j]); if (!l) l = f; else if (f !== l) { const a = Math.min(f, l), b = Math.max(f, l); par[b] = a; l = a; } }
    if (!l) { l = par.length; par.push(l); }
    lab[i] = l;
  }
  const m = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = lab[y * w + x]; if (!l) continue; const f = find(l); let c = m.get(f); if (!c) m.set(f, c = { x0: x, y0: y, x1: x + 1, y1: y + 1, n: 0 }); if (x < c.x0) c.x0 = x; if (x + 1 > c.x1) c.x1 = x + 1; if (y + 1 > c.y1) c.y1 = y + 1; c.n++; }
  return [...m.values()].map(c => Object.assign(c, { w: c.x1 - c.x0, h: c.y1 - c.y0, cx: (c.x0 + c.x1) / 2, cy: (c.y0 + c.y1) / 2 }));
}
const inside = (a, b, m = 0) => a.x0 >= b.x0 - m && a.x1 <= b.x1 + m && a.y0 >= b.y0 - m && a.y1 <= b.y1 + m;
const centerIn = (a, b) => a.cx >= b.x0 && a.cx <= b.x1 && a.cy >= b.y0 && a.cy <= b.y1;
const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const union = (a, b) => ({ ...a, x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const median = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0;

function shapeTests(img, th, em, comps) {
  const ink = (x, y) => x >= 0 && y >= 0 && x < img.w && y < img.h && img.px[y * img.w + x] < th;
  const t = Math.max(3, Math.round(em * 0.2));
  const side = (n, f) => { let k = 0; for (let i = 0; i < n; i++) { let hit = false; for (let d = 0; d < t && !hit; d++) hit = f(i, d); if (hit) k++; } return k / n; };
  const isRect = c => side(c.w, (i, d) => ink(c.x0 + i, c.y0 + d)) > 0.9 && side(c.w, (i, d) => ink(c.x0 + i, c.y1 - 1 - d)) > 0.9 && side(c.h, (i, d) => ink(c.x0 + d, c.y0 + i)) > 0.9 && side(c.h, (i, d) => ink(c.x1 - 1 - d, c.y0 + i)) > 0.9;
  const isAnswerBox = c => c.h > em * 1.15 && c.h < em * 2.2 && c.w > em * 1.1 && c.w < em * 4.4 && isRect(c);
  // easy: PDFの文字情報から「ここには化けた文字か画像の記号がある」と分かっている所では、条件をゆるめる
  const isRing = (c, easy) => {
    if (c.h < em * (easy ? 0.82 : 0.95) || c.h > em * (easy ? 1.8 : 1.5) || c.w < em * 0.62 || c.w > em * (easy ? 1.6 : 1.45) || c.w / c.h < 0.6 || c.w / c.h > 1.2) return false;
    if (easy && c.w > c.h * 1.03) return false; // 横長のものは「(2)」「(A)」
    // だ円の外側にあたる四隅に線があるもの（図・目・値などの漢字）は丸数字ではない
    let out = 0; for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (ink(x, y)) { const u = (x + 0.5 - c.cx) / (c.w / 2 + 0.8), v = (y + 0.5 - c.cy) / (c.h / 2 + 0.8); if (u * u + v * v > 1.12) out++; }
    if (out > c.n * (easy ? 0.08 : 0.025)) return false;
    // 輪の中に数字があること（数字の0や英字のOそのものを除く）
    let mid = 0, all = 0; for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) { const u = (x + 0.5 - c.cx) / (c.w / 2), v = (y + 0.5 - c.cy) / (c.h / 2); if (u * u + v * v < 0.42) { all++; if (ink(x, y)) mid++; } }
    if (mid < all * (easy ? 0.04 : 0.08)) return false;
    let hit = 0; const N = 40, rx = c.w / 2 - 1.5, ry = c.h / 2 - 1.5;
    for (let i = 0; i < N; i++) {
      const a = i / N * 2 * Math.PI; let ok = false;
      for (let d = -1; d <= 2.5 && !ok; d += 0.5) ok = ink(Math.round(c.cx - 0.5 + (rx - d) * Math.cos(a)), Math.round(c.cy - 0.5 + (ry - d) * Math.sin(a)));
      if (ok) hit++;
    }
    return hit >= N * (easy ? 0.88 : 0.98);
  };
  return { isRect, isAnswerBox, isRing };
}

// かたまり1つだけの記号を、形と高さから判定する
function signOf(c, cy, em) {
  if (c.w < em * 0.42 && c.h < em * 0.42) return Math.abs(c.cy - cy) < em * 0.22 ? '・' : c.cy > cy ? '，' : null;
  if (c.w > em * 0.5 && c.w < em * 1.2 && c.h > em * 0.1 && c.h < em * 0.5) return '～';
  return null;
}

// ---------------------------------------------------------------- 1ページの読み取り
// 戻り値: { w, h, em, items: [{ type:'row', x0,x1,y0,y1, tokens } | { type:'fig', x0,x1,y0,y1, labels }] }（上から順）
// table: true のときは正解表として読む（表を画像にせず、すべてのマスを文字として読む）
// emHint: それまでのページから分かった本文の文字の大きさ。図の多いページで大きさを見誤らないために使う
async function readPage(img, { table = false, emHint = 0, chars = [], memo = {} } = {}) {
  const dets = await detect(img), lines = dets.filter(d => (d.cls === 'line' || d.cls === 'caption') && d.score > 0.4);
  const TH = 160, comps = components(img, TH).filter(c => c.n >= 6);
  const horiz = lines.filter(l => l.x1 - l.x0 > (l.y1 - l.y0) * 2);
  // 1文字の大きさ: 正方形に近い（漢字とみられる）かたまりの大きさから決め、足りなければ検出した行の高さを使う
  const hs = horiz.map(l => l.y1 - l.y0).sort((a, b) => a - b), sq0 = comps.filter(c => c.h > 14 && c.h < 60 && c.w > 14 && c.w < 60 && c.w / c.h > 0.75 && c.w / c.h < 1.35), size = a => a.map(c => Math.max(c.w, c.h)).sort((a, b) => a - b);
  // 図やグラフの中の小さな文字に引きずられないよう、本文とみられる長い行の文字を優先する
  const body = horiz.filter(l => l.x1 - l.x0 > img.w * 0.35), sqb = size(sq0.filter(c => body.some(l => c.cx > l.x0 && c.cx < l.x1 && c.cy > l.y0 && c.cy < l.y1))), sq = sqb.length >= 30 ? sqb : size(sq0);
  const own = sq.length >= 12 ? sq[Math.floor(sq.length * 0.6)] * 1.04 : hs[Math.floor(hs.length * 0.3)] || 28, em = emHint && Math.abs(own / emHint - 1) > 0.05 && Math.abs(own / emHint - 1) < 0.3 ? emHint : own;
  const tall = lines.filter(l => l.y1 - l.y0 > (l.x1 - l.x0) * 2);
  if (tall.reduce((q, l) => q + l.y1 - l.y0, 0) > horiz.reduce((q, l) => q + l.x1 - l.x0, 0)) return readByLines(img, lines, em); // 縦書きの紙面
  const T = shapeTests(img, TH, em, comps);
  // 「アイウ」のように、解答記号の四角がくっついて並んでいるものは1マスずつに分ける
  comps.filter(c => c.h > em * 1.1 && c.h < em * 2.2 && c.w > em * 1.6 && c.w < em * 10 && T.isRect(c)).forEach(c => {
    const xs = []; for (let x = c.x0; x < c.x1; x++) { let n = 0; for (let y = c.y0; y < c.y1; y++) if (img.px[y * img.w + x] < TH) n++; if (n > c.h * 0.92) { const l = xs[xs.length - 1]; if (l && x - l[1] < 3) l[1] = x; else xs.push([x, x]); } }
    if (xs.length < 3 || xs.slice(1).some((x, i) => x[0] - xs[i][1] < em * 0.8)) return;
    comps.splice(comps.indexOf(c), 1);
    xs.slice(1).forEach((x, i) => { const p = { x0: xs[i][0], x1: x[1] + 1, y0: c.y0, y1: c.y1, n: c.n, cell: true }; comps.push(Object.assign(p, { w: p.x1 - p.x0, h: c.h, cx: (p.x0 + p.x1) / 2, cy: c.cy })); });
  });
  const boxes = comps.filter(c => c.cell || T.isAnswerBox(c));
  const plainAt = c => chars.some(k => !k[5] && !/[○◯⓪①-⑳ⓐ-ⓙ]/.test(k[4]) && (k[0] + k[1]) / 2 > c.x0 - em * 0.4 && (k[0] + k[1]) / 2 < c.x1 + em * 0.4 && k[2] > c.y0 && k[2] < c.y1);
  const ringAt = c => chars.some(k => (k[5] || /[○◯⓪①-⑳ⓐ-ⓙ]/.test(k[4])) && (k[0] + k[1]) / 2 > c.x0 && (k[0] + k[1]) / 2 < c.x1 && k[2] > c.y0 && k[2] < c.y1);
  const rings = comps.filter(c => (!chars.length || ringAt(c) || !plainAt(c)) && T.isRing(c, chars.length > 0) && !boxes.some(b => inside(c, b))).filter((c, i, all) => !all.some(o => o !== c && inside(c, o))); // ⓪の中の「0」を二重に数えない
  // 化けた文字は「同じ書体の同じ記号なら同じ形」なので、一度はっきり読めたらその結果を使い回す
  const oddIn = c => { const o = chars.filter(k => k[5] && (k[0] + k[1]) / 2 > c.x0 && (k[0] + k[1]) / 2 < c.x1 && k[2] > c.y0 && k[2] < c.y1); return o.length === 1 ? o[0][5] + o[0][4] : ''; };
  for (const c of rings) {
    const key = oddIn(c); if (key && memo['○' + key]) { c.cand = memo['○' + key]; continue; }
    const mx = c.w * 0.2, my = c.h * 0.17;
    c.cand = (await readOne(crop(img, ...tight(img, TH, c.x0 + mx, c.y0 + my, c.x1 - mx, c.y1 - my)), '0123456789abcdefg')).map(([s, p]) => [/\d/.test(s) ? CIRC[s] : LET[s.charCodeAt(0) - 97], p]);
    if (key && c.cand[0][1] > 0.9) memo['○' + key] = c.cand;
  }
  const big = comps.filter(c => (c.w > em * 5 || c.h > em * 3) && !boxes.includes(c) && c.n > em);
  // 紙の端の影や折り目は除く
  const edge = c => c.x0 < img.w * 0.05 || c.x1 > img.w * 0.95 || c.y0 < img.h * 0.03 || c.y1 > img.h * 0.97 || ((c.w < em * 0.4 || c.h < em * 0.4) && (c.x1 < img.w * 0.12 || c.y1 < img.h * 0.09));
  const outside = c => edge(c) && !horiz.some(l => c.cx > l.x0 - em * 0.3 && c.cx < l.x1 + em * 0.3 && c.cy > l.y0 && c.cy < l.y1); // 余白のないPDFの、端まで届く行は残す
  const frames = big.filter(c => !edge(c) && c.h > em * 0.5);

  // 図・表・グラフの範囲
  let figs = dets.filter(d => d.cls === 'fig' && d.score > 0.35).map(({ x0, y0, x1, y1, score }) => ({ x0, y0, x1, y1, score }));
  // 黒地に白抜きの図など、塗りつぶしに近い大きなかたまりも図とみなす
  frames.filter(c => c.h > em * 1.6 && c.w > em * 3 && c.n > c.w * c.h * 0.4 && !figs.some(f => overlap(c, f) > 0.3 * c.w * c.h)).forEach(c => figs.push({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }));
  frames.filter(c => c.h > em * 2.4 && c.w > em * 5 && !figs.some(f => overlap(c, f) > 0.3 * c.w * c.h)).forEach(c => figs.push({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, frame: true }));
  for (let i = 0; i < figs.length; i++) for (let j = i + 1; j < figs.length; j++) if (overlap(figs[i], figs[j]) > 0.15 * Math.min((figs[i].x1 - figs[i].x0) * (figs[i].y1 - figs[i].y0), (figs[j].x1 - figs[j].x0) * (figs[j].y1 - figs[j].y0))) { figs[i] = { ...union(figs[i], figs[j]), frame: figs[i].frame && figs[j].frame }; figs.splice(j, 1); i = -1; break; }

  const small = comps.filter(c => !big.includes(c) && !boxes.includes(c) && !rings.includes(c) && !boxes.some(b => inside(c, b)) && !rings.some(r => inside(c, r)) && !outside(c) && !(c.h < em * 0.3 && c.w > em * 2.5));
  const makeRows = list => {
    const rows = [], main = list.filter(c => c.h >= em * 0.55 || c.kind).sort((a, b) => a.cy - b.cy);
    main.forEach(c => { const r = rows.find(r => Math.abs(r.cy - c.cy) < em * 0.5); if (r) { r.c.push(c); r.cy += (c.cy - r.cy) / r.c.length; } else rows.push({ cy: c.cy, c: [c] }); });
    rows.forEach(r => { r.x0 = Math.min(...r.c.map(c => c.x0)); r.x1 = Math.max(...r.c.map(c => c.x1)); });
    // 「品」「完」「こ」のように字画が離れた文字の部品は、近い行へ端から順に足していく
    let rest = list.filter(c => !main.includes(c)), moved = true;
    while (moved) {
      moved = false;
      rest = rest.filter(c => {
        const r = rows.filter(r => Math.abs(r.cy - c.cy) < em * 0.75 && c.x1 > r.x0 - em * 1.5 && c.x0 < r.x1 + em * 1.5).sort((a, b) => Math.abs(a.cy - c.cy) - Math.abs(b.cy - c.cy))[0];
        if (!r) return true;
        r.c.push(c); r.x0 = Math.min(r.x0, c.x0); r.x1 = Math.max(r.x1, c.x1); moved = true; return false;
      });
    }
    rows.forEach(r => { r.c.sort((a, b) => a.x0 - b.x0); r.x0 = r.c[0].x0; r.x1 = Math.max(...r.c.map(c => c.x1)); });
    return rows.filter(r => r.c.some(c => c.kind) || r.c.length > 1 || r.c[0].w > em * 0.6).sort((a, b) => a.cy - b.cy);
  };
  const marks = [...boxes.map(c => Object.assign(c, { kind: 'box' })), ...rings.map(c => Object.assign(c, { kind: 'ring' }))].filter(c => !outside(c));

  // 縦横に罫線の入った表か（解答群の囲みは縦線が左右の2本だけ）
  const grid = f => {
    const x0 = Math.round(f.x0), x1 = Math.round(f.x1), y0 = Math.round(f.y0), y1 = Math.round(f.y1); let v = 0, last = -9;
    for (let x = x0; x < x1; x++) { let n = 0; for (let y = y0; y < y1; y += 2) if (img.px[y * img.w + x] < TH) n++; if (n > (y1 - y0) / 2 * 0.6) { if (x - last > em * 0.4) v++; last = x; } }
    return v >= 3;
  };
  // 「図」と判定された範囲のうち、解答群や選択肢の並びは文字として読む
  if (table) figs = [];
  figs = figs.filter(f => {
    if (f.y1 - f.y0 < em * 1.6) return false;
    const rs = makeRows([...small, ...marks].filter(c => centerIn(c, f)));
    if (!rs.length) return !f.frame;
    const ringRows = rs.filter(r => r.c[0].kind === 'ring').length, headed = rs[0].c.some(c => c.kind === 'box') && rs.slice(1).some(r => r.c[0].kind === 'ring' || rs[0].c.length < 16 && r.c.some(c => c.kind === 'ring'));
    // 線や図形がなく、紙面の幅いっぱいの行があるものは、ふつうの文章
    if (!big.some(c => overlap(c, f) > 0.3 * c.w * c.h) && rs.some(r => r.x1 - r.x0 > img.w * 0.45)) return false;
    const rg = rs.reduce((n, r) => n + r.c.filter(c => c.kind === 'ring').length, 0); f.rings = rg;
    // 番号だけが並び、すぐ右に文字がない選択肢（分数や図の選択肢）は、文字にすると崩れるので画像にする
    const bare = rs.reduce((n, r) => n + r.c.filter((c, i) => c.kind === 'ring' && !(k => k && k.kind !== 'ring' && k.x0 - c.x1 < em * 5)(r.c.slice(i + 1).find(k => k.kind || k.h > em * 0.3))).length, 0);
    if (rg > 2 && bare > rg * 0.5) return true;
    // 1行に1つずつ番号と文が並ぶ表は文字として読む。それ以外の罫線入りの表は画像にする
    if (grid(f) && !headed) return !(rg > 2 && ringRows === rg && ringRows >= rs.length * 0.6);
    // 選択肢そのものが図のとき（図を並べた解答群）は、まるごと画像にする
    if (frames.filter(c => centerIn(c, f) && c.h > em * 2 && c.w < (f.x1 - f.x0) * 0.6).length >= 3) return true;
    if (headed || ringRows >= rs.length * 0.5) return false;
    if (f.frame) return rs.length >= 3; // 1〜2行だけの囲みは引用文なので文字として読む
    return true;
  });
  // 図の枠からはみ出した線や文字も含める
  figs.forEach(f => { for (let k = 0; k < 2; k++) frames.filter(c => overlap(c, f) > 0.3 * c.w * c.h).forEach(c => Object.assign(f, union(f, c))); });
  const inFig = c => figs.some(f => centerIn(c, f));

  const kanaIn = b => { const s = chars.filter(c => (c[0] + c[1]) / 2 > b.x0 && (c[0] + c[1]) / 2 < b.x1 && c[2] > b.y0 && c[2] < b.y1); return s.length === 1 && !s[0][5] ? s[0][4] : ''; };
  const textIn = b => chars.some(c => (c[0] + c[1]) / 2 > b.x0 && (c[0] + c[1]) / 2 < b.x1 && c[2] > b.y0 && c[2] < b.y1);
  const known = u => chars.some(c => Math.min(c[1], u.x1) - Math.max(c[0], u.x0) > em * 0.08 && Math.abs(c[2] - (u.y0 + u.y1) / 2) < em * 0.8);
  const items = [];
  const jobs = [];
  makeRows([...small, ...marks].filter(c => !inFig(c))).forEach(r => {
    const runs = []; let run = null;
    r.c.forEach(c => {
      if (c.kind) { runs.push({ mark: c, x0: c.x0, x1: c.x1 }); run = null; return; }
      const gap = run ? c.x0 - run.x1 : 0;
      // 行頭の「問1」「a」「(1)」のあとの空白は意味があるので区切る
      const head = run && runs.length === 1 && run.x1 - run.x0 < em * 3.6 && gap > em * 0.6;
      if (!run || gap > em * (table ? 0.9 : 1.9) || head) { run = { x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, cs: [c] }; runs.push(run); } else { run.cs.push(c); run.x1 = Math.max(run.x1, c.x1); run.y0 = Math.min(run.y0, c.y0); run.y1 = Math.max(run.y1, c.y1); }
    });
    const it = { type: 'row', x0: r.x0, x1: r.x1, y0: Math.min(...r.c.map(c => c.y0)), y1: Math.max(...r.c.map(c => c.y1)), tokens: [] };
    runs.forEach((u, i) => {
      const gap = i ? (u.x0 - runs[i - 1].x1) / em : 0, tk = { gap: Math.round(gap * 10) / 10, x0: Math.round(u.x0), x1: Math.round(u.x1) }; it.tokens.push(tk);
      if (u.mark && u.mark.kind === 'box') { tk.t = 'box'; const c = u.mark, k = kanaIn(c), m = Math.max(4, em * 0.2); if (chars.length && !textIn(c)) { tk.t = 'text'; tk.s = '□'; tk.conf = 1; } else if (k && !KANA.includes(k)) { tk.t = 'text'; tk.s = `［${k}］`; tk.conf = 1; } else if (k) tk.c = [[k, 1]]; else jobs.push(async () => { tk.c = await readOne(crop(img, ...tight(img, TH, c.x0 + m, c.y0 + m, c.x1 - m, c.y1 - m)), KANA); }); }
      else if (u.mark) { tk.t = 'ring'; tk.c = u.mark.cand; }
      else if (!known(u) && !i && u.cs.length === 1 && u.x1 - u.x0 < em * 0.45 && u.y1 - u.y0 < em * 0.45 && runs.length > 1) { tk.t = 'text'; tk.s = '・'; tk.conf = 1; } // 箇条書きの点
      else if (!known(u) && u.cs.length === 1 && (runs[i - 1] || {}).mark && signOf(u.cs[0], r.cy, em)) { tk.t = 'text'; tk.s = signOf(u.cs[0], r.cy, em); tk.conf = 1; } // 記号のすぐあとの「・」「～」「，」
      else { tk.t = 'text'; jobs.push(async () => { let x = chars.length && await readWithText(img, u, em, chars, memo); const pv = runs[i - 1], fromPdf = !!x; if (!x) x = await readText(img, u, em);
        if (!fromPdf && pv && pv.mark && pv.mark.kind === 'ring' && u.x1 - u.x0 >= em * 1.3 && u.x1 - u.x0 < em * 5) { // 「い」1文字だけなどは、前の丸数字ごと読むほうが正確
          const y = await decode(crop(img, pv.x0 - 1, Math.min(u.y0, pv.mark.y0) - 1, u.x1 + 2, Math.max(u.y1, pv.mark.y1) + 1), 'r30'), z = y.s.replace(/^[◎○⓪①-⑳0O〇@®©]\s*/, '');
          if (z !== y.s && z && y.conf > x.conf) x = { s: z, conf: y.conf, doubt: x.doubt };
        } tk.s = x.s; tk.conf = Math.round(x.conf * 100) / 100; if (x.doubt) tk.doubt = true; }); }
    });
    items.push(it);
  });
  for (const f of figs) {
    const labels = []; marks.filter(c => c.kind === 'box' && centerIn(c, f)).sort((a, b) => a.cy - b.cy || a.cx - b.cx).forEach(c => { const tk = {}, k = kanaIn(c); if (k && !KANA.includes(k) || chars.length && !textIn(c)) return; labels.push(tk); if (k) { tk.c = [[k, 1]]; return; } const m = Math.max(4, em * 0.2); jobs.push(async () => { tk.c = await readOne(crop(img, ...tight(img, TH, c.x0 + m, c.y0 + m, c.x1 - m, c.y1 - m)), KANA); }); });
    items.push({ type: 'fig', x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1, labels, rings: f.rings || 0 });
  }
  for (const j of jobs) await j();
  return { w: img.w, h: img.h, em, items: items.sort((a, b) => a.y0 - b.y0) };
}
// 余白を落として、文字のある範囲だけにする
function tight(img, th, x0, y0, x1, y1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  let a = x1, b = x0, c = y1, d = y0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (img.px[y * img.w + x] < th) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; }
  return b < a ? [x0, y0, x1, y1] : [a - 2, c - 2, b + 3, d + 3];
}
async function readByLines(img, lines, em) {
  const keep = []; lines.sort((a, b) => b.score - a.score).forEach(l => { if (!keep.some(k => overlap(k, l) > 0.5 * Math.min((k.x1 - k.x0) * (k.y1 - k.y0), (l.x1 - l.x0) * (l.y1 - l.y0)))) keep.push(l); });
  keep.sort((a, b) => b.x1 - a.x1);
  const items = []; for (const l of keep) { const c = crop(img, l.x0, l.y0, l.x1, l.y1), L = Math.max(c.w, c.h) / Math.min(c.w, c.h), r = await decode(c, L < 26 ? 'r30' : L < 46 ? 'r50' : 'r100'); items.push({ type: 'row', x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, tokens: [{ t: 'text', gap: 0, s: r.s, conf: r.conf }] }); }
  return { w: img.w, h: img.h, em, vertical: true, items };
}
const api = { init, readPage };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OcrEngine = api;
})(typeof self !== 'undefined' ? self : this);
