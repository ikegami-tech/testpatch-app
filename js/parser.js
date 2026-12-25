/* ファイル読込（Word / Excel / PDF / テキスト）と文字の読み取り */
// 大きな部品は、使うときに初めて読み込む（最初の表示を速くするため）
const libs = {};
const lib = name => libs[name] = libs[name] || new Promise((ok, ng) => { const s = document.createElement('script'); s.src = `vendor/${name}.js`; s.onload = ok; s.onerror = () => { delete libs[name]; ng(new Error('部品を読み込めませんでした。インターネットの接続を確認して、ページを開き直してください。')); }; document.head.appendChild(s); });
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function pdfLib() { await Promise.all([lib('pdf'), lib('pdf.data')]); pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.js', location.href).href; }
class CMaps { async fetch({ name }) { if (!PDF_DATA.cmaps[name]) throw new Error('CMap: ' + name); return { cMapData: unb64(PDF_DATA.cmaps[name]), compressionType: pdfjsLib.CMapCompressionType.BINARY }; } }
class Fonts { async fetch({ filename }) { if (!PDF_DATA.fonts[filename]) throw new Error('Font: ' + filename); return unb64(PDF_DATA.fonts[filename]); } }

async function openPdf(file) {
  await pdfLib();
  try {
    return await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), CMapReaderFactory: CMaps, StandardFontDataFactory: Fonts, useWorkerFetch: false, isEvalSupported: false }).promise;
  } catch (e) {
    throw new Error(e && e.name === 'PasswordException' ? 'パスワード付きのPDFは読み込めません。' : 'PDFを読み込めませんでした。ファイルが壊れていないか確認してください。');
  }
}
// 文字の位置から行を組み立てる（同じ高さの文字を左から並べ、離れていれば空白を入れる）
function pageLines(items) {
  const lines = [];
  items.filter(i => i.str && i.str.trim()).forEach(i => {
    const x = i.transform[4], y = i.transform[5], h = Math.abs(i.transform[3]) || i.height || 10;
    let l = lines.find(a => Math.abs(a.y - y) < Math.max(a.h, h) * 0.45);
    if (!l) { l = { y, h, parts: [] }; lines.push(l); }
    if (h > l.h) { l.h = h; l.y = y; }
    // PDFによっては「一」「入」などが見た目の同じ別の文字（部首用の文字）で入っているので直す
    l.parts.push({ x, w: i.width, h, s: i.str.replace(/[\u2F00-\u2FDF]/g, c => c.normalize('NFKC')) });
  });
  const out = lines.sort((a, b) => b.y - a.y).map(l => {
    let t = '', end = null;
    l.parts.sort((a, b) => a.x - b.x).forEach(p => { if (end !== null && p.x - end > p.h * 0.35) t += p.x - end > p.h * 1.5 ? '   ' : ' '; t += p.s; end = p.x + p.w; });
    return { t, end, h: l.h };
  });
  // 右端まで届いて折り返した行は、次の行とつなぐ（見出し・選択肢・解答群の行は除く）
  const right = Math.max(0, ...out.map(l => l.end)), joined = [];
  let wrap = false;
  out.forEach(l => {
    const head = /^\s*(?:問\s*[0-9０-９]|第\s*[0-9０-９]+\s*問|[⓪①-⑳]|[ア-ン](?:\s*[・，、〜～]\s*[ア-ン])*\s*の解答群)/.test(l.t);
    if (wrap && !head) joined[joined.length - 1] += l.t; else joined.push(l.t);
    wrap = l.end > right - l.h * 1.6 && l.t.replace(/\s/g, '').length >= 25;
  });
  return joined;
}
async function renderPage(pdf, n, scale) {
  const page = await pdf.getPage(n), vp = page.getViewport({ scale: scale || 2 }), c = document.createElement('canvas');
  c.width = vp.width; c.height = vp.height;
  await page.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: vp }).promise;
  return c;
}

