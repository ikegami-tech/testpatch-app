/* 問題エディタ（形式ごとの入力欄、画像、テキスト一括編集） */
const joinLines = a => a.join('\n');
const splitLines = v => v.split('\n').map(s => s.trim()).filter(Boolean);

function renderIssues() {
  const list = C.validate(currentExam.questions);
  document.querySelectorAll('.question-edit-card').forEach(c => c.classList.toggle('has-issue', list.some(v => v.index === Number(c.dataset.i))));
  $('validate-box').innerHTML = list.length ? `<div class="issue-box"><b>確認が必要な問題が${new Set(list.map(v => v.index)).size}問あります</b><br>${list.slice(0, 12).map(v => `<a data-jump="${v.index}">${escapeHtml(v.label)}</a> ${escapeHtml(v.message)}`).join('<br>')}${list.length > 12 ? `<br>ほか${list.length - 12}件` : ''}</div>` : '';
}

function typeFields(q, i) {
  const area = (k, label, value, ph) => `<div class="form-group mt-s"><label class="form-label">${label}</label><textarea class="form-textarea" rows="3" data-i="${i}" data-k="${k}" placeholder="${ph || ''}">${escapeHtml(value)}</textarea></div>`;
  switch (q.type) {
    case 'choice': case 'multi': return `<div class="form-label mt-s mb-s">選択肢（${q.type === 'choice' ? '正解を1つ' : '正解をすべて'}選ぶ）</div><div class="opt-grid">${q.options.map((o, k) => `
      <div class="opt-row"><input type="${q.type === 'choice' ? 'radio' : 'checkbox'}" name="ok-${i}" data-i="${i}" data-correct="${k}" ${q.correct.includes(k) ? 'checked' : ''} aria-label="正解にする"><b>${C.optLabel(k)}</b>
      <input type="text" class="form-input" data-i="${i}" data-opt="${k}" value="${escapeHtml(o)}" aria-label="選択肢${C.optLabel(k)}"><button class="btn btn-outline btn-sm" data-act="rmopt" data-i="${i}" data-n="${k}" aria-label="選択肢を削除">×</button></div>`).join('')}</div>
      <div class="row mt-s"><button class="btn btn-outline btn-sm" data-act="addopt" data-i="${i}">＋ 選択肢</button></div>`;
    case 'fill': return `<div class="small muted mt-s">答えにする語を <b>[[ ]]</b> で囲みます。別解は [[画素|ピクセル]]。B日程で空欄にしてもよい語は <b>{{ }}</b> で囲みます。</div>
      <div class="row mt-s"><button class="btn btn-outline btn-sm" data-act="wrap" data-i="${i}" data-n="blank">選んだ文字を空欄にする</button><button class="btn btn-outline btn-sm" data-act="wrap" data-i="${i}" data-n="spare">選んだ文字を入替候補にする</button><span class="small" data-fillinfo="${i}">${fillInfo(q)}</span></div>`;
    case 'short': return area('answers', '正解（1行に1つ。別の答え方も正解にするときは行を足す）', joinLines(q.answers));
    case 'text': return area('keywords', '採点のポイント（1行に1つ。模範解答の用紙に印刷）', joinLines(q.keywords)) + area('modelAnswer', '模範解答', q.modelAnswer);
    case 'mark': return `${q.groups.map((g, gi) => `<div class="form-group mt-s"><div class="row"><input type="text" class="form-input q-num" data-i="${i}" data-glabels="${gi}" value="${escapeHtml(g.labels.join('・'))}" aria-label="解答記号"><label class="form-label">の解答群（1行に1つ。上から ${C.groupMark(g, 0)}、${C.groupMark(g, 1)}…）</label>${g.uncertain ? `<span class="tag warn">番号を読み取れていません</span><button class="btn btn-outline btn-sm" data-act="okgroup" data-i="${i}" data-n="${gi}">元PDFと見比べて正しかった</button>` : ''}</div><textarea class="form-textarea" rows="${Math.min(8, Math.max(3, g.options.length))}" data-i="${i}" data-group="${gi}">${escapeHtml(joinLines(g.options))}</textarea></div>`).join('')}
      <div class="form-group mt-s"><label class="form-label">正解（例: ア=3(2点), イ-ウ=1-4(4点)。「-」でつなぐと順不同）</label><input type="text" class="form-input" data-i="${i}" data-k="marks" value="${escapeHtml(C.marksToText(q.marks))}"></div>
      <div class="row mt-s"><button class="btn btn-outline btn-sm" data-act="addgroup" data-i="${i}">＋ 解答群</button></div>`;
  }
  return '';
}
function fillInfo(q) { const n = C.parseFill(q.text).blanks.length; return `空欄 ${n}か所`; }

