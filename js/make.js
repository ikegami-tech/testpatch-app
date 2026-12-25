/* 「問題を作る」画面：自動作成と過去問からのランダム作成を1つにまとめたもの */
let builder = { templates: [], topics: [], exams: [], counts: {} }, buildRows = [], made = null, madeOpt = null;
const recentIds = () => { try { return JSON.parse(localStorage.getItem('testpatch-recent') || '[]'); } catch (e) { return []; } };
const rememberIds = ids => { try { localStorage.setItem('testpatch-recent', JSON.stringify([...new Set([...ids, ...recentIds()])].slice(0, 200))); } catch (e) { /* 記録できなくても作成はできる */ } };
const checkedOf = id => [...document.querySelectorAll(`#${id} input:checked`)].map(x => x.value);
const pill = (value, label, on) => `<label class="pill-checkbox"><input type="checkbox" value="${escapeHtml(value)}" ${on ? 'checked' : ''}><span>${escapeHtml(label)}</span></label>`;
const levelOptions = v => [[0, 'おまかせ'], ...Object.entries(C.LEVELS)].map(([k, t]) => `<option value="${k}" ${Number(k) === (v || 0) ? 'selected' : ''}>${t}</option>`).join('');

// 改正の反映結果。編集画面でも使う
function amendHtml(q) {
  const a = q.amended; if (!a) return '';
  const link = u => u ? ` <a href="${escapeHtml(u)}" target="_blank" rel="noopener">公式</a>` : '';
  const line = c => `<li>${escapeHtml(c.where)}：<span class="old-word">${escapeHtml(c.from)}</span>${c.to ? ` → <span class="new-word">${escapeHtml(c.to)}</span>` : ''}${c.date ? `（${escapeHtml(c.date)}）` : ''} ${escapeHtml(c.note)}${link(c.url)}</li>`;
  return (a.changes.length ? `<div class="amend-box mt-s"><b>改正に合わせて直しました</b><ul>${a.changes.map(line).join('')}</ul></div>` : '')
    + (a.reviews.length ? `<div class="amend-box warn mt-s"><b>改正に関係するため、確認してください</b><ul>${a.reviews.map(line).join('')}</ul></div>` : '')
    + (a.notices.length ? `<div class="amend-box warn mt-s"><b>関係する法律が、出題後に改正されています</b><ul>${a.notices.map(n => `<li>${escapeHtml(n.law)}：${n.count}回（最後は${escapeHtml(n.date)}施行${n.title ? `・${escapeHtml(n.title)}` : ''}）。問題の内容に影響がないか確認してください${link(n.url)}</li>`).join('')}</ul></div>` : '');
}