// ---------------------------------------------------------------- 文字の読み取り（ブラウザの中で動く）
let ocrWorker = null, ocrSeq = 0, ocrIdle = null, ocrLoading = null; const ocrWait = new Map();
function ocrPage(job) {
  clearTimeout(ocrIdle);
  if (!ocrWorker) {
    try { ocrWorker = new Worker('js/ocr-worker.js'); } catch (e) { return Promise.reject(new Error('この開き方では、スキャンしたPDFの文字を読み取れません。公開されているURLから開いてください。')); }
    const end = msg => { if (ocrWorker) ocrWorker.terminate(); ocrWorker = null; ocrWait.forEach(p => p.ng(new Error(msg))); ocrWait.clear(); };
    ocrWorker.onerror = () => end('文字の読み取りが途中で止まりました。メモリが足りない可能性があります。ほかのタブを閉じてもう一度試してください。');
    ocrWorker.onmessage = ({ data: d }) => {
      if (d.loading !== undefined) { if (ocrLoading) ocrLoading(d.loading); return; }
      const p = ocrWait.get(d.id); ocrWait.delete(d.id); if (!ocrWait.size) ocrIdle = setTimeout(() => { if (ocrWorker) ocrWorker.terminate(); ocrWorker = null; }, 180000); // 使わないときはメモリを返す
      if (p) d.error ? p.ng(new Error(d.error)) : p.ok(d.r);
    };
  }
  return new Promise((ok, ng) => { const id = ++ocrSeq; ocrWait.set(id, { ok, ng }); ocrWorker.postMessage({ id, ...job }, [job.px.buffer]); });
}
// 文字や線がデータで入っているPDF（vector）は、そのままの大きさで描けばきれいなので縮めない。スキャン画像は
// 3倍の大きさで描いてから9画素ずつ平均して縮める（細い線がつぶれず、読み取りが正確になる）。戻り値は {canvas, gray}
async function renderForOcr(pdf, n, vector) {
  const K = vector ? 1 : 3, vp = (await pdf.getPage(n)).getViewport({ scale: 1 }), big = await renderPage(pdf, n, OCR_SIDE * K / Math.max(vp.width, vp.height));
  const W = big.width, w = Math.floor(W / K), h = Math.floor(big.height / K), gray = new Uint8Array(w * h), g0 = big.getContext('2d');
  for (let top = 0; top < h; top += 200) { // メモリを使いすぎないよう、200行ずつ処理する
    const rows = Math.min(200, h - top), d = g0.getImageData(0, top * K, W, rows * K).data;
    for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let v = 0; v < K; v++) for (let u = 0; u < K; u++) { const i = ((y * K + v) * W + x * K + u) * 4; s += d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29; }
      gray[(top + y) * w + x] = Math.round(s / 256 / K / K);
    }
  }
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, w * K, h * K, 0, 0, w, h); big.width = big.height = 0;
  return { canvas, gray };
}
function ocrProgress(title) {
  $('modal-pdf-ocr').classList.add('show');
  $('ocr-progress-title').textContent = title;
  const st = { abort: false, t0: Date.now() };
  $('btn-ocr-abort').onclick = () => { st.abort = true; $('ocr-progress-desc').textContent = '中断しています…'; };
  st.set = (n, total) => {
    const p = Math.round(n / total * 100) + '%', left = n ? Math.round((Date.now() - st.t0) / n * (total - n) / 1000) : 0;
    $('ocr-progress-fill').style.width = p; $('ocr-progress-percent').textContent = p;
    if (!st.abort) $('ocr-progress-desc').textContent = `${Math.min(n + 1, total)} / ${total}ページ目を読み取り中${n ? `（残り約${left >= 60 ? Math.ceil(left / 60) + '分' : left + '秒'}）` : '（最初の1ページは準備に少し時間がかかります）'}`;
  };
  ocrLoading = p => { if (!st.abort) $('ocr-progress-desc').textContent = p < 100 ? `文字を読み取る部品を受け取っています… ${p}%（最初の1回だけ・約157MB）` : '読み取りを始めました…'; };
  st.close = () => { ocrLoading = null; $('modal-pdf-ocr').classList.remove('show'); };
  return st;
}
const OCR_SIDE = 2339; // 長い辺の画素数（A4を200dpiで読むのと同じ）
async function ocrPdf(pdf, table, vector) {
  const st = ocrProgress(table ? '正解表を読み取っています' : '問題を読み取っています'), doc = C.uid(), pages = [], images = {}, ems = [];
  try {
    st.set(0, pdf.numPages);
    for (let n = 1; n <= pdf.numPages; n++) {
      if (st.abort) return { cancelled: true };
      const { canvas: c, gray } = await renderForOcr(pdf, n, vector);
      let chars = [];
      if (vector) { const pg = await pdf.getPage(n), h = pg.getViewport({ scale: 1 }).height; chars = C.pdfChars((await pg.getTextContent()).items, c.height / h, h); }
      const r = await ocrPage({ w: c.width, h: c.height, px: gray, doc, table, chars, em: ems.length > 2 ? ems.slice().sort((a, b) => a - b)[ems.length >> 1] : 0 });
      pages.push({ ...r, page: n }); if (r.items.length > 6) ems.push(r.em); images[n] = c.toDataURL('image/jpeg', 0.88); c.width = c.height = 0; (await pdf.getPage(n)).cleanup(); // 使い終わった画像はすぐ手放す（続けて何百ページも読むため）
      st.set(n, pdf.numPages);
    }
    if (st.abort) return { cancelled: true };
  } finally { st.close(); }
  if (table) return { text: pages.map(p => p.items.filter(i => i.type === 'row').map(r => r.tokens.map(t => t.t === 'text' ? t.s : t.c[0][0]).join(' ')).join('\n')).join('\n'), items: pages.map(C.ocrToItems), images, ocr: true };
  const a = C.assembleOcr(pages), figs = {}; let shown = 0, src = null;
  for (const f of a.figs) {
    if (shown !== f.page) { if (src) src.close(); src = await createImageBitmap(await (await fetch(images[f.page])).blob()); shown = f.page; }
    const x = Math.max(0, Math.round(f.x0)), y = Math.max(0, Math.round(f.y0)), w = Math.min(src.width - x, Math.round(f.x1 - f.x0)), h = Math.min(src.height - y, Math.round(f.y1 - f.y0));
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h); figs[f.id] = c;
  }
  if (src) src.close();
  return { text: a.text, images, figs, doubts: a.doubts, warnings: a.warnings, ocr: true, precise: true };
}
// 問題に割り当てられた図を縦に並べて、1枚の画像にする
function placeFigures(questions, figs) {
  questions.forEach(q => {
    const list = (q.figs || []).map(id => figs[id]).filter(Boolean); delete q.figs;
    if (!list.length) return;
    const gap = 24, w = Math.max(...list.map(c => c.width)), h = list.reduce((s, c) => s + c.height, 0) + gap * (list.length - 1), o = document.createElement('canvas');
    o.width = w; o.height = h; const g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    let y = 0; list.forEach(c => { g.drawImage(c, Math.round((w - c.width) / 2), y); y += c.height + gap; });
    q.image = o.toDataURL('image/jpeg', 0.85); o.width = o.height = 0; q.imageVisible = true; q.imageKind = 'figure'; q.imageSize = w > 700 ? 'large' : 'medium';
  });
}
// 読み取った文章を問題に組み立てる（取り込み画面と編集画面で共通）
function buildQuestions(r) {
  const qs = C.parseRawText(r.text);
  if (r.precise) { placeFigures(qs, r.figs); Object.values(r.figs).forEach(c => { c.width = c.height = 0; }); C.attachDoubts(qs, r.doubts); } else attachPageImages(qs, r.images || {});
  return qs;
}

