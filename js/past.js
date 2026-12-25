/* 過去問：1問ずつの一覧、公式PDFの取り込み、試験ごとの管理 */
let pastList = [], pastQs = [], pd = null, pastShown = 40; // pd: 手動で取り込んでいる試験

// ---------------------------------------------------------------- 1問ずつの一覧
async function loadPast() {
  [pastList, pastQs] = await Promise.all([api('/past-exams'), api('/past-questions')]);
  const keep = $('pf-exam').value; $('pf-exam').innerHTML = '<option value="">すべての試験</option>' + pastList.filter(e => e.questionCount || e.outlineCount).map(e => `<option value="${e.id}">${escapeHtml(e.title)}</option>`).join(''); $('pf-exam').value = keep; if ($('pf-exam').selectedIndex < 0) $('pf-exam').value = '';
  const wait = pastList.filter(e => (TP_DATA.recipes || {})[e.catalogKey] && !e.questionCount), have = pastList.filter(e => (TP_DATA.recipes || {})[e.catalogKey] && e.questionCount).length;
  $('past-setup').hidden = !wait.length; $('past-setup-state').textContent = have ? `${have}試験は入っています。残り${wait.length}試験` : `${wait.length}試験`;
  renderPastQs(); renderPastExams();
}
function filteredPast() {
  const ex = $('pf-exam').value, tp = $('pf-topic').value, lv = Number($('pf-level').value), w = C.nfkc($('pf-word').value).trim().toLowerCase();
  return pastQs.filter(q => (!ex || q.pageExamId === ex) && (!tp || q.topic === tp) && (!lv || q.level === lv) && (!w || C.nfkc([q.lead, q.text, ...q.groups.flatMap(g => g.options), ...((q.keys || {}).terms || [])].join('\n')).toLowerCase().includes(w)));
}
const examOf = id => pastList.find(e => e.id === id) || {};
const pdfLinks = e => [[e.questionPdf || e.questionUrl, '問題PDF'], [e.answerPdf || e.answerUrl, '正解PDF']].filter(x => x[0]).map(([u, t]) => `<a href="${escapeHtml(u)}" target="_blank" rel="noopener">${t}</a>`).join(' ・ ');
function renderPastQs() {
  const list = filteredPast(); $('pq-count').textContent = `${list.length}問`;
  $('pq-list').innerHTML = list.slice(0, pastShown).map(q => `<div class="pq" data-id="${escapeHtml(q.id)}"><div class="pq-main"><div class="row wrap"><b class="small">${escapeHtml(q.source)}</b><span class="tag">${escapeHtml(q.topic || '—')}</span><span class="tag">${C.LEVELS[q.level]}</span><span class="small muted">${q.points}点</span>${q.image ? '<span class="tag blue">図</span>' : ''}</div>
    <div class="small pq-text">${q.outline ? `<span class="muted">${q.keys && q.keys.terms.length ? `出てくる用語：${escapeHtml(q.keys.terms.slice(0, 5).join('、'))}` : '問題文は公式PDFで確認できます'}</span>` : shortText(q, 130)}</div></div>
    <div class="pq-act"><button class="btn btn-outline btn-sm" data-act="show">${q.outline ? '正解を見る' : '全文を見る'}</button><button class="btn btn-primary btn-sm" data-act="sim">これをもとに作る</button>${q.outline ? '' : '<button class="btn btn-outline btn-sm" data-act="add">そのまま使う</button>'}</div></div><div class="pq-full" data-full="${escapeHtml(q.id)}" hidden></div>`).join('')
    + (list.length > pastShown ? `<div class="center mt"><button class="btn btn-outline" data-act="more">続きを見る（あと${list.length - pastShown}問）</button></div>` : '') || '<div class="muted center pad">条件に合う問題がありません。</div>';
}
async function pastAction(e) {
  const b = e.target.closest('[data-act]'); if (!b) return; if (b.dataset.act === 'more') { pastShown += 40; return renderPastQs(); }
  const id = b.closest('.pq').dataset.id, q = pastQs.find(x => x.id === id); if (!q) return;
  if (b.dataset.act === 'show') { const box = document.querySelector(`[data-full="${CSS.escape(id)}"]`); box.hidden = !box.hidden; if (!box.hidden && !box.innerHTML) box.innerHTML = questionHtml({ ...q, links: pdfLinks(examOf(q.pageExamId)) }, true) + `<div class="small mt-s">元の資料：${pdfLinks(examOf(q.pageExamId))}</div>`; b.textContent = box.hidden ? (q.outline ? '正解を見る' : '全文を見る') : '閉じる'; }
  if (b.dataset.act === 'sim') openSimilar(q);
  if (b.dataset.act === 'add') { const c = C.clone(q); c.fromId = c.id; c.id = C.uid(); delete c.examTitle; addToExam([c]); }
}

