/* 用紙の作成（A4プレビュー・印刷・HTML・Word・ZIP） */
let previewForm = 'Form-A', previewSheet = 'exam';
const SHEETS = { exam: '問題用紙', ans: '解答用紙', model: '模範解答' };
const FORM_NAMES = { 'Form-A': 'A日程', 'Form-B': 'B日程', 追試: '追試' };
const IMG_W = { small: 45, medium: 70, large: 95 };

function bySection(qs) { const m = new Map(); qs.forEach(q => { if (!m.has(q.section)) m.set(q.section, []); m.get(q.section).push(q); }); return [...m.entries()].sort((a, b) => a[0] - b[0]); }
const totalOf = qs => qs.reduce((s, q) => s + q.points, 0);
// 解答用紙の枠（1問に複数の答えがある形式は枠を分ける）
function answerSlots(q) {
  if (q.type === 'fill') return C.parseFill(q.text).blanks.map((_, i) => C.KANA[i] || String(i + 1));
  if (q.type === 'mark') return q.marks.reduce((a, m) => a.concat(m.labels), []);
  return [''];
}

function sheetBody(title, date, form, sheet, qs) {
  const e = escapeHtml, total = totalOf(qs);
  let h = `<div class="exam-header-grid"><div><div class="exam-main-title">${e(title)} 【${SHEETS[sheet]}】</div><div class="exam-sub-info">${e(date)}　${FORM_NAMES[form]}</div></div>
    <div class="exam-name-box"><div style="font-size:11px;text-align:right">${total}点満点</div><div class="fields"><span>　年　組　番</span><span>氏名　　　　　　　　　　</span>${sheet === 'exam' ? '' : '<span style="border-left:1px solid #000;padding-left:8px">得点　　　</span>'}</div></div></div>`;
  if (!qs.length) return h + '<div style="text-align:center;padding:60px 0;color:#64748B">問題がありません。</div>';
  if (sheet === 'exam') {
    bySection(qs).forEach(([sec, list]) => {
      h += `<div class="exam-section-title">第${sec}問 （${totalOf(list)}点）</div>`;
      list.forEach(q => {
        if (q.lead) h += `<div class="exam-lead">${e(q.lead)}</div>`;
        h += `<div class="exam-question-item"><div class="exam-q-text"><strong>問${q.subNo}</strong>　${e(C.displayText(q))}<span style="font-size:11px;color:#6B7280">（${q.points}点）</span></div>`;
        if (q.image && q.imageVisible !== false) h += `<div class="exam-q-image-box"><img src="${e(q.image)}" alt="" style="width:${IMG_W[q.imageSize] || 70}%"></div>`;
        if (q.type === 'choice' || q.type === 'multi') h += `<div class="exam-options-grid">${q.options.map((o, i) => `<div><strong>${C.optLabel(i)}</strong>　${e(o)}</div>`).join('')}</div>`;
        q.groups.forEach(g => { h += `<div class="exam-group"><b>${e(g.labels.join('・'))} の解答群</b><div class="exam-options-grid">${g.options.map((o, i) => `<div>${C.groupMark(g, i)}　${e(o)}</div>`).join('')}</div></div>`; });
        if (form === '追試' && q.hint) h += `<div class="exam-hint-tag">ヒント：${e(q.hint)}</div>`;
        h += '</div>';
      });
    });
    return h;
  }
  const model = sheet === 'model';
  bySection(qs).forEach(([sec, list]) => {
    h += `<div class="exam-section-title">第${sec}問</div><div class="ans-grid">`;
    list.forEach(q => {
      const wide = q.type === 'text' || model;
      h += `<div class="ans-cell${wide ? ' wide' : ''}"><span class="ans-no">問${q.subNo}<small>（${q.points}点）</small></span>`;
      if (model) h += `<span class="ans-red">${e(C.answerText(q)) || '（正解が未設定です）'}${q.hint ? `<small>解説：${e(q.hint)}</small>` : ''}</span>`;
      else answerSlots(q).forEach(s => { h += `<span class="ans-box${q.type === 'text' ? ' tall' : ''}">${s ? `<small>${s}</small>` : ''}</span>`; });
      h += '</div>';
    });
    h += '</div>';
  });
  return h;
}
const SHEET_CSS = `
.sheet-font{font-family:"Yu Mincho","Hiragino Mincho ProN","MS Mincho",serif;color:#000;font-size:13.5px;line-height:1.6}
.exam-header-grid{display:grid;grid-template-columns:1fr auto;gap:12px;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:16px}
.exam-main-title{font-size:19px;font-weight:bold}.exam-sub-info{font-size:12px;margin-top:4px}
.exam-name-box{border:1px solid #000;padding:4px 12px;min-width:240px}.exam-name-box .fields{display:flex;gap:14px;justify-content:space-between;font-size:12px;margin-top:8px}
.exam-section-title{font-size:15px;font-weight:bold;margin:18px 0 8px;padding:2px 6px;background:#f0f0f0;border-left:4px solid #333;break-after:avoid}
.exam-question-item{margin-bottom:14px;break-inside:avoid}.exam-q-text,.exam-lead{margin-bottom:6px;white-space:pre-wrap;overflow-wrap:anywhere}
.exam-q-image-box{margin:8px 0 12px;text-align:center}.exam-q-image-box img{height:auto}
.exam-options-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:4px 12px;padding-left:18px;font-family:sans-serif;font-size:12.5px;overflow-wrap:anywhere}
.exam-group{padding-left:14px;margin:4px 0 8px;font-family:sans-serif;font-size:12.5px}
.exam-hint-tag{display:inline-block;font-size:11.5px;background:#EEE;color:#222;padding:2px 8px;border-radius:4px;margin:4px 0 0 18px;font-family:sans-serif}
.ans-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px}.ans-cell{display:flex;align-items:stretch;gap:4px;break-inside:avoid;font-family:sans-serif}.ans-cell.wide{grid-column:1/-1}
.ans-no{width:92px;font-weight:bold;align-self:center;flex:none}.ans-no small{font-weight:normal;font-size:11px;color:#555}
.ans-box{flex:1;min-width:0;height:32px;border:1px solid #333;padding:1px 4px}.ans-box.tall{height:110px}.ans-box small{font-size:10px;color:#555}
.ans-red{color:#DC2626;font-weight:bold;border-bottom:1px dashed #FCA5A5;flex:1;padding:2px 0;white-space:pre-wrap;overflow-wrap:anywhere}.ans-red small{display:block;color:#444;font-weight:normal;font-size:11.5px}`;