// PDF → { text, images:{ページ:JPEG}, cancelled, … }
async function extractPdf(file, isQuestion) {
  const pdf = await openPdf(file);
  try { return await extractFrom(pdf, isQuestion); } finally { pdf.destroy(); }
}
async function extractFrom(pdf, isQuestion) {
  const pages = [], items = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const its = (await (await pdf.getPage(n)).getTextContent()).items;
    pages.push(pageLines(its).join('\n'));
    items.push(its.filter(i => i.str && i.str.trim()).map(i => ({ x: i.transform[4], y: -i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 10, s: i.str })));
  }
  const all = pages.join('\n'), chars = all.replace(/\s/g, '').length, scanned = chars < 15 || chars / pdf.numPages < 12;
  // 文字情報があっても、共通テストの問題は丸数字が抜けたり化けたりするので、画像から読み直すほうが正確
  const exam = isQuestion && (/解\s*答\s*群/.test(all) && (!/[⓪①]/.test(all) || /解答記号|マークせよ|共通テスト|センター/.test(all)));
  if (scanned || exam) return ocrPdf(pdf, !isQuestion, !scanned);
  const images = {};
  if (isQuestion) for (let n = 1; n <= pdf.numPages; n++) { showToast(`ページ画像を作成中… ${n}/${pdf.numPages}`); images[n] = (await renderPage(pdf, n, 1.8)).toDataURL('image/jpeg', 0.8); }
  return { text: pages.map((t, i) => `===PAGE:${i + 1}===\n${t}`).join('\n'), images, items };
}