// ---------------------------------------------------------------- 公式PDFをまとめて入れる
// 読み取りの結果は「PDFの何文字目から何文字」という形で用意してある（問題文そのものはサイトに載せない）。
// そのため、公式PDFを入れるとすぐに、確認済みの内容で問題文と図が入る
const dictChar = c => /[\u2F00-\u2FDF\u2E80-\u2EFF０-９Ａ-Ｚａ-ｚ]/.test(c) ? (n => n.length === c.length ? n : c)(c.normalize('NFKC')) : c;
async function pdfDict(pdf) { let s = ''; for (let n = 1; n <= pdf.numPages; n++) { const pg = await pdf.getPage(n); s += (await pg.getTextContent()).items.map(i => i.str).join(''); pg.cleanup(); } return [...s.replace(/\s/g, '')].map(dictChar).join(''); } // 空白と改行は除いて数える
const unpack = (v, dict) => typeof v === 'string' ? v : v.map(x => typeof x === 'string' ? x : dict.substr(x[0], x[1])).join('');
const sha256 = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(x => x.toString(16).padStart(2, '0')).join('');
async function importRecipe(key, file, tell) {
  const R = TP_DATA.recipes[key], O = TP_DATA.outline[key], pdf = await openPdf(file);
  try {
    const dict = await pdfDict(pdf), shots = new Map(), qs = [];
    for (const [i, r] of R.qs.entries()) {
      const q = { ...C.clone(O.qs[i]), id: `${key}/${i + 1}`, type: 'mark', lead: unpack(r.lead || '', dict), text: unpack(r.text, dict) }; delete q.no; delete q.keys;
      q.groups.forEach((g, k) => { g.options = r.groups[k].map(o => unpack(o, dict)); delete g.n; });
      if (r.doubts) q.doubts = r.doubts.map(([page, s]) => ({ page, s: unpack(s, dict) }));
      if (r.figs) {
        const cs = []; for (const [p, x, y, w, h] of r.figs) {
          if (!shots.has(p)) { shots.forEach(c => { c.width = c.height = 0; }); shots.clear(); const vp = (await pdf.getPage(p)).getViewport({ scale: 1 }); shots.set(p, await renderPage(pdf, p, OCR_SIDE / Math.max(vp.width, vp.height))); }
          const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(shots.get(p), x, y, w, h, 0, 0, w, h); cs.push(c);
        }
        q.figs = cs.map((c, k) => k); placeFigures([q], cs); cs.forEach(c => { c.width = c.height = 0; }); if (r.size) q.imageSize = r.size;
      }
      qs.push(C.normalizeQuestion(q)); if (tell) tell(i + 1, R.qs.length);
    }
    const sum = await sha256(new TextEncoder().encode(JSON.stringify(qs.map(q => [q.lead, q.text, q.groups.map(g => g.options)]))));
    if (sum !== R.check) throw new Error('読み取った内容が、確認済みの内容と一致しませんでした');
    shots.forEach(c => { c.width = c.height = 0; });
    qs.forEach(q => { q.pageExamId = key; }); await api(`/past-exams/${key}/questions`, { method: 'PUT', json: { questions: qs } }); await Store.putFile(key, new Blob([await file.arrayBuffer()], { type: 'application/pdf' }));
    return qs.length;
  } finally { pdf.destroy(); }
}
// ドロップされたフォルダの中のファイルも取り出す
async function droppedFiles(dt) {
  const out = [], walk = async en => { if (en.isFile) out.push(await new Promise((ok, ng) => en.file(ok, ng))); else { const rd = en.createReader(); for (;;) { const l = await new Promise((ok, ng) => rd.readEntries(ok, ng)); if (!l.length) break; for (const x of l) await walk(x); } } };
  const es = [...dt.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean); if (!es.length) return [...dt.files]; for (const en of es) await walk(en); return out;
}
let importing = false;
async function importMany(files) {
  const pdfs = [...files].filter(f => /\.pdf$/i.test(f.name)); if (!pdfs.length) throw new Error('PDFが見つかりませんでした。');
  if (importing) throw new Error('取り込み中です。終わるまでお待ちください。'); importing = true;
  const bar = $('past-progress'), find = new Map(Object.entries(TP_DATA.recipes).map(([k, r]) => [r.sha, k])), done = [], ng = [], other = []; bar.hidden = false;
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // ブラウザに勝手に消されにくくする
    for (const [i, f] of pdfs.entries()) {
      bar.innerHTML = `<b>${i + 1} / ${pdfs.length}</b>　${escapeHtml(f.name)} を確認しています…`;
      const key = find.get(await sha256(await f.arrayBuffer())); if (!key) { other.push(f.name); continue; }
      const t = examOf(key).title; try { await importRecipe(key, f, (a, b) => { bar.innerHTML = `<b>${i + 1} / ${pdfs.length}</b>　${escapeHtml(t)}（${a} / ${b}問）`; }); done.push(t); } catch (e) { console.error(e); ng.push(`${t}（${e.message}）`); }
    }
  } finally { importing = false; }
  await loadPast();
  bar.innerHTML = `${done.length ? `<b>${done.length}試験の問題文が入りました。</b>` : '<b>新しく入った試験はありません。</b>'}${ng.length ? `<br>入れられなかった試験：${escapeHtml(ng.join('、'))}` : ''}${other.length ? `<br>一覧にないPDF（正解のPDFは不要です）：${escapeHtml(other.slice(0, 5).join('、'))}${other.length > 5 ? ` ほか${other.length - 5}件` : ''}。ほかの試験は、下の「試験の一覧と手動の取り込み」から入れられます。` : ''}`;
}
// Windowsで開くと、公式サイトから問題PDFをまとめて受け取るファイル（中身は公式サイトのアドレスだけ）
function pdfGetter() {
  const list = pastList.filter(e => TP_DATA.recipes[e.catalogKey] && !e.questionCount && e.questionPdf);
  const lines = ['@echo off', 'chcp 65001 >nul', 'set "D=%USERPROFILE%\\Downloads\\kakomon-pdf"', 'mkdir "%D%" 2>nul', ...list.flatMap((e, i) => [`echo [${i + 1}/${list.length}] ${e.catalogKey}`, `curl.exe -f -L -s -S -o "%D%\\${e.catalogKey}.pdf" "${e.questionPdf.replace(/&n=.*$/, '')}"`]), 'explorer "%D%"', ''];
  downloadBlob(new Blob([lines.join('\r\n')], { type: 'application/octet-stream' }), 'kakomon-pdf.bat');
}

