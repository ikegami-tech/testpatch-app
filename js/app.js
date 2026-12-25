/* 画面全体の共通処理（状態・画面切替・保存・バックアップ） */
const C = TPCore; C.setTerms(TP_DATA.terms);
const $ = id => document.getElementById(id);

let currentExam = { title: '', date: '', questions: [], savedId: null };
let rules = [];
let remakeSeed = 'seed-1'; // 「作り直す」を押すまで変えない。問題用紙と模範解答を必ず一致させるため

function escapeHtml(v) {
  return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

let toastTimer = null;
function showToast(msg, ms) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms || 3500);
}

// ボタンの処理をまとめて守る（二度押し防止・エラー表示）
function on(id, fn, ev) {
  const el = typeof id === 'string' ? $(id) : id;
  el.addEventListener(ev || 'click', async e => {
    if (el.dataset.busy) return;
    el.dataset.busy = '1';
    try { await fn(e, el); } catch (err) { console.error(err); showToast(err.message || String(err), 7000); } finally { delete el.dataset.busy; }
  });
}
function setupDrop(zoneId, inputId, handler) {
  const zone = $(zoneId), input = $(inputId);
  const run = async f => { if (!f) return; try { await handler(f); } catch (err) { console.error(err); showToast(err.message || String(err), 7000); } };
  zone.addEventListener('click', e => { if (e.target !== input) input.click(); });
  zone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => { const f = input.files[0]; input.value = ''; run(f); });
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('dragover'); run(e.dataTransfer.files[0]); });
}
const fmtDate = v => v ? new Date(v).toLocaleString('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
function downloadBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const safeName = s => String(s).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 80) || 'TestPatch';

// ---------------------------------------------------------------- 画面切替
const viewHooks = {};
function showView(name) {
  if (!$('view-' + name)) name = 'make';
  if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === 'view-' + name));
  document.querySelectorAll('.view-container').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  if (viewHooks[name]) Promise.resolve(viewHooks[name]()).catch(e => showToast(e.message, 7000));
}
function showTab(id) {
  document.querySelectorAll('.tab-item').forEach(t => t.classList.toggle('active', t.dataset.tab === id));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === id));
  if (id === 'tab-preview') renderPreviewSheet();
  if (id === 'tab-text') $('raw-text-editor').value = C.toRawText(currentExam.questions);
}

// ---------------------------------------------------------------- 編集中のテスト
function remakeOptions() {
  const on = id => $(id).checked;
  return { shuffle: on('chk-opt-shuffle'), num: on('chk-opt-num'), slide: on('chk-opt-slide'), phrase: on('chk-opt-phrase'), relief: on('chk-opt-relief'), pointMode: $('point-mode').value, total: Math.max(1, parseInt($('point-total').value, 10) || 100) };
}
const makeForm = form => C.remake(currentExam.questions, form, remakeOptions(), remakeSeed);

let dirty = false;
function setExam(exam, opt) {
  currentExam = { title: exam.title || '', date: exam.date || '', questions: C.normalizeAll(exam.questions), savedId: exam.savedId || null };
  $('input-exam-title').value = currentExam.title;
  $('input-exam-date').value = currentExam.date;
  $('point-mode').value = exam.pointMode || 'manual';
  $('point-total').value = exam.pointTotal || 100;
  remakeSeed = exam.seed || C.uid();
  dirty = !(opt && opt.clean);
  showTab('tab-editor');
  refreshAll();
}
function examData() {
  return { title: $('input-exam-title').value.trim(), date: $('input-exam-date').value.trim(), questions: currentExam.questions, pointMode: $('point-mode').value, pointTotal: parseInt($('point-total').value, 10) || 100, seed: remakeSeed, savedId: currentExam.savedId };
}
function refreshAll() { renderQuestionEditor(); refreshDerived(); }
// 問題の中身が変わったあとの更新（エディタ自体は描き直さず、入力中のカーソルを保つ）
let derivedTimer = null;
function refreshDerived() {
  runPatrolScan(); renderIssues();
  $('tab-q-count').textContent = currentExam.questions.length;
  $('nav-edit-count').hidden = !currentExam.questions.length; $('nav-edit-count').textContent = `${currentExam.questions.length}問`;
  $('tab-q-points').textContent = currentExam.questions.reduce((s, q) => s + q.points, 0);
  if ($('tab-preview').classList.contains('active')) renderPreviewSheet();
}
function touched() { dirty = true; clearTimeout(derivedTimer); derivedTimer = setTimeout(refreshDerived, 250); }
function confirmDiscard() { return !dirty || !currentExam.questions.length || confirm('編集中のテストは保存されていません。破棄してよいですか？'); }
window.addEventListener('hashchange', () => showView(location.hash.slice(1)));
window.addEventListener('beforeunload', e => { if (dirty && currentExam.questions.length) e.preventDefault(); });

