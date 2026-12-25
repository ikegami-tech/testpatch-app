/* 1問をもとに問題を作る（過去問の一覧、編集画面のどちらからも開ける） */
let simBase = null, simList = [];
const LINE = s => escapeHtml(s).replace(/\n/g, '<br>');
// 1問を読みやすく表示する（問題文・図・選択肢・正解）
function questionHtml(q, withAnswer) {
  if (q.outline) return `<div class="issue-box">問題文は、公式PDFを入れると表示できます。${q.links || ''}</div><div class="small mt-s">解答の数：${q.marks.reduce((s, m) => s + m.labels.length, 0)}か所${(q.keys && q.keys.terms.length) ? ` ／ 出てくる用語：${escapeHtml(q.keys.terms.join('、'))}` : ''}</div>${withAnswer ? `<div class="answer-line mt-s">正解　${escapeHtml(C.answerText(q))}</div>` : ''}`;
  return `${q.lead ? `<div class="q-lead">${LINE(q.lead)}</div>` : ''}<div class="q-body">${LINE(C.displayText(q))}</div>${q.image ? `<div class="q-img-box mt-s"><img src="${escapeHtml(q.image)}" alt="問題の図"></div>` : ''}
    ${q.type === 'choice' || q.type === 'multi' ? `<div class="q-opts">${q.options.map((o, i) => `<div><b>${C.optLabel(i)}</b> ${LINE(o)}</div>`).join('')}</div>` : ''}
    ${q.groups.map(g => `<div class="q-opts"><div class="small strong">${escapeHtml(g.labels.join('・'))} の解答群</div>${g.options.map((o, i) => `<div>${C.groupMark(g, i)} ${LINE(o)}</div>`).join('')}</div>`).join('')}
    ${withAnswer ? `<div class="answer-line mt-s">正解　${LINE(C.answerText(q))}${q.hint ? `<div class="small muted">${LINE(q.hint)}</div>` : ''}</div>` : ''}`;
}
function openSimilar(q) {
  simBase = C.normalizeQuestion(C.clone(q)); simList = [];
  $('sim-base').innerHTML = `<div class="row wrap mb-s"><span class="tag blue">${escapeHtml(q.source || 'もとの問題')}</span><span class="tag">${escapeHtml(q.topic || '分野なし')}</span><span class="tag">${C.LEVELS[C.levelOf(q)]}</span></div>${questionHtml(simBase, true)}`;
  $('sim-type').value = ''; $('sim-level').value = '0'; $('sim-result').innerHTML = '<div class="muted center pad">条件を選んで「作る」を押してください。</div>'; $('sim-ai-text').value = '';
  const text = !simBase.outline; ['change', 'convert'].forEach(h => { const x = document.querySelector(`#sim-how input[value="${h}"]`); x.disabled = !text; x.checked = text; });
  $('sim-note').hidden = text; $('modal-sim').classList.add('show'); updateSimButtons(); runSimilar().catch(e => showToast(e.message));
}
async function runSimilar() {
  const how = checkedOf('sim-how'); if (!how.length) throw new Error('作り方を1つ以上選んでください。');
  simList = (await api('/similar', { json: { question: simBase, how, type: $('sim-type').value, level: $('sim-level').value, count: Math.min(20, Math.max(1, parseInt($('sim-count').value, 10) || 5)) } })).map(x => ({ ...x, on: true })); renderSim();
}
const HOW = { change: '数字・並びを変えた問題', convert: '形式を変えた問題', related: '同じ内容の別の問題', ai: 'AIが作った問題' };
function renderSim() {
  $('sim-result').innerHTML = simList.length ? simList.map((x, i) => `<div class="sim-item ${x.on ? 'on' : ''}"><label class="row"><input type="checkbox" data-sim="${i}" ${x.on ? 'checked' : ''} aria-label="この問題を使う"><span class="tag ${x.how === 'related' ? '' : 'blue'}">${HOW[x.how]}</span><span class="tag">${C.TYPES[x.q.type]}</span><span class="tag">${C.LEVELS[C.levelOf(x.q)]}</span><span class="small muted">${escapeHtml(x.note)}</span></label>${questionHtml(x.q, true)}</div>`).join('')
    : '<div class="muted center pad">この条件では作れませんでした。形式や難易度を「おまかせ」にするか、作り方を増やしてください。</div>';
  updateSimButtons();
}
function updateSimButtons() { const n = simList.filter(x => x.on).length; $('btn-sim-add').disabled = $('btn-sim-new').disabled = !n; $('sim-n').textContent = n ? `${n}問を選択中` : ''; }
function takeSim(fresh) {
  const list = simList.filter(x => x.on).map(x => { const q = C.clone(x.q); q.id = C.uid(); return q; }); if (!list.length) return;
  if (fresh && !confirmDiscard()) return;
  $('modal-sim').classList.remove('show'); addToExam(list, fresh); showView('edit');
}
// 編集中のテストの最後に、問題を足す
function addToExam(list, fresh) {
  const qs = fresh ? [] : currentExam.questions, last = qs[qs.length - 1], sec = last ? last.section : 1; let n = last ? last.subNo : 0;
  list.forEach(q => { q.section = sec; q.subNo = ++n; });
  if (fresh || !qs.length) setExam({ title: $('input-exam-title').value && !fresh ? $('input-exam-title').value : '無題のテスト', date: `${C.eraYear(C.fiscalYear())}年度`, questions: list, savedId: fresh ? null : currentExam.savedId });
  else { currentExam.questions = C.normalizeAll(qs.concat(list)); dirty = true; refreshAll(); }
  showToast(`${list.length}問をテストに加えました（全部で${currentExam.questions.length}問）`);
}
document.addEventListener('DOMContentLoaded', () => {
  $('sim-type').innerHTML = '<option value="">おまかせ</option>' + Object.entries(C.TYPES).filter(([k]) => k !== 'mark').map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('sim-level').innerHTML = levelOptions(0);
  on('btn-sim', runSimilar); on('btn-sim-add', () => takeSim(false)); on('btn-sim-new', () => takeSim(true)); on('btn-sim-close', () => $('modal-sim').classList.remove('show'));
  $('sim-result').addEventListener('change', e => { const i = e.target.dataset.sim; if (i !== undefined) { simList[i].on = e.target.checked; e.target.closest('.sim-item').classList.toggle('on', e.target.checked); updateSimButtons(); } });
  on('btn-sim-prompt', async () => {
    const t = C.aiPrompt(simBase, { count: Math.max(1, parseInt($('sim-count').value, 10) || 3), type: $('sim-type').value, level: Number($('sim-level').value) });
    try { await navigator.clipboard.writeText(t); showToast('依頼文をコピーしました。Geminiなどに貼り付けてください', 6000); } catch (e) { $('sim-ai-text').value = t; $('sim-ai-text').select(); showToast('下の欄に依頼文を出しました。コピーして使ってください', 6000); }
  });
  on('btn-sim-read', () => {
    const t = $('sim-ai-text').value.replace(/^```.*$/gm, '').replace(/\*\*/g, ''), qs = C.parseRawText(t); if (!qs.length) throw new Error('問題を読み取れませんでした。AIの返事をそのまま全部貼り付けてください。');
    qs.forEach(q => { q.topic = q.topic || simBase.topic; q.source = 'AI作成'; });
    simList = qs.map(q => ({ how: 'ai', note: '正解が合っているか、必ず確かめてください', q, on: true })); renderSim(); showToast(`${qs.length}問を読み取りました`);
  });
});