// ---------------------------------------------------------------- 元のページの画像（編集画面からも使う）
const pageCache = new Map();
async function pastPage(id, n) {
  const key = `${id}|${n}`; if (pageCache.has(key)) return pageCache.get(key);
  const f = await Store.getFile(id); if (!f) throw new Error('この試験のPDFが保存されていません。PDFを入れ直すと見られます。');
  const pdf = await openPdf(f.blob); try { const vp = (await pdf.getPage(n)).getViewport({ scale: 1 }), c = await renderPage(pdf, n, 1800 / Math.max(vp.width, vp.height)), u = c.toDataURL('image/jpeg', 0.88); c.width = c.height = 0; if (pageCache.size > 12) pageCache.clear(); pageCache.set(key, u); return u; } finally { pdf.destroy(); }
}

// ---------------------------------------------------------------- 試験の一覧と手動の取り込み（新しい年度、模擬試験、スキャンした冊子など）
function renderPastExams() {
  $('past-tbody').innerHTML = pastList.map(e => `<tr><td><span class="strong">${escapeHtml(e.title)}</span>${e.note ? `<div class="small muted">${escapeHtml(e.note)}</div>` : ''}</td>
    <td>${e.questionCount ? `<span class="tag ok">問題文あり（${e.questionCount}問）</span>` : e.outlineCount ? `<span class="tag blue">正解・分野・難易度あり（${e.outlineCount}問）</span>` : '<span class="tag warn">未取り込み</span>'}</td>
    <td class="small">${pdfLinks(e) || '<span class="muted">—</span>'}</td>
    <td class="right nowrap"><button class="btn btn-outline btn-sm" data-imp="${e.id}">${e.questionCount ? '開く' : '手動で取り込む'}</button> ${e.questionCount || !e.catalogKey ? `<button class="btn btn-outline btn-sm btn-ng" data-del="${e.id}">${e.catalogKey ? '問題文を消す' : '削除'}</button>` : ''}</td></tr>`).join('');
}
async function openPast(id) {
  if (pd && pd.changed && !confirm('取り込み中の内容は保存されていません。閉じてよいですか？')) return;
  const e = await api('/past-exams/' + id);
  pd = { id, title: e.title, warnings: [], questions: C.normalizeAll(e.questions), changed: false };
  $('pd-title').textContent = e.title; $('past-detail').hidden = false;
  $('pd-q-status').textContent = e.questions.length ? `${e.questions.length}問 保存済み。別のPDFを入れると読み直します` : 'ここにドロップ、またはクリックして選択';
  $('pd-a-status').textContent = 'ここにドロップ、またはクリックして選択'; $('pd-table').value = ''; $('pd-apply-result').textContent = '';
  renderPd(); $('past-detail').scrollIntoView({ behavior: 'smooth' });
}
function renderPd() {
  const qs = pd.questions, issues = C.validate(qs), noAns = q => issues.some(v => v.id === q.id && /未設定/.test(v.message)), needsLook = q => issues.some(v => v.id === q.id && /読み取れ|推定|番号です/.test(v.message));
  $('btn-pd-save').disabled = $('btn-pd-edit').disabled = !qs.length;
  const doubt = qs.reduce((s, q) => s + (q.doubts || []).length, 0);
  $('pd-summary').innerHTML = !qs.length ? '' : `${(pd.warnings || []).concat(doubt ? [`読み取りに迷った行が${doubt}か所あります。編集画面で各問題の黄色い欄に表示されるので、元のページと見比べてください`] : []).map(w => `<div class="issue-box">${escapeHtml(w)}</div>`).join('')}<p class="mb-s">読み取った問題 <b>${qs.length}問</b>（合計${qs.reduce((s, q) => s + q.points, 0)}点）。正解が未設定の問題は<b>${qs.filter(noAns).length}問</b>、元PDFとの見比べが必要な問題は<b>${qs.filter(needsLook).length}問</b>です。</p>
    <table class="data-table"><thead><tr><th>番号</th><th>形式</th><th>問題文</th><th>正解</th><th>配点</th></tr></thead><tbody>${qs.map(q => `<tr><td class="nowrap">第${q.section}問 問${q.subNo}</td><td><span class="tag">${C.TYPES[q.type]}</span></td><td class="small">${escapeHtml(C.displayText(q).slice(0, 70))}${q.image ? ' <span class="tag blue">画像</span>' : ''}${needsLook(q) ? ' <span class="tag warn">要確認</span>' : ''}</td><td class="small">${noAns(q) ? '<span class="tag ng">未設定</span>' : escapeHtml(C.answerText(q).slice(0, 60))}</td><td>${q.points}</td></tr>`).join('')}</tbody></table>`;
}
async function pdQuestionFile(file) {
  if (!/\.pdf$/i.test(file.name)) throw new Error('PDFファイルを選んでください。');
  if (pd.questions.length && !confirm('今の問題を、このPDFから読み取った内容に置き換えます。よいですか？')) return;
  $('pd-q-status').textContent = `${file.name} を読み取り中…`;
  let r; try { r = await extractPdf(file, true); } catch (e) { $('pd-q-status').textContent = '読み取れませんでした'; throw e; }
  if (r.cancelled) { $('pd-q-status').textContent = '中止しました'; return; }
  pd.questions = buildQuestions(r); pd.warnings = r.warnings || []; pd.questions.forEach(q => { q.pageExamId = pd.id; }); pd.qFile = file; pd.changed = true;
  $('pd-q-status').textContent = `${file.name}：${pd.questions.length}問を読み取りました`;
  if (!pd.questions.length) showToast('問題番号を見つけられませんでした。PDFの種類を確認してください', 7000);
  if ($('pd-table').value.trim()) applyPdTable(); else renderPd();
}
async function pdAnswerFile(file) {
  if (!/\.pdf$/i.test(file.name)) throw new Error('PDFファイルを選んでください。');
  $('pd-a-status').textContent = `${file.name} を読み取り中…`;
  let r; try { r = await extractPdf(file, false); } catch (e) { $('pd-a-status').textContent = '読み取れませんでした'; throw e; }
  if (r.cancelled) { $('pd-a-status').textContent = '中止しました'; return; }
  const rows = (r.items && C.parseAnswerItems(r.items)) || C.parseAnswerTable(r.text);
  $('pd-table').value = C.answerTableToText(rows); pd.changed = true;
  $('pd-a-status').textContent = `${file.name}：正解を${rows.filter(x => !x.error).length}か所読み取りました`;
  if (pd.questions.length && rows.length) applyPdTable();
}
function applyPdTable() {
  const rows = C.parseAnswerTable($('pd-table').value.split('\n').filter(l => !l.startsWith('#')).join('\n'));
  if (!rows.length) throw new Error('正解表が空か、読み取れる行がありません。');
  if (!pd.questions.length) throw new Error('先に問題PDFを読み込んでください。');
  const r = C.applyAnswerTable(pd.questions, rows); C.normalizeAll(pd.questions); pd.changed = true;
  $('pd-apply-result').innerHTML = `<span class="tag ok">${r.applied}か所を反映</span> ${r.guessed.length ? `<span class="tag warn">本文に記号がなく順番から推定: ${escapeHtml(r.guessed.map(u => `第${u.section}問 ${u.labels.join('')}`).slice(0, 8).join('、'))}</span>` : ''} ${r.unmatched.length ? `<span class="tag ng">対応する問題が見つからない: ${escapeHtml(r.unmatched.map(u => u.error || `第${u.section}問 ${u.labels.join('')}`).slice(0, 8).join('、'))}</span>` : ''}`;
  renderPd();
}
async function savePd() {
  await api(`/past-exams/${pd.id}/questions`, { method: 'PUT', json: { questions: pd.questions } });
  if (pd.qFile) { await Store.putFile(pd.id, new Blob([await pd.qFile.arrayBuffer()], { type: 'application/pdf' })); pageCache.clear(); }
  pd.changed = false; pd.qFile = null; await loadPast(); showToast('過去問に保存しました');
}