async function saveExam(asNew) {
  const d = examData();
  if (!d.questions.length) throw new Error('問題がありません。');
  if (asNew) { d.savedId = null; const t = prompt('保存する名前', d.title + '（写し）'); if (t === null) return; d.title = t; $('input-exam-title').value = t; }
  const r = await api('/exams', { json: d });
  currentExam.savedId = r.id; currentExam.title = d.title; dirty = false;
  showToast('テストを保存しました');
}

async function loadSaved() {
  const list = await api('/exams');
  $('saved-list').innerHTML = list.length ? `<table class="data-table"><thead><tr><th>タイトル</th><th>問題数</th><th>更新日時</th><th class="right">操作</th></tr></thead><tbody>${list.map(e => `
    <tr><td class="strong">${escapeHtml(e.title)}</td><td>${e.count}問</td><td class="muted">${fmtDate(e.updatedAt)}</td>
    <td class="right"><button class="btn btn-outline btn-sm" data-open="${e.id}">開く</button> <button class="btn btn-outline btn-sm btn-ng" data-del="${e.id}">削除</button></td></tr>`).join('')}</tbody></table>`
    : '<div class="muted center">まだ保存したテストはありません。</div>';
}
async function openSaved(id) { if (!confirmDiscard()) return; setExam(await api('/exams/' + id), { clean: true }); showView('edit'); }

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-item').forEach(n => n.addEventListener('click', e => { e.preventDefault(); showView(n.dataset.view.slice(5)); }));
  document.querySelectorAll('.tab-item').forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
  on('btn-save-exam', () => saveExam(false));
  on('btn-save-exam-as', () => saveExam(true));
  on('btn-clear-exam', () => { if (confirm('編集中の問題をすべて消しますか？')) setExam({ title: '', questions: [] }, { clean: true }); });
  $('saved-list').addEventListener('click', async e => {
    try {
      if (e.target.dataset.open) await openSaved(e.target.dataset.open);
      if (e.target.dataset.del && confirm('この保存済みテストを削除しますか？元に戻せません。')) { await api('/exams/' + e.target.dataset.del, { method: 'DELETE' }); if (currentExam.savedId === e.target.dataset.del) currentExam.savedId = null; await loadSaved(); }
    } catch (err) { showToast(err.message, 7000); }
  });
  ['input-exam-title', 'input-exam-date', 'point-mode', 'point-total'].forEach(id => $(id).addEventListener('input', touched));
  on('btn-export-backup', async () => {
    const d = await api('/backup');
    downloadBlob(new Blob([JSON.stringify(d)], { type: 'application/json' }), `testpatch_backup_${new Date().toLocaleDateString('sv')}.json`);
  });
  on('btn-import-backup', () => $('file-import-backup').click());
  on('file-import-backup', async (e, el) => {
    const f = el.files[0]; el.value = ''; if (!f) return;
    let d; try { d = JSON.parse(await f.text()); } catch (x) { throw new Error('バックアップファイルを読み取れませんでした。'); }
    if (!confirm('今のデータは、バックアップの内容にすべて置き換わります。続けますか？')) return;
    await api('/backup/import', { json: d });
    await loadRules(); await loadAmendments(); await loadMake(); await loadPast(); refreshDerived();
    showToast('バックアップの内容に戻しました');
  }, 'change');
});

window.addEventListener('load', async () => {
  try {
    await loadRules(); await loadAmendments(); await loadMake();
    setExam({ title: '', date: `${C.eraYear(C.fiscalYear())}年度`, questions: [] }, { clean: true });
    if (location.hash.length > 1) showView(location.hash.slice(1));
  } catch (e) { showToast(e.message, 10000); }
});
