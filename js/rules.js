/* 改正・旧用語チェック（編集中のテスト、年度ごとの確認、まとめて点検、辞書） */
let patrolHits = [];

function patrolRow(p, i, withCheck) {
  return `<tr>${withCheck ? `<td><input type="checkbox" class="patrol-chk" data-i="${i}" ${p.action === 'replace' ? 'checked' : ''} ${p.newWord ? '' : 'disabled'} aria-label="選択"></td>` : ''}
    <td class="strong">${escapeHtml(p.where)}${p.count > 1 ? ` ×${p.count}` : ''}<div class="small muted">…${escapeHtml(p.around)}…</div></td>
    <td><span class="old-word">${escapeHtml(p.oldWord)}</span></td>
    <td>${p.newWord ? `<span class="new-word">${escapeHtml(p.newWord)}</span>` : '<span class="muted">内容を見て手で直す</span>'}</td>
    <td class="small">${p.action === 'review' ? '<span class="tag warn">要確認</span> ' : ''}${p.effectiveDate ? `<span class="tag">${escapeHtml(p.effectiveDate)}</span> ` : ''}${p.warn ? `<b>${escapeHtml(p.warn)}。</b>` : ''}${escapeHtml(p.note)}${p.sourceUrl ? ` <a href="${escapeHtml(p.sourceUrl)}" target="_blank" rel="noopener">公式</a>` : ''}</td></tr>`;
}
function runPatrolScan() {
  patrolHits = C.scanQuestions(currentExam.questions, rules);
  const n = patrolHits.length, b = $('patrol-count-badge'), has = currentExam.questions.length;
  b.textContent = !has ? '' : n ? `${n}件` : '該当なし'; b.hidden = !has; b.className = 'count-badge ' + (n ? 'ng' : 'ok');
  $('patrol-empty-msg').hidden = !!n; $('patrol-table').hidden = !n;
  $('patrol-empty-msg').textContent = has ? '辞書にある改正点・旧用語は見つかりませんでした。' : '問題を作るか読み込むと、自動でチェックします。';
  $('btn-apply-patches').disabled = !patrolHits.some(p => p.newWord);
  $('patrol-tbody').innerHTML = patrolHits.map((p, i) => patrolRow(p, i, true)).join('');
  $('patrol-check-all').checked = false;
}

async function loadRules() {
  rules = await api('/rules');
  $('rules-tbody').innerHTML = rules.map(r => `<tr>
    <td><input type="checkbox" data-toggle="${r.id}" ${r.enabled ? 'checked' : ''} aria-label="有効"></td>
    <td><span class="tag">${escapeHtml(r.category)}</span></td><td class="old-word">${escapeHtml(r.oldWord)}</td>
    <td>${r.newWord ? `<span class="new-word">${escapeHtml(r.newWord)}</span>` : ''} ${r.action === 'review' ? '<span class="tag warn">要確認</span>' : ''}</td>
    <td class="small">${escapeHtml(r.effectiveDate || '')}</td><td class="small muted">${escapeHtml(r.note || '')}${r.sourceUrl ? ` <a href="${escapeHtml(r.sourceUrl)}" target="_blank" rel="noopener">公式</a>` : ''}</td>
    <td class="right"><button class="btn btn-outline btn-sm btn-ng" data-del="${r.id}">削除</button></td></tr>`).join('');
}