document.addEventListener('DOMContentLoaded', () => {
  viewHooks.past = loadPast;
  $('pf-topic').innerHTML = '<option value="">すべての分野</option>' + TP_DATA.topics.map(t => `<option>${t}</option>`).join('');
  $('pf-level').innerHTML = '<option value="0">すべての難易度</option>' + Object.entries(C.LEVELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  ['pf-exam', 'pf-topic', 'pf-level', 'pf-word'].forEach(id => $(id).addEventListener('input', () => { pastShown = 40; renderPastQs(); }));
  $('pq-list').addEventListener('click', e => pastAction(e).catch(x => showToast(x.message, 7000)));
  on('btn-pdf-getter', () => { pdfGetter(); showToast('ダウンロードした kakomon-pdf.bat を開くと、PDFの入ったフォルダが開きます', 8000); });
  const z = $('past-drop'), inp = $('past-files'), dir = $('past-folder'), go = async fs => { try { await importMany(fs); } catch (e) { console.error(e); showToast(e.message, 7000); } };
  z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('dragover'); }); z.addEventListener('dragleave', () => z.classList.remove('dragover'));
  z.addEventListener('drop', async e => { e.preventDefault(); z.classList.remove('dragover'); go(await droppedFiles(e.dataTransfer)); });
  on('btn-past-files', () => inp.click()); on('btn-past-folder', () => dir.click());
  [inp, dir].forEach(x => x.addEventListener('change', () => { const f = [...x.files]; x.value = ''; if (f.length) go(f); }));
  $('past-tbody').addEventListener('click', async e => {
    try {
      if (e.target.dataset.imp) await openPast(e.target.dataset.imp);
      const d = e.target.dataset.del, x = d && pastList.find(p => p.id === d);
      if (x && confirm(`${x.title} の${x.catalogKey ? '問題文とPDFを消します。正解や分野の情報は残ります。' : '問題・正解・PDFを削除します。元に戻せません。'}よいですか？`)) { await api('/past-exams/' + d, { method: 'DELETE' }); if (pd && pd.id === d) { pd = null; $('past-detail').hidden = true; } await loadPast(); }
    } catch (err) { console.error(err); showToast(err.message, 7000); }
  });
  setupDrop('pd-q-drop', 'pd-q-file', pdQuestionFile); setupDrop('pd-a-drop', 'pd-a-file', pdAnswerFile);
  on('btn-pd-apply', applyPdTable); on('btn-pd-save', savePd);
  on('btn-pd-close', () => { if (pd && pd.changed && !confirm('保存せずに閉じますか？')) return; pd = null; $('past-detail').hidden = true; });
  on('btn-pd-edit', async () => {
    if (pd.changed) { if (!confirm('まだ保存していません。先に保存して開きますか？')) return; await savePd(); }
    if (!confirmDiscard()) return;
    setExam({ title: pd.title + ' リメイク', date: `${C.eraYear(C.fiscalYear())}年度`, questions: C.clone(pd.questions).map(q => ({ ...q, source: pd.title })), pointTotal: pd.questions.reduce((s, q) => s + q.points, 0) }); showView('edit');
  });
  on('btn-new-past', () => { $('past-new').hidden = false; $('pn-year').value = C.fiscalYear() + 1; $('pn-year').focus(); });
  on('btn-pn-cancel', () => { $('past-new').hidden = true; });
  on('btn-pn-save', async () => { const e = await api('/past-exams', { json: { fiscalYear: Number($('pn-year').value), session: $('pn-session').value, subject: $('pn-subject').value, questionUrl: $('pn-url').value } }); $('past-new').hidden = true; await loadPast(); await openPast(e.id); });
});