function cardHtml(q, i) {
  const n = currentExam.questions.length;
  return `<div class="question-edit-card" data-i="${i}">
    <div class="question-edit-header">
      <div class="row wrap">
        <span class="small">大問</span><input type="number" min="1" class="form-input q-num" data-i="${i}" data-k="section" value="${q.section}" aria-label="大問">
        <span class="small">問</span><input type="number" min="1" class="form-input q-num" data-i="${i}" data-k="subNo" value="${q.subNo}" aria-label="小問">
        <select class="form-select select-sm" data-i="${i}" data-k="type" aria-label="問題形式">${Object.entries(C.TYPES).map(([k, v]) => `<option value="${k}" ${k === q.type ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <span class="small">配点</span><input type="number" min="0" class="form-input q-num" data-i="${i}" data-k="points" value="${q.points}" aria-label="配点">
        <select class="form-select select-sm" data-i="${i}" data-k="level" aria-label="難易度">${Object.entries(C.LEVELS).map(([k, v]) => `<option value="${k}" ${Number(k) === C.levelOf(q) ? 'selected' : ''}>${v}</option>`).join('')}</select>
        ${q.topic ? `<span class="tag">${escapeHtml(q.topic)}</span>` : ''}${q.source ? `<span class="tag">${escapeHtml(q.source)}</span>` : ''}
      </div>
      <div class="row">
        <button class="btn btn-outline btn-sm" data-act="up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="上へ">↑</button><button class="btn btn-outline btn-sm" data-act="down" data-i="${i}" ${i < n - 1 ? '' : 'disabled'} aria-label="下へ">↓</button>
        <button class="btn btn-outline btn-sm" data-act="sim" data-i="${i}">これをもとに作る</button><button class="btn btn-outline btn-sm" data-act="dup" data-i="${i}">複製</button><button class="btn btn-outline btn-sm" data-act="bank" data-i="${i}">自作問題に登録</button><button class="btn btn-outline btn-sm btn-ng" data-act="del" data-i="${i}">削除</button>
      </div>
    </div>
    ${q.lead ? `<div class="form-group mb-s"><label class="form-label">リード文（この問題の前に印刷）</label><textarea class="form-textarea" rows="3" data-i="${i}" data-k="lead">${escapeHtml(q.lead)}</textarea></div>` : ''}
    <textarea class="form-textarea q-text" rows="${Math.min(14, Math.max(3, q.text.split('\n').length + 1))}" data-i="${i}" data-k="text" placeholder="問題文" aria-label="問題文">${escapeHtml(q.text)}</textarea>
    ${typeFields(q, i)}
    ${amendHtml(q)}
    ${(q.doubts || []).length ? `<div class="issue-box mt-s"><b>読み取りに迷った箇所</b>（数字や記号の抜けがないか、元のページと見比べてください）<ul>${q.doubts.map(d => `<li>${d.page}ページ：${escapeHtml(d.s)}</li>`).join('')}</ul><div class="row">${[...new Set(q.doubts.map(d => d.page))].map(p => `<button class="btn btn-outline btn-sm" data-act="view" data-i="${i}" data-n="${p}">${p}ページを見る</button>`).join('')}<button class="btn btn-outline btn-sm" data-act="okdoubt" data-i="${i}">確認した</button></div></div>` : ''}
    <div class="grid-2 mt-s">
      <div class="form-group"><label class="form-label">ヒント・解説（追試で表示、模範解答に印刷）</label><input type="text" class="form-input" data-i="${i}" data-k="hint" value="${escapeHtml(q.hint)}"></div>
      <div class="form-group"><label class="form-label">図・画像</label><div class="row wrap">
        <label class="btn btn-outline btn-sm">画像を選ぶ<input type="file" accept="image/png,image/jpeg" hidden data-i="${i}" data-img></label>
        ${pageSource(q) ? `<button class="btn btn-outline btn-sm" data-act="page" data-i="${i}">元PDFの${q.pageNum}ページから切り抜く</button>` : ''}
        ${q.image ? `<button class="btn btn-outline btn-sm" data-act="crop" data-i="${i}">切り抜く</button><select class="form-select select-sm" data-i="${i}" data-k="imageSize" aria-label="画像の大きさ">${[['small', '小'], ['medium', '中'], ['large', '大']].map(([k, v]) => `<option value="${k}" ${(q.imageSize || 'medium') === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn btn-outline btn-sm btn-ng" data-act="rmimg" data-i="${i}">画像を外す</button>` : ''}
      </div></div>
    </div>
    ${q.image ? `<div class="q-img-box mt-s"><img src="${escapeHtml(q.image)}" alt="添付画像">${q.imageKind === 'page' ? '<div class="small muted">ページ全体の画像です。選択肢なども写り込んでいるため、この問題はB日程・追試でも内容を変えません。図だけ切り抜くとリメイクできます。</div>' : ''}</div>` : ''}
  </div>`;
}

function renderQuestionEditor() {
  const qs = currentExam.questions;
  $('editor-questions-list').innerHTML = qs.length ? qs.map(cardHtml).join('') : '<div class="muted center" style="padding:36px">問題がありません。上のボタンで追加するか、「問題を作る」「過去問から選ぶ」から入れてください。</div>';
  renderIssues();
}
function rerenderCard(i) {
  const el = document.querySelector(`.question-edit-card[data-i="${i}"]`);
  if (el) el.outerHTML = cardHtml(currentExam.questions[i], i);
  touched();
}

// 形式を変えたとき、できるだけ入力済みの答えを引き継ぐ
function changeType(q, type) {
  const ans = q.type === 'choice' && q.correct.length ? q.options[q.correct[0]] : q.type === 'short' ? q.answers[0] : '';
  if (q.type === 'fill' && type !== 'fill') { const b = C.parseFill(q.text).blanks[0]; if (type === 'short' && b) q.answers = b; q.text = C.displayText(q); }
  q.type = type;
  if ((type === 'choice' || type === 'multi') && !q.options.length) { q.options = [ans || '', '', '', '']; q.correct = ans ? [0] : []; }
  if (type === 'choice') q.correct = q.correct.slice(0, 1);
  if (type === 'short' && !q.answers.length && ans) q.answers = [ans];
  if (type === 'fill' && !C.parseFill(q.text).blanks.length && ans) q.text += `\n答え: [[${ans}]]`;
  if (type === 'text' && !q.modelAnswer && ans) q.modelAnswer = ans;
  if (type === 'mark' && !q.groups.length) q.groups = [{ labels: ['ア'], options: q.options.length ? q.options.slice() : ['', '', '', ''] }];
  delete q.gen;
}

function addQuestion(type) {
  const qs = currentExam.questions, last = qs[qs.length - 1];
  const q = C.normalizeQuestion({ type, section: last ? last.section : 1, subNo: last ? last.subNo + 1 : 1, points: last ? last.points : 5, options: type === 'choice' || type === 'multi' ? ['', '', '', ''] : [], groups: type === 'mark' ? [{ labels: ['ア'], options: ['', '', '', ''] }] : [] });
  qs.push(q); dirty = true; refreshAll();
  const el = document.querySelector(`.question-edit-card[data-i="${qs.length - 1}"]`); el.scrollIntoView({ block: 'center' }); el.querySelector('.q-text').focus();
}

// ---------------------------------------------------------------- 画像
const pageImages = {}; // 直前に読み込んだPDFのページ画像（保存前の一時置き場）
const pageSource = q => !!(q.pageNum && (q.pageExamId || pageImages[q.pageNum]));
const pageImage = async q => q.pageExamId ? pastPage(q.pageExamId, q.pageNum) : pageImages[q.pageNum];
function loadImage(src) { return new Promise((ok, ng) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ng(new Error('画像を読み込めませんでした。')); im.src = src; }); }
async function toJpeg(src, rect, maxW) {
  const im = await loadImage(src), r = rect || { x: 0, y: 0, w: im.naturalWidth, h: im.naturalHeight };
  const s = Math.min(1, (maxW || 1400) / r.w), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(r.w * s)); c.height = Math.max(1, Math.round(r.h * s));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(im, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
let cropState = null;
async function openCrop(i, src) {
  await loadImage(src); $('crop-img').src = src; $('crop-rect').style.cssText = 'display:none';
  cropState = { i, src, rect: null }; $('modal-crop').classList.add('show');
}

document.addEventListener('DOMContentLoaded', () => {
  $('add-buttons').innerHTML = '<span class="small strong">問題を追加:</span>' + Object.entries(C.TYPES).map(([k, v]) => `<button class="btn btn-outline btn-sm" data-add="${k}">＋ ${v}</button>`).join('');
  $('add-buttons').addEventListener('click', e => { if (e.target.dataset.add) addQuestion(e.target.dataset.add); });
  $('validate-box').addEventListener('click', e => { if (e.target.dataset.jump !== undefined) { showTab('tab-editor'); const c = document.querySelector(`.question-edit-card[data-i="${e.target.dataset.jump}"]`); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); } });

  const list = $('editor-questions-list');
  list.addEventListener('input', e => {
    const d = e.target.dataset, q = currentExam.questions[d.i]; if (!q) return;
    const v = e.target.value;
    if (d.opt !== undefined) q.options[d.opt] = v;
    else if (d.group !== undefined) { delete q.groups[d.group].uncertain; q.groups[d.group].options = v.split('\n').map(s => s.trim()).filter((s, k, a) => s || k < a.length - 1); }
    else if (d.k === 'answers' || d.k === 'keywords') q[d.k] = splitLines(v);
    else if (d.k === 'marks') { q.marks = C.parseMarks(v); delete q.guessed; }
    else if (d.glabels !== undefined) { q.groups[d.glabels].labels = C.parseMarks(v + '=0')[0] ? C.parseMarks(v + '=0')[0].labels : []; }
    else if (d.k === 'points') q.points = Math.max(0, Math.round(Number(v) || 0));
    else if (d.k === 'section' || d.k === 'subNo') q[d.k] = Math.max(1, parseInt(v, 10) || 1);
    else if (d.k === 'text' || d.k === 'lead' || d.k === 'modelAnswer' || d.k === 'hint') { q[d.k] = v; if (d.k === 'text') { delete q.placeholder; const f = document.querySelector(`[data-fillinfo="${d.i}"]`); if (f) f.textContent = fillInfo(q); } }
    else return;
    if (d.k !== 'points' && d.k !== 'section' && d.k !== 'subNo') delete q.gen; // 手で直した問題は自動の数値変更から外す
    touched();
  });
  list.addEventListener('change', async e => {
    const d = e.target.dataset, i = Number(d.i), q = currentExam.questions[i]; if (!q) return;
    if (d.correct !== undefined) {
      const k = Number(d.correct);
      q.correct = q.type === 'choice' ? [k] : (e.target.checked ? [...q.correct, k] : q.correct.filter(x => x !== k)).sort((a, b) => a - b);
      delete q.gen; touched();
    } else if (d.k === 'type') { changeType(q, e.target.value); C.normalizeQuestion(q); rerenderCard(i); }
    else if (d.k === 'level') { q.level = Number(e.target.value); touched(); }
    else if (d.k === 'imageSize') { q.imageSize = e.target.value; touched(); }
    else if (d.k === 'section') { currentExam.questions = C.sortQuestions(currentExam.questions); dirty = true; refreshAll(); }
    else if (d.img !== undefined && e.target.files[0]) {
      const u = URL.createObjectURL(e.target.files[0]);
      try { q.image = await toJpeg(u); q.imageVisible = true; q.imageKind = 'figure'; rerenderCard(i); } catch (x) { showToast(x.message); } finally { URL.revokeObjectURL(u); }
    }
  });
  list.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const i = Number(b.dataset.i), qs = currentExam.questions, q = qs[i], n = Number(b.dataset.n);
    try {
      switch (b.dataset.act) {
        case 'up': case 'down': {
          const j = i + (b.dataset.act === 'up' ? -1 : 1), o = qs[j];
          if (o.section !== q.section) q.section = o.section; // 大問の境目では、まず隣の大問に移る
          else { [qs[i], qs[j]] = [qs[j], qs[i]]; [q.subNo, o.subNo] = [o.subNo, q.subNo]; }
          dirty = true; refreshAll(); break;
        }
        case 'sim': openSimilar(q); break;
        case 'dup': { const c = C.clone(q); c.id = C.uid(); c.subNo++; qs.splice(i + 1, 0, c); dirty = true; refreshAll(); break; }
        case 'del': if (confirm(`第${q.section}問 問${q.subNo} を削除しますか？`)) { qs.splice(i, 1); dirty = true; refreshAll(); } break;
        case 'bank': await api('/bank', { json: q }); showToast('自作問題に登録しました。「問題を作る」の出題元に使えます'); break;
        case 'addopt': q.options.push(''); delete q.gen; rerenderCard(i); break;
        case 'rmopt': q.options.splice(n, 1); q.correct = q.correct.filter(k => k !== n).map(k => k > n ? k - 1 : k); delete q.gen; rerenderCard(i); break;
        case 'addgroup': { const used = q.groups.reduce((a, g) => a.concat(g.labels), []); q.groups.push({ labels: [C.KANA.find(k => !used.includes(k)) || 'ア'], options: ['', '', '', ''] }); rerenderCard(i); break; }
        case 'okgroup': delete q.groups[n].uncertain; rerenderCard(i); break;
        case 'wrap': {
          const t = document.querySelector(`.q-text[data-i="${i}"]`), s = t.selectionStart, en = t.selectionEnd;
          if (s === en) { showToast('先に、問題文の中で空欄にする文字を選んでください'); break; }
          const [l, r] = b.dataset.n === 'blank' ? ['[[', ']]'] : ['{{', '}}'];
          q.text = t.value.slice(0, s) + l + t.value.slice(s, en) + r + t.value.slice(en); delete q.gen; rerenderCard(i); break;
        }
        case 'okdoubt': delete q.doubts; rerenderCard(i); break;
        case 'view': { const src = await pageImage({ ...q, pageNum: n }); if (!src) { showToast('元のページの画像が残っていません。PDFを読み込み直してください'); break; } $('view-img').src = src; $('modal-view').classList.add('show'); break; }
        case 'rmimg': q.image = null; delete q.imageKind; rerenderCard(i); break;
        case 'crop': await openCrop(i, q.image); break;
        case 'page': await openCrop(i, await pageImage(q)); break;
      }
    } catch (x) { console.error(x); showToast(x.message, 7000); }
  });

  // 切り抜き
  const stage = $('crop-stage'); let from = null;
  const pos = e => { const r = $('crop-img').getBoundingClientRect(); return { x: Math.min(r.width, Math.max(0, e.clientX - r.left)), y: Math.min(r.height, Math.max(0, e.clientY - r.top)), W: r.width, H: r.height }; };
  stage.addEventListener('pointerdown', e => { from = pos(e); stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', e => {
    if (!from || !cropState) return; const p = pos(e);
    const r = { x: Math.min(from.x, p.x), y: Math.min(from.y, p.y), w: Math.abs(p.x - from.x), h: Math.abs(p.y - from.y), W: p.W };
    cropState.rect = r; $('crop-rect').style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
  });
  stage.addEventListener('pointerup', () => { from = null; });
  $('modal-view').addEventListener('click', () => $('modal-view').classList.remove('show'));
  on('btn-crop-cancel', () => { cropState = null; $('modal-crop').classList.remove('show'); });
  on('btn-crop-ok', async () => {
    const s = cropState; if (!s) return;
    if (!s.rect || s.rect.w < 8 || s.rect.h < 8) return showToast('使う部分をドラッグで囲んでください');
    const k = $('crop-img').naturalWidth / s.rect.W, q = currentExam.questions[s.i];
    q.image = await toJpeg(s.src, { x: s.rect.x * k, y: s.rect.y * k, w: s.rect.w * k, h: s.rect.h * k }); q.imageKind = 'figure'; q.imageVisible = true;
    cropState = null; $('modal-crop').classList.remove('show'); rerenderCard(s.i);
  });

  on('btn-apply-raw-text', () => {
    const next = C.parseRawText($('raw-text-editor').value), prev = currentExam.questions;
    if (!next.length) throw new Error('問題を読み取れませんでした。「問1.」のように問題番号を付けてください。');
    next.forEach((q, i) => { // テキストに出てこない情報は、同じ番号の問題から引き継ぐ
      const o = prev.find(p => p.section === q.section && p.subNo === q.subNo) || (prev.length === next.length ? prev[i] : null); if (!o) return;
      q.id = o.id; ['image', 'imageKind', 'imageSize', 'imageVisible', 'pageNum', 'pageExamId', 'source'].forEach(k => { if (o[k] !== undefined) q[k] = o[k]; });
      if (o.gen && o.text === q.text && JSON.stringify(o.options) === JSON.stringify(q.options)) q.gen = o.gen;
    });
    currentExam.questions = next; dirty = true; refreshAll(); showToast(`${next.length}問を反映しました`);
  });
});