function standaloneHtml(title, date, form, sheet, qs) {
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${escapeHtml(title)}_${FORM_NAMES[form]}_${SHEETS[sheet]}</title><style>
body{background:#F4F6F9;margin:0;padding:20px}.sheet{width:210mm;min-height:297mm;margin:0 auto;background:#fff;padding:16mm;box-sizing:border-box;box-shadow:0 2px 8px rgba(0,0,0,.15)}${SHEET_CSS}
@page{size:A4;margin:14mm}@media print{body{background:#fff;padding:0}.sheet{box-shadow:none;width:auto;min-height:0;padding:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div class="sheet sheet-font">${sheetBody(title, date, form, sheet, qs)}</div></body></html>`;
}
const sheetTitle = () => $('input-exam-title').value.trim() || '無題のテスト';
function renderPreviewSheet() { $('rendered-a4-sheet').innerHTML = sheetBody(sheetTitle(), $('input-exam-date').value, previewForm, previewSheet, makeForm(previewForm)); }

// ---------------------------------------------------------------- Word
async function buildDocx(title, date, form, sheet, qs) {
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ImageRun, HeightRule, VerticalAlign } = docx;
  const FONT = { ascii: 'Yu Gothic', eastAsia: 'Yu Gothic', hAnsi: 'Yu Gothic' };
  const runs = (text, o) => String(text).split('\n').map((t, i) => new TextRun(Object.assign({ text: t, size: 21, font: FONT, break: i ? 1 : 0 }, o)));
  const p = (children, o) => new Paragraph(Object.assign({ children, spacing: { after: 100 } }, o));
  const kids = [p(runs(`${title}　【${SHEETS[sheet]}】`, { bold: true, size: 30 })), p(runs(`${date}　${FORM_NAMES[form]}　${totalOf(qs)}点満点`, { size: 19 })),
    p(runs('　　年　　組　　番　　氏名　　　　　　　　　　　　　　' + (sheet === 'exam' ? '' : '得点　　　　　'), { size: 21, underline: {} }), { spacing: { after: 260 } })];
  for (const [sec, list] of bySection(qs)) {
    kids.push(p(runs(`第${sec}問${sheet === 'exam' ? `　（${totalOf(list)}点）` : ''}`, { bold: true, size: 24 }), { spacing: { before: 200, after: 120 }, keepNext: true }));
    if (sheet === 'exam') {
      for (const q of list) {
        if (q.lead) kids.push(p(runs(q.lead)));
        kids.push(p([...runs(`問${q.subNo}　`, { bold: true }), ...runs(C.displayText(q)), ...runs(`（${q.points}点）`, { size: 17, color: '666666' })], { keepLines: true }));
        if (q.image && q.imageVisible !== false) {
          const im = await loadImage(q.image), w = Math.round(600 * (IMG_W[q.imageSize] || 70) / 100), h = Math.round(w * im.naturalHeight / im.naturalWidth), k = Math.min(1, 800 / h);
          kids.push(p([new ImageRun({ data: await (await fetch(q.image)).arrayBuffer(), transformation: { width: Math.round(w * k), height: Math.round(h * k) } })]));
        }
        if (q.type === 'choice' || q.type === 'multi') q.options.forEach((o, i) => kids.push(p(runs(`${C.optLabel(i)}　${o}`), { indent: { left: 420 }, spacing: { after: 30 } })));
        q.groups.forEach(g => { kids.push(p(runs(`${g.labels.join('・')} の解答群`, { bold: true, size: 19 }), { indent: { left: 300 } })); g.options.forEach((o, i) => kids.push(p(runs(`${C.groupMark(g, i)}　${o}`), { indent: { left: 420 }, spacing: { after: 30 } }))); });
        if (form === '追試' && q.hint) kids.push(p(runs(`ヒント：${q.hint}`, { size: 18, color: '555555' }), { indent: { left: 420 } }));
        kids.push(p([], { spacing: { after: 60 } }));
      }
    } else {
      const cell = (children, w) => new TableCell({ children, width: { size: w, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, margins: { top: 60, bottom: 60, left: 100, right: 100 } });
      const rows = [];
      list.forEach(q => {
        const head = `問${q.subNo}（${q.points}点）`;
        if (sheet === 'model') rows.push(new TableRow({ cantSplit: true, children: [cell([p(runs(head, { bold: true }), { spacing: { after: 0 } })], 1900), cell([p(runs(C.answerText(q) || '（正解が未設定です）', { bold: true, color: 'DC2626' }), { spacing: { after: 0 } }), ...(q.hint ? [p(runs(`解説：${q.hint}`, { size: 18, color: '444444' }), { spacing: { after: 0 } })] : [])], 7700)] }));
        else answerSlots(q).forEach((s, i) => rows.push(new TableRow({ cantSplit: true, height: { value: q.type === 'text' ? 1900 : 480, rule: HeightRule.ATLEAST }, children: [cell([p(runs(i ? s : head + (s ? `　${s}` : ''), { bold: !i }), { spacing: { after: 0 }, alignment: i ? 'right' : 'left' })], 1900), cell([p([])], 7700)] })));
      });
      kids.push(new Table({ rows, width: { size: 9600, type: WidthType.DXA }, columnWidths: [1900, 7700] }));
    }
  }
  return Packer.toBlob(new Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } }, children: kids }] }));
}