// 図表に触れている問題へ、元ページの画像を付ける
function attachPageImages(questions, images) {
  questions.forEach(q => { if (q.pageNum && images[q.pageNum] && (q.groups.some(g => g.uncertain || !g.labels.length) || /[図表]\s*[0-9０-９]|次の[図表]|下の[図表]/.test(q.text + q.lead))) { q.image = images[q.pageNum]; q.imageVisible = true; q.imageKind = 'page'; q.imageSize = 'large'; } });
}

async function importFile(file) {
  if (!confirmDiscard()) return;
  const ext = file.name.toLowerCase().split('.').pop(); let qs, note = '';
  Object.keys(pageImages).forEach(k => delete pageImages[k]);
  if (ext === 'docx') { await lib('mammoth'); qs = C.parseRawText((await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() }).catch(() => { throw new Error('Wordファイルを読み込めませんでした。'); })).value.replace(/\n\n/g, '\n')); }
  else if (ext === 'xlsx' || ext === 'csv') {
    await lib('xlsx'); let wb;
    if (ext === 'csv') { // Excelが保存するCSVはShift_JISのことが多い
      const buf = await file.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('shift_jis').decode(buf); }
      wb = XLSX.read(t, { type: 'string', raw: true });
    } else { try { wb = XLSX.read(await file.arrayBuffer()); } catch (e) { throw new Error('Excelファイルを読み込めませんでした。'); } }
    qs = C.parseRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false }));
  } else if (ext === 'pdf') {
    const r = await extractPdf(file, true); if (r.cancelled) return;
    Object.assign(pageImages, r.images); qs = buildQuestions(r);
    if (r.ocr) note = '。「読み取りに迷った箇所」を中心に、元のPDFと見比べてください';
    if ((r.warnings || []).length) alert(r.warnings.join('\n'));
  } else if (ext === 'txt' || ext === 'md') {
    const buf = await file.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('shift_jis').decode(buf); }
    qs = C.parseRawText(t);
  } else throw new Error('対応していない形式です。Word（.docx）、Excel（.xlsx / .csv）、PDF、テキストを使ってください。');
  if (!qs.length) throw new Error('問題を見つけられませんでした。「問1」のような番号があるか確認してください。');
  setExam({ title: file.name.replace(/\.[^.]+$/, ''), date: `${C.eraYear(C.fiscalYear())}年度`, questions: qs });
  showToast(`${qs.length}問を読み込みました${note}`, 6000);
}
document.addEventListener('DOMContentLoaded', () => setupDrop('file-drop-zone', 'file-input', importFile));