function renderBuildRows() {
  $('build-rows').querySelector('tbody').innerHTML = buildRows.map((r, i) => `<tr>
    <td><select class="form-select" data-i="${i}" data-k="type" aria-label="問題形式">${Object.entries(C.TYPES).map(([k, v]) => `<option value="${k}" ${k === r.type ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
    <td><select class="form-select" data-i="${i}" data-k="level" aria-label="難易度">${levelOptions(r.level)}</select></td>
    <td><input type="number" min="0" max="100" class="form-input num" data-i="${i}" data-k="count" value="${r.count}" aria-label="問題数"> 問</td>
    <td><input type="number" min="0" max="200" class="form-input num" data-i="${i}" data-k="points" value="${r.points}" aria-label="1問の配点"> 点</td>
    <td data-sub="${i}"></td><td><button class="btn btn-outline btn-sm btn-ng" data-rm="${i}" aria-label="この行を削除">×</button></td></tr>`).join('');
  sumBuild();
}
function sumBuild() {
  buildRows.forEach((r, i) => { const el = document.querySelector(`[data-sub="${i}"]`); if (el) el.textContent = `${r.count * r.points}点`; });
  $('build-count').textContent = `${buildRows.reduce((s, r) => s + r.count, 0)}問`; $('build-total').textContent = `${buildRows.reduce((s, r) => s + r.count * r.points, 0)}点`;
}
function applyTemplate() {
  const t = builder.templates.find(x => x.id === $('build-template').value) || builder.templates[0]; if (!t) return;
  buildRows = C.clone(t.rows); $('btn-del-template').hidden = !!t.builtin; renderBuildRows();
}
async function loadMake(keepId) {
  builder = await api('/builder'); const cur = keepId || $('build-template').value, c = builder.counts, first = !$('build-topics').children.length;
  $('build-template').innerHTML = builder.templates.map(t => `<option value="${t.id}">${escapeHtml(t.name)}${t.builtin ? '' : '（自作）'}</option>`).join('');
  if (builder.templates.some(t => t.id === cur)) $('build-template').value = cur;
  if (first) {
    $('build-topics').innerHTML = builder.topics.map(t => pill(t, t)).join('');
    $('build-types').innerHTML = Object.entries(C.TYPES).filter(([k]) => k !== 'mark').map(([k, v]) => pill(k, v, k !== 'text')).join('');
    $('mk-date').value = new Date().toLocaleDateString('sv'); $('src-past').checked = c.past > 0;
  }
  if (first || keepId || !buildRows.length) applyTemplate();
  $('src-builtin-n').textContent = `オリジナル問題（${c.builtin}問＋用語${c.terms}語・計算問題から自動生成）`; $('src-bank-n').textContent = `自作問題（${c.bank}問）`; $('src-past-n').textContent = `共通テストの過去問（${c.past}問）`;
  const off = new Set([...document.querySelectorAll('#mk-exams input:not(:checked)')].map(x => x.value)), had = new Set([...document.querySelectorAll('#mk-exams input')].map(x => x.value)), ready = builder.exams.filter(e => e.questionCount);
  $('mk-exams').innerHTML = ready.length ? `<div class="form-label mb-s">出題する過去問</div><div class="row wrap">${ready.map(e => pill(e.id, `${e.title}（${e.questionCount}問）`, had.has(e.id) ? !off.has(e.id) : e.current)).join('')}</div><div class="small muted mt-s">「旧情報」「情報関係基礎」は旧課程の試験で、「情報I」の範囲外の内容を含みます。</div>`
    : '<div class="issue-box">過去問の問題文がまだ入っていません。「過去問」の画面で公式PDFを入れると使えます（最初の1回だけ・約1分）。<button class="btn btn-outline btn-sm" data-goto="past">過去問の画面へ</button></div>';
  syncMake(); await loadSaved();
}
// 選んだ内容に合わせて、関係する欄だけを見せる
function syncMake() {
  const past = $('src-past').checked, others = $('src-builtin').checked || $('src-bank').checked, rows = $('mk-detail').checked;
  $('mk-simple').hidden = rows; $('mk-rows').hidden = !rows; $('mk-past').hidden = !past; $('mk-level-box').hidden = $('mk-count-box').hidden = $('mk-total-box').hidden = rows;
  $('mk-pastn-box').hidden = rows || !past || !others; $('mk-types-box').hidden = rows || !others;
}
function makeOptions() {
  return {
    mode: $('mk-detail').checked ? 'rows' : 'auto', count: $('mk-count').value, pastCount: $('mk-pastn').value, total: $('mk-total').value, level: $('mk-level').value, useDate: $('mk-date').value, types: checkedOf('build-types'), topics: checkedOf('build-topics'), rows: buildRows,
    sources: { builtin: $('src-builtin').checked, bank: $('src-bank').checked, past: $('src-past').checked }, examIds: checkedOf('mk-exams'), whole: $('rnd-whole').checked, swap: $('rnd-swap').checked
  };
}
async function makeExam() {
  const o = makeOptions(); if (!o.sources.builtin && !o.sources.bank && !o.sources.past) throw new Error('出題元を1つ以上選んでください。');
  o.avoid = $('rnd-avoid').checked ? [...(made ? made.questions.map(q => q.fromId).filter(Boolean) : []), ...recentIds()] : [];
  const r = await api('/make', { json: o }); made = r; madeOpt = o; renderMade(); $('made').scrollIntoView({ behavior: 'smooth' });
}
const shortText = (q, n) => { const t = C.displayText(q).replace(/\s+/g, ' ').trim(); return escapeHtml(t.slice(0, n)) + (t.length > n ? '…' : ''); };
function renderMade() {
  const r = made, qs = r.questions, am = q => q.amended || { changes: [], reviews: [], notices: [] }, fixed = qs.filter(q => am(q).changes.length).length, look = qs.filter(q => am(q).reviews.length || am(q).notices.length).length;
  $('made').hidden = false;
  const warn = [r.pastShort ? `過去問は条件に合うものが足りず、${r.pastShort}問を${madeOpt.sources.builtin || madeOpt.sources.bank ? 'ほかの出題元で補いました' : '減らしました'}。` : '', r.shortage && !r.pastShort ? `条件に合う問題が${r.shortage}問足りません。${madeOpt.mode === 'rows' ? '足りない分は空の枠にしました。' : ''}難易度や分野の条件をゆるめると増えます。` : '', r.relaxed ? `指定の難易度が足りず、${r.relaxed}問は近い難易度で補いました。` : ''].filter(Boolean);
  $('made-body').innerHTML = `<p class="mb"><b>${qs.length}問・${qs.reduce((s, q) => s + q.points, 0)}点</b>の問題を作りました。${fixed ? `${escapeHtml(r.useDate)} までの改正に合わせて<b>${fixed}問</b>を直しました。` : ''}${look ? `改正に関係するため確認してほしい問題が<b>${look}問</b>あります。` : ''}${r.swapped ? `自動で直しきれない${r.swapped}件は、別の問題に差し替えました。` : ''}</p>
    ${warn.map(w => `<div class="issue-box mb">${w}</div>`).join('')}
    <table class="data-table"><thead><tr><th>番号</th><th>形式</th><th>分野</th><th>難易度</th><th>問題文</th><th>配点</th><th></th></tr></thead><tbody>${qs.map((q, i) => `<tr><td class="nowrap">第${q.section}問 問${q.subNo}</td><td><span class="tag">${C.TYPES[q.type]}</span></td><td class="small">${escapeHtml(q.topic || '—')}</td><td class="small nowrap">${C.LEVELS[C.levelOf(q)]}</td><td class="small">${shortText(q, 90)}${q.image ? ' <span class="tag blue">図</span>' : ''}${q.source && q.source !== '自動生成' ? `<div class="muted">${escapeHtml(q.source)}</div>` : ''}${amendHtml(q)}</td><td>${q.points}</td><td class="right nowrap"><button class="btn btn-outline btn-sm" data-swap="${i}">別の問題に替える</button></td></tr>`).join('')}</tbody></table>`;
}
async function swapMade(i) {
  const old = made.questions[i], past = !!old.fromId, o = { ...madeOpt, mode: 'auto', count: 1, pastCount: past ? 1 : 0, total: old.points || 1, types: [old.type], whole: false, avoid: made.questions.map(q => q.fromId).filter(Boolean) };
  o.sources = past ? { builtin: false, bank: false, past: true } : { builtin: true, bank: madeOpt.sources.bank, past: false }; if (madeOpt.mode === 'rows') o.level = (madeOpt.rows.find(r => r.type === old.type) || {}).level || 0;
  if (!past && old.type === 'mark') throw new Error('共通テスト型は、過去問からだけ選べます。');
  for (let t = 0; t < 12; t++) {
    const r = await api('/make', { json: { ...o, seed: C.uid() } }), q = r.questions[0];
    if (!q || q.placeholder || made.questions.some(x => x.fromId && x.fromId === q.fromId || x.text === q.text && C.answerText(x) === C.answerText(q))) continue;
    Object.assign(q, { section: old.section, subNo: old.subNo, points: old.points }); made.questions[i] = q; renderMade(); return;
  }
  throw new Error('条件に合う別の問題が見つかりませんでした。難易度や分野の条件をゆるめてください。');
}
function openMade() {
  if (!made || !confirmDiscard()) return;
  rememberIds(made.questions.map(q => q.fromId).filter(Boolean));
  setExam({ title: $('build-title').value.trim() || '無題のテスト', date: `${C.eraYear(C.fiscalYear(new Date(made.useDate + 'T00:00')))}年度`, questions: C.clone(made.questions), pointTotal: made.questions.reduce((s, q) => s + q.points, 0) || 100 });
  showView('edit'); $('main-content').scrollTop = 0; $('view-edit').scrollTop = 0;
}

document.addEventListener('DOMContentLoaded', () => {
  viewHooks.make = () => loadMake();
  $('view-make').addEventListener('change', syncMake);
  $('view-make').addEventListener('click', e => { if (e.target.dataset.goto) showView(e.target.dataset.goto); });
  $('build-template').addEventListener('change', applyTemplate);
  $('build-rows').addEventListener('input', e => { const { i, k } = e.target.dataset; if (k) { buildRows[i][k] = k === 'type' ? e.target.value : Math.max(0, parseInt(e.target.value, 10) || 0); sumBuild(); } });
  $('build-rows').addEventListener('click', e => { if (e.target.dataset.rm !== undefined) { buildRows.splice(e.target.dataset.rm, 1); renderBuildRows(); } });
  on('btn-add-row', () => { buildRows.push({ type: 'choice', count: 5, points: 5 }); renderBuildRows(); });
  on('btn-fit-100', () => {
    const rows = buildRows.filter(r => r.count > 0), n = rows.reduce((s, r) => s + r.count, 0); if (!n) return;
    const now = rows.reduce((s, r) => s + r.count * r.points, 0) || n; rows.forEach(r => { r.points = Math.max(1, Math.round((r.points || 1) * 100 / now)); });
    // 端数を、問題数の少ない行から1点ずつ動かして100点に近づける
    for (let g = 0; g < 200; g++) { const d = 100 - rows.reduce((s, r) => s + r.count * r.points, 0); if (!d) break; const c = rows.filter(r => r.count <= Math.abs(d) && (d > 0 || r.points > 1)).sort((a, b) => b.count - a.count)[0]; if (!c) break; c.points += Math.sign(d); }
    renderBuildRows(); const t = rows.reduce((s, r) => s + r.count * r.points, 0);
    showToast(t === 100 ? '合計100点にそろえました' : `この問題数では1問ごとの整数配点で100点にできません（${t}点）。編集画面の「比率を保って満点に合わせる」で100点にできます`, 8000);
  });
  on('btn-save-template', async () => { const name = prompt('テンプレートの名前'); if (!name) return; const t = await api('/templates', { json: { name, rows: buildRows } }); await loadMake(t.id); showToast('テンプレートを保存しました'); });
  on('btn-del-template', async () => { if (confirm('このテンプレートを削除しますか？')) { await api('/templates/' + $('build-template').value, { method: 'DELETE' }); buildRows = []; await loadMake(); } });
  on('btn-make', makeExam); on('btn-make-again', makeExam); on('btn-make-edit', openMade);
  $('made-body').addEventListener('click', async e => { const i = e.target.dataset.swap; if (i === undefined || e.target.disabled) return; e.target.disabled = true; try { await swapMade(Number(i)); } catch (x) { e.target.disabled = false; showToast(x.message, 7000); } });
  on('btn-blank', () => { if (!confirmDiscard()) return; setExam({ title: $('build-title').value.trim(), date: `${C.eraYear(C.fiscalYear())}年度`, questions: [] }, { clean: true }); showView('edit'); });
});