async function exportZip() {
  const qs = currentExam.questions; if (!qs.length) throw new Error('問題がありません。');
  const forms = [['chk-export-a', 'Form-A'], ['chk-export-b', 'Form-B'], ['chk-export-re', '追試']].filter(([id]) => $(id).checked).map(x => x[1]);
  const word = $('chk-fmt-docx').checked, html = $('chk-fmt-html').checked;
  if (!forms.length || !(word || html)) throw new Error('日程とファイル形式を1つ以上選んでください。');
  const issues = C.validate(qs); if (issues.length && !confirm(`確認が必要な点が${issues.length}件あります（${issues[0].label}：${issues[0].message} など）。このまま出力しますか？`)) return;
  showToast('ファイルを作成中…', 60000); await Promise.all(['jszip', 'filesaver', ...(word ? ['docx'] : [])].map(lib));
  const zip = new JSZip(), title = sheetTitle(), date = $('input-exam-date').value, base = safeName(title);
  for (const form of forms) {
    const list = makeForm(form), dir = zip.folder(`${base}_${FORM_NAMES[form]}`); let n = 1;
    for (const s of Object.keys(SHEETS)) {
      const name = `0${n++}_${SHEETS[s]}_${FORM_NAMES[form]}`;
      if (html) dir.file(name + '.html', standaloneHtml(title, date, form, s, list));
      if (word) dir.file(name + '.docx', await buildDocx(title, date, form, s, list));
    }
  }
  saveAs(await zip.generateAsync({ type: 'blob' }), `${base}_${new Date().toLocaleDateString('sv').replace(/-/g, '')}.zip`);
  showToast('ZIPファイルを出力しました');
}

document.addEventListener('DOMContentLoaded', () => {
  const st = document.createElement('style'); st.textContent = SHEET_CSS; document.head.appendChild(st);
  $('rendered-a4-sheet').classList.add('sheet-font');
  const pills = (id, key, set) => $(id).addEventListener('click', e => { const b = e.target.closest('.pill-btn'); if (!b) return; $(id).querySelectorAll('.pill-btn').forEach(x => x.classList.toggle('active', x === b)); set(b.dataset[key]); renderPreviewSheet(); });
  pills('preview-form-pills', 'form', v => { previewForm = v; }); pills('preview-sheet-pills', 'sheet', v => { previewSheet = v; });
  on('btn-export-zip', exportZip);
  on('btn-execute-remake', () => { remakeSeed = C.uid(); dirty = true; if (previewForm === 'Form-A') document.querySelector('#preview-form-pills [data-form="Form-B"]').click(); showTab('tab-preview'); showToast('B日程・追試を新しい内容で作り直しました'); });
  ['chk-opt-shuffle', 'chk-opt-num', 'chk-opt-slide', 'chk-opt-phrase', 'chk-opt-relief'].forEach(id => $(id).addEventListener('change', () => { if ($('tab-preview').classList.contains('active')) renderPreviewSheet(); }));
  on('btn-print-preview', async () => { // 用紙だけを別枠で印刷する
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; f.id = 'print-frame';
    const old = $('print-frame'); if (old) old.remove();
    f.srcdoc = standaloneHtml(sheetTitle(), $('input-exam-date').value, previewForm, previewSheet, makeForm(previewForm));
    await new Promise(r => { f.onload = r; document.body.appendChild(f); });
    await Promise.all([...f.contentDocument.images].map(i => i.decode().catch(() => {})));
    f.contentWindow.focus(); f.contentWindow.print();
  });
});