async function loadAmendments(year) {
  const d = await api('/amendments' + (year ? '?year=' + year : ''));
  const sel = $('amend-year');
  sel.innerHTML = [d.current + 1, d.current, d.current - 1, d.current - 2].map(y => `<option value="${y}" ${y === d.year ? 'selected' : ''}>${C.eraYear(y)}年度</option>`).join('');
  const done = d.sources.filter(s => s.check).length, left = d.sources.length - done;
  $('amend-progress').textContent = `${done}/${d.sources.length} 確認済み`; $('amend-progress').className = 'count-badge ' + (left ? 'ng' : 'ok');
  if (d.year === d.current) { $('nav-amend-badge').hidden = !left; $('nav-amend-badge').textContent = left; $('nav-amend-badge').title = '今年度の未確認の件数'; }
  $('amend-tbody').innerHTML = d.sources.map(s => `<tr>
    <td><span class="strong">${escapeHtml(s.name)}</span><div class="small muted">${escapeHtml(s.org)}${s.url ? ` ・ <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">公式ページを開く</a>` : ''}</div></td>
    <td class="small">${escapeHtml(s.look)}</td>
    <td>${s.check ? `<span class="tag ${s.check.result === 'none' ? 'ok' : 'blue'}">${s.check.result === 'none' ? '変更なし' : '変更あり・辞書に反映'}</span> <span class="small muted">${fmtDate(s.check.checkedAt)}</span> <button class="btn btn-outline btn-sm" data-key="${s.key}" data-res="">取り消す</button>`
      : `<button class="btn btn-outline btn-sm" data-key="${s.key}" data-res="none">変更なし</button> <button class="btn btn-outline btn-sm" data-key="${s.key}" data-res="updated">変更あり・辞書に反映した</button>`}</td></tr>`).join('');
}

async function loadLaws() {
  const d = await api('/laws'), t = new Date().toLocaleDateString('sv');
  $('law-checked').textContent = d.checkedAt ? `最後の確認: ${d.checkedAt}` : 'まだ確認していません';
  const has = d.laws.filter(l => l.revisions.length);
  $('law-list').innerHTML = !has.length ? '<div class="muted center">インターネットにつながると、自動で確認します。</div>' : `<table class="data-table"><thead><tr><th>法律</th><th>最近の改正（施行日）</th><th>これから施行される改正</th></tr></thead><tbody>${has.map(l => { const past = l.revisions.filter(r => r.enforce <= t)[0], next = l.revisions.filter(r => r.enforce > t).reverse(); return `<tr><td class="strong">${escapeHtml(l.name)}<div class="small"><a href="https://laws.e-gov.go.jp/law/${escapeHtml(l.id)}" target="_blank" rel="noopener">条文を開く</a></div></td><td class="small">${past ? `${escapeHtml(past.enforce)}<div class="muted">${escapeHtml(past.amendTitle)}</div>` : '—'}</td><td class="small">${next.map(r => `${escapeHtml(r.enforce)}${r.tentative ? 'まで' : ''} <span class="muted">${escapeHtml(r.amendTitle)}</span>`).join('<br>') || '—'}</td></tr>`; }).join('')}</tbody></table>`;
}
window.addEventListener('load', () => setTimeout(() => api('/laws/sync', { json: {} }).then(r => { if (r.added) showToast(`情報に関わる法律の改正が${r.added}件見つかりました。「改正チェック」で確認できます`, 9000); }).catch(e => console.warn(e.message)), 1000));

document.addEventListener('DOMContentLoaded', () => {
  on('btn-law-sync', async () => { await api('/laws/sync', { json: { force: true } }); await loadLaws(); showToast('法律の改正を確認しました'); });
  viewHooks.rules = async () => { await loadLaws(); await loadRules(); await loadAmendments(Number($('amend-year').value) || undefined); };
  $('patrol-check-all').addEventListener('change', e => document.querySelectorAll('.patrol-chk:not(:disabled)').forEach(c => { c.checked = e.target.checked; }));
  on('btn-apply-patches', () => {
    const sel = [...document.querySelectorAll('.patrol-chk:checked')].map(c => patrolHits[c.dataset.i]);
    if (!sel.length) return showToast('直す箇所を選んでください');
    const n = sel.filter(p => { const ok = C.applyPatch(currentExam.questions, p); if (ok) delete currentExam.questions[p.qIndex].gen; return ok; }).length;
    dirty = true; refreshAll(); showToast(`${n}か所を最新の表記に直しました`);
  });
  $('rules-tbody').addEventListener('click', async e => { const id = e.target.dataset.del; if (id && confirm('この辞書ルールを削除しますか？')) { await api('/rules/' + id, { method: 'DELETE' }); await loadRules(); runPatrolScan(); } });
  $('rules-tbody').addEventListener('change', async e => { const id = e.target.dataset.toggle; if (id) { try { await api('/rules/' + id, { method: 'PUT', json: { enabled: e.target.checked } }); } catch (x) { showToast(x.message); } await loadRules(); runPatrolScan(); } });
  on('btn-add-rule', async () => {
    await api('/rules', { json: { category: $('new-rule-cat').value, oldWord: $('new-rule-old').value, newWord: $('new-rule-new').value, effectiveDate: $('new-rule-date').value, action: $('new-rule-action').value, note: $('new-rule-note').value } });
    ['new-rule-old', 'new-rule-new', 'new-rule-date', 'new-rule-note'].forEach(i => { $(i).value = ''; });
    await loadRules(); runPatrolScan(); showToast('辞書に追加しました');
  });
  on('btn-reset-rules', async () => { if (confirm('自分で追加したルールも消えて、初期の辞書に戻ります。よいですか？')) { await api('/rules/reset', { json: {} }); await loadRules(); runPatrolScan(); showToast('初期の辞書に戻しました'); } });
  on('btn-export-rules', () => downloadBlob(new Blob([JSON.stringify(rules.map(({ id, createdAt, ...r }) => r), null, 2)], { type: 'application/json' }), `testpatch_rules_${new Date().toLocaleDateString('sv')}.json`));
  on('btn-import-rules', () => $('file-import-rules').click());
  on('file-import-rules', async (e, el) => {
    const f = el.files[0]; el.value = ''; if (!f) return;
    let d; try { d = JSON.parse(await f.text()); } catch (x) { throw new Error('辞書ファイルを読み取れませんでした。'); }
    const r = await api('/rules/import', { json: Array.isArray(d) ? d : d.rules }); await loadRules(); runPatrolScan(); showToast(`${r.count}件を辞書に取り込みました`);
  }, 'change');
  $('amend-year').addEventListener('change', e => loadAmendments(Number(e.target.value)).catch(x => showToast(x.message)));
  $('amend-tbody').addEventListener('click', async e => {
    const b = e.target.closest('button[data-key]'); if (!b) return;
    const y = Number($('amend-year').value);
    try { await api('/amendments/check', { json: { fiscalYear: y, sourceKey: b.dataset.key, result: b.dataset.res } }); await loadAmendments(y); } catch (x) { showToast(x.message); }
  });
  on('btn-scan-all', async () => {
    const list = await api('/amendments/scan-all'), hit = list.filter(t => t.hits.length);
    $('scan-all-result').innerHTML = !list.length ? '<div class="muted center">保存したテストや過去問がまだありません。</div>'
      : `<p class="mb">${list.length}件を点検し、${hit.length}件で見つかりました。</p>` + hit.map(t => `<div class="mb"><div class="row between mb-s"><span class="strong">${escapeHtml(t.title)}（${t.hits.length}か所）</span>${t.kind === 'saved' ? `<button class="btn btn-outline btn-sm" data-open="${t.id}">開いて直す</button>` : ''}</div>
        <table class="data-table"><tbody>${t.hits.map((p, i) => patrolRow(p, i, false)).join('')}</tbody></table></div>`).join('');
  });
  $('scan-all-result').addEventListener('click', e => { if (e.target.dataset.open) openSaved(e.target.dataset.open).catch(x => showToast(x.message)); });
});
