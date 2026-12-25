/* データの保存と処理（すべてこのブラウザの中。サーバーは使わない）
   画面の部品は api('/exams') のような呼び方で、ここにある処理を使う */
const Store = (() => {
  const C = TPCore, D = TP_DATA, TABLES = ['settings', 'rules', 'checks', 'past', 'files', 'saved', 'bank', 'templates', 'laws'];
  let dbp = null;
  const open = () => dbp = dbp || new Promise((ok, ng) => {
    let r; try { r = indexedDB.open('testpatch', 1); } catch (e) { return ng(e); }
    r.onupgradeneeded = () => TABLES.forEach(t => r.result.createObjectStore(t, { keyPath: 'id' }));
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
    r.onerror = () => ng(new Error('このブラウザではデータを保存できません。シークレットモードを使っていないか確認してください。'));
  });
  const run = async (tables, mode, fn) => {
    const db = await open(), t = db.transaction(tables, mode); let out;
    const done = new Promise((ok, ng) => { t.oncomplete = ok; t.onabort = t.onerror = () => ng(t.error && t.error.name === 'QuotaExceededError' ? new Error('保存できる容量がいっぱいです。使わないテストや過去問を消してください。') : t.error || new Error('保存に失敗しました')); });
    done.catch(() => {}); out = await fn(...[].concat(tables).map(n => t.objectStore(n))); await done; return out;
  };
  const req = r => new Promise((ok, ng) => { r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
  const all = t => run(t, 'readonly', s => req(s.getAll())), get = (t, id) => run(t, 'readonly', s => req(s.get(id)));
  const put = (t, ...v) => run(t, 'readwrite', s => { v.forEach(x => s.put(x)); }), del = (t, ...ids) => run(t, 'readwrite', s => { ids.forEach(i => s.delete(i)); });
  const replace = (t, list) => run(t, 'readwrite', s => { s.clear(); list.forEach(x => s.put(x)); });
  const setting = async (id, v) => v === undefined ? ((await get('settings', id)) || {}).value : put('settings', { id, value: v });

  const need = (c, m) => { if (!c) throw new Error(m); }, str = (v, max = 200) => String(v === undefined || v === null ? '' : v).trim().slice(0, max);
  const uid = () => 'x' + C.uid(), now = () => new Date().toISOString(), today = () => new Date().toLocaleDateString('sv');
  const http = v => /^https?:\/\//.test(v || '') ? str(v, 500) : '';
  const byNew = (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '');

  // ---------------------------------------------------------------- 辞書
  const rule = r => ({
    id: r.id || uid(), createdAt: r.createdAt || now(), category: str(r.category, 40) || 'カスタム', oldWord: str(r.oldWord), newWord: str(r.newWord), note: str(r.note, 500), enabled: r.enabled !== false,
    action: r.action === 'review' || !str(r.newWord) ? 'review' : 'replace', effectiveDate: /^\d{4}-\d{2}-\d{2}$/.test(r.effectiveDate || '') ? r.effectiveDate : null, sourceUrl: http(r.sourceUrl) || null
  });
  const rules = async on => (await all('rules')).filter(r => !on || r.enabled).sort((a, b) => a.category.localeCompare(b.category, 'ja') || byNew(a, b));

  // ---------------------------------------------------------------- 過去問
  const title = e => `${C.eraYear(e.fiscalYear)}年度 ${e.session}「${e.subject}」`, examDay = e => e.session === '試作問題' ? '2022-11-01' : `${e.fiscalYear}-01-15`;
  const outlineOf = key => (D.outline || {})[key] || null;
  // 最初から分かっていること（番号・分野・難易度・正解・配点）は、問題文を入れる前から使える
  const outlineQs = e => { const o = outlineOf(e.catalogKey); return o ? o.qs.map(x => C.normalizeQuestion({ ...C.clone(x), id: `${e.id}/${x.section}-${x.subNo}-${x.no}`, type: 'mark', text: '', outline: true, pageExamId: e.id })) : []; };
  const pastAll = async () => (await all('past')).sort((a, b) => b.fiscalYear - a.fiscalYear || a.order - b.order);
  const pastOr = async id => { const e = await get('past', id); need(e, '過去問が見つかりません。'); return e; };
  const pastMeta = ({ questions, ...e }) => ({ ...e, title: title(e), questionCount: questions.length, outlineCount: outlineQs(e).length });
  const sourced = e => q => ({ ...q, source: `${title(e)} 第${q.section}問 問${q.subNo}`, examTitle: title(e), pageExamId: e.id, level: C.levelOf(q) });
  async function seed() {
    if (!(await all('rules')).length) await replace('rules', D.patchRules.map(rule));
    const have = new Map((await all('past')).filter(e => e.catalogKey).map(e => [e.catalogKey, e]));
    await put('past', ...D.catalog.map((c, i) => ({ id: c.catalogKey, questions: [], note: '', ...have.get(c.catalogKey), ...c, order: i })));
    await bundled().catch(e => console.warn(e));
    if (!(await all('laws')).length) await put('laws', ...D.laws.map(l => ({ id: l.key, checkedAt: D.lawsAt, revisions: l.revisions })));
  }
  // 大学入試センターの許諾を得て問題文も公開する場合だけ使う（testpatch-spec.md の4章）
  async function bundled() {
    if (!D.bundled || (await all('past')).some(e => e.catalogKey && e.questions.length)) return;
    const r = await fetch('data/kakomon.json'); if (!r.ok) return; const T = (await r.json()).tables.past.filter(e => e.catalogKey && e.questions.length); await put('past', ...T);
  }
  async function savePast(id, questions) { const e = await pastOr(id), qs = C.normalizeAll(questions); C.fillTopics(qs); await put('past', { ...e, questions: qs, updatedAt: now() }); return qs.length; }

  // ---------------------------------------------------------------- 法律の改正（国の法令データベース）
  const day = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '';
  async function syncLaws(force) {
    if (!force && await setting('lawsChecked') === today()) return { checked: false, added: 0 };
    let added = 0;
    for (const law of D.laws) {
      let d; try { const r = await fetch(`https://laws.e-gov.go.jp/api/2/law_revisions/${law.id}?response_format=json`, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw 0; d = await r.json(); } catch (e) { throw new Error('国の法令データベースにつながりませんでした。前回までの内容を使います。'); }
      need(Array.isArray(d.revisions), '国の法令データベースの返事の形が変わっています。');
      const rows = lawRows(d), old = new Set(((await get('laws', law.key)) || { revisions: [] }).revisions.map(r => r.id));
      added += rows.filter(r => !old.has(r.id)).length; await put('laws', { id: law.key, checkedAt: today(), revisions: rows });
    }
    await setting('lawsChecked', today()); return { checked: true, added };
  }
  const lawRows = d => d.revisions.filter(v => v.law_revision_id && day(v.amendment_enforcement_date)).map(v => ({ id: v.law_revision_id, lawTitle: v.law_title || '', amendTitle: v.amendment_law_title || '', enforce: v.amendment_enforcement_date, tentative: /以内において|政令で定める日/.test(v.amendment_enforcement_comment || '') })).sort((a, b) => a.enforce.localeCompare(b.enforce));
  const laws = async () => { const m = new Map((await all('laws')).map(l => [l.id, l])); return D.laws.map(l => ({ ...l, revisions: (m.get(l.key) || l).revisions, checkedAt: (m.get(l.key) || {}).checkedAt || D.lawsAt })); };

  // ---------------------------------------------------------------- 作問
  const rowsOf = rows => (Array.isArray(rows) ? rows : []).map(r => ({ type: r.type, count: Math.min(100, Math.max(0, parseInt(r.count, 10) || 0)), points: Math.min(200, Math.max(0, parseInt(r.points, 10) || 0)), level: Number(r.level) || 0 })).filter(r => C.TYPES[r.type] && r.count > 0);
  const okQ = q => !C.validate([q]).some(v => /未設定|未入力|2つ以上|空欄がありません/.test(v.message));
  async function pool(src, examIds) {
    let p = [];
    if (src.builtin !== false) p = p.concat(D.bank);
    if (src.bank) p = p.concat((await all('bank')).map(b => ({ ...b.q, id: b.id })));
    if (src.past) (await pastAll()).filter(e => !examIds || examIds.includes(e.id)).forEach(e => { p = p.concat(e.questions.map(sourced(e))); });
    return p.map(q => C.normalizeQuestion(C.clone(q))).filter(okQ);
  }
  async function amend(q, day, useDate, R, L) { q.amended = C.amendQuestion(q, R, L, day, useDate); return q; }
  // b: { mode: 'auto'|'rows', count, pastCount, types, rows, level, topics, sources, examIds, useDate, whole, swap, avoid, seed }
  async function make(b) {
    const seed = b.seed || uid(), topics = b.topics || [], src = b.sources || {}, useDate = day(b.useDate) || today(), level = Number(b.level) || 0;
    const R = await rules(true), L = await laws(), exams = (await pastAll()).filter(e => e.questions.length && (b.examIds || []).includes(e.id));
    const info = { shortage: 0, relaxed: 0, swapped: 0, useDate }; let out = [];
    if (b.mode === 'rows') {
      const rows = rowsOf(b.rows); need(rows.length, '問題数を1問以上にしてください。'); need(rows.reduce((s, r) => s + r.count, 0) <= 200, '問題数は200問までにしてください。');
      const r = C.buildExam(rows, await pool({ ...src, past: src.past || rows.some(x => x.type === 'mark') }, b.examIds), { seed, topics, generators: src.builtin !== false }), days = new Map(exams.map(e => [e.id, examDay(e)]));
      out = r.questions; Object.assign(info, { shortage: r.shortage, relaxed: r.relaxed }); for (const q of out) if (q.pageExamId) await amend(q, days.get(q.pageExamId) || '2024-01-15', useDate, R, L);
    } else {
      const total = parseInt(b.count, 10); need(total >= 1 && total <= 100, '問題数は1〜100問で指定してください。');
      const others = src.builtin !== false || src.bank, nPast = !src.past ? 0 : others ? Math.min(total, Math.max(0, parseInt(b.pastCount, 10) || 0)) : total;
      let past = [];
      if (nPast) {
        need(exams.length || others, '過去問の問題文がまだ入っていません。「過去問」の画面で、公式PDFを入れてください。');
        if (exams.length) { const r = C.drawRandom(exams.map(e => ({ id: e.id, title: title(e), day: examDay(e), questions: e.questions })), { count: nPast, useDate, seed, level, topics, whole: b.whole !== false, swap: b.swap !== false, avoid: b.avoid || [], rules: R, laws: L }); past = r.questions; info.swapped = r.swapped; info.pastShort = nPast - past.length; }
        else info.pastShort = nPast;
      }
      const rest = others ? total - past.length : 0;
      if (rest > 0) {
        const types = (b.types && b.types.length ? b.types : ['choice', 'multi', 'fill', 'short']).filter(t => t !== 'mark'), W = { choice: 5, multi: 1, fill: 2, short: 2, text: 1 }, n = C.distribute(rest, types.map(t => W[t] || 1));
        const r = C.buildExam(types.map((t, i) => ({ type: t, count: n[i], points: t === 'text' ? 8 : t === 'choice' ? 4 : 5, level })).filter(x => x.count), await pool({ ...src, past: false }), { seed, topics, generators: src.builtin !== false });
        out = r.questions; info.shortage = r.shortage; info.relaxed = r.relaxed;
      } else if (!others) info.shortage = nPast - past.length;
      const base = Math.max(0, ...out.map(q => q.section)); past.forEach(q => { q.section += base; }); out = out.concat(past);
      need(out.length, '条件に合う問題がありません。難易度や分野の条件をゆるめてください。');
    }
    C.balancePoints(out, b.mode === 'rows' ? 'manual' : 'scale', Math.max(1, parseInt(b.total, 10) || 100));
    return { ...info, questions: out };
  }

  // ---------------------------------------------------------------- 呼び出し口
  const routes = {
    'GET /rules': () => rules(), 'POST /rules': async (p, b) => { const r = rule(b); need(r.oldWord, '検出する古い表記を入力してください。'); await put('rules', r); return r; },
    'PUT /rules/:id': async ([id], b) => { const c = await get('rules', id); need(c, '辞書の行が見つかりません。'); const r = rule({ ...c, ...b }); await put('rules', r); return r; },
    'DELETE /rules/:id': ([id]) => del('rules', id), 'POST /rules/reset': () => replace('rules', D.patchRules.map(rule)),
    'POST /rules/import': async (p, b) => { need(Array.isArray(b) && b.some(r => r && str(r.oldWord)), '辞書のファイルではないようです。'); const d = b.filter(Boolean).map(({ id, ...r }) => rule(r)).filter(r => r.oldWord), w = new Set(d.map(r => r.oldWord)); await replace('rules', (await all('rules')).filter(r => !w.has(r.oldWord)).concat(d)); return { count: d.length }; },
    'GET /amendments': async (p, b, q) => { const year = Number(q.get('year')) || C.fiscalYear(), cs = await all('checks'); return { year, label: C.eraYear(year), current: C.fiscalYear(), sources: D.amendmentSources.map(s => ({ ...s, check: cs.find(c => c.id === `${year}|${s.key}`) || null })) }; },
    'POST /amendments/check': async (p, b) => { const id = `${b.fiscalYear}|${b.sourceKey}`; if (!b.result) return del('checks', id); await put('checks', { id, result: b.result === 'updated' ? 'updated' : 'none', checkedAt: now() }); },
    'GET /amendments/scan-all': async () => {
      const R = await rules(true), bank = await all('bank');
      return [...(await all('saved')).map(e => ({ kind: 'saved', id: e.id, title: e.title, qs: e.data.questions })), ...(await pastAll()).filter(e => e.questions.length).map(e => ({ kind: 'past', id: e.id, title: title(e), qs: e.questions })), ...(bank.length ? [{ kind: 'bank', id: '', title: '自作問題', qs: bank.map(x => x.q) }] : [])]
        .map(({ qs, ...t }) => ({ ...t, count: qs.length, hits: C.scanQuestions(C.normalizeAll(C.clone(qs)), R) }));
    },
    'POST /laws/sync': (p, b) => syncLaws(b && b.force), 'GET /laws': async () => { const l = await laws(); return { checkedAt: l.map(x => x.checkedAt).sort()[0], laws: l.map(({ words, ...x }) => ({ ...x, revisions: x.revisions.slice(-8).reverse() })) }; },
    'GET /past-exams': async () => (await pastAll()).map(pastMeta),
    'POST /past-exams': async (p, b) => { const y = Number(b.fiscalYear); need(Number.isInteger(y) && y >= 1980 && y <= 2100, '年度を西暦で入力してください（例: 2027）。'); need(str(b.session) && str(b.subject), '区分と科目を入力してください。'); const e = { id: uid(), fiscalYear: y, session: str(b.session, 40), subject: str(b.subject, 40), questionUrl: http(b.questionUrl), answerUrl: '', note: '', questions: [], order: 1000 + Date.now() }; await put('past', e); return pastMeta(e); },
    'GET /past-exams/:id': async ([id]) => { const e = await pastOr(id); return { ...pastMeta(e), questions: e.questions }; },
    'PUT /past-exams/:id/questions': async ([id], b) => ({ count: await savePast(id, b.questions) }),
    'DELETE /past-exams/:id': async ([id]) => { const e = await pastOr(id); await del('files', id); return e.catalogKey ? put('past', { ...e, questions: [] }) : del('past', id); },
    // すべての過去問を1問ずつの一覧にする。問題文がまだ無い試験は、分かっている情報だけを出す
    'GET /past-questions': async () => (await pastAll()).flatMap(e => (e.questions.length ? e.questions : outlineQs(e)).map(sourced(e))),
    'GET /builder': async () => ({ templates: [...D.templates.map(t => ({ ...t, builtin: true })), ...(await all('templates')).sort((a, b) => byNew(b, a))], topics: D.topics, exams: (await pastAll()).map(pastMeta).map(e => ({ ...e, current: /^情報I/.test(e.subject) })), counts: { builtin: D.bank.length, terms: D.terms.length, bank: (await all('bank')).length, past: (await pastAll()).reduce((s, e) => s + e.questions.length, 0) } }),
    'POST /templates': async (p, b) => { const rows = rowsOf(b.rows), name = str(b.name, 60); need(name && rows.length, 'テンプレート名と、1行以上の構成が必要です。'); const t = { id: uid(), name, rows, createdAt: now() }; await put('templates', t); return t; },
    'DELETE /templates/:id': ([id]) => del('templates', id),
    'POST /make': (p, b) => make(b),
    'POST /similar': async (p, b) => { const list = C.similar(b.question, { seed: uid(), how: b.how, type: b.type, level: Number(b.level) || 0, count: b.count, pool: await pool({ builtin: true, bank: true, past: true }) }), R = await rules(true), L = await laws(), days = new Map((await pastAll()).map(e => [e.id, examDay(e)])); for (const x of list) if (x.q.pageExamId) await amend(x.q, days.get(x.q.pageExamId) || '2024-01-15', today(), R, L); return list; },
    'GET /bank': async () => (await all('bank')).sort(byNew).map(b => ({ ...b.q, bankId: b.id })),
    'POST /bank': async (p, b) => { const q = C.normalizeQuestion(C.clone(b)); need(q.text.trim(), '問題文が空です。'); q.source = q.source || '自作'; q.topic = q.topic || C.topicOf(q); delete q.bankId; const id = uid(); await put('bank', { id, q, createdAt: now() }); return { id }; },
    'DELETE /bank/:id': ([id]) => del('bank', id),
    'GET /exams': async () => (await all('saved')).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(e => ({ id: e.id, title: e.title, updatedAt: e.updatedAt, count: e.data.questions.length })),
    'GET /exams/:id': async ([id]) => { const e = await get('saved', id); need(e, 'テストが見つかりません。'); return { ...e.data, savedId: e.id }; },
    'POST /exams': async (p, b) => { need(Array.isArray(b.questions), '問題データがありません。'); const { savedId, ...body } = b, cur = savedId ? await get('saved', savedId) : null, id = cur ? cur.id : uid(), t = str(b.title, 120) || '無題のテスト'; await put('saved', { id, title: t, data: { ...body, title: t, questions: C.normalizeAll(C.clone(b.questions)) }, createdAt: cur ? cur.createdAt : now(), updatedAt: now() }); return { id }; },
    'DELETE /exams/:id': ([id]) => del('saved', id),
    'GET /backup': async () => { const t = {}; for (const n of TABLES) if (n !== 'files' && n !== 'laws') t[n] = await all(n); return { app: 'TestPatch', version: 3, createdAt: now(), tables: t }; },
    'POST /backup/import': async (p, b) => {
      const T = b && b.tables; need(T && typeof T === 'object', 'TestPatchのバックアップファイルではないようです。');
      if (b.version >= 3) { for (const n of Object.keys(T)) if (TABLES.includes(n) && Array.isArray(T[n])) await replace(n, T[n].filter(x => x && x.id)); return seed(); }
      // 以前の版（v2）のバックアップから、テスト・自作問題・辞書・テンプレート・過去問を引き継ぐ
      const j = v => typeof v === 'string' ? JSON.parse(v) : v, L = n => Array.isArray(T[n]) ? T[n] : [];
      await put('saved', ...L('savedExam').map(e => ({ id: e.id, title: e.title, data: { ...j(e.data), questions: C.normalizeAll(j(e.data).questions) }, createdAt: e.createdAt, updatedAt: String(e.updatedAt || now()) })));
      await put('bank', ...L('bankQuestion').map(e => ({ id: e.id, q: C.normalizeQuestion(j(e.data)), createdAt: e.createdAt })));
      await put('templates', ...L('examTemplate').map(e => ({ id: e.id, name: e.name, rows: j(e.rows), createdAt: e.createdAt })));
      if (L('customRule').length) await replace('rules', L('customRule').map(rule));
      for (const e of L('pastExam')) { const qs = L('pastQuestion').filter(q => q.examId === e.id).sort((a, c) => a.orderNo - c.orderNo).map(q => j(q.data)); if (!qs.length) continue; const id = e.catalogKey && await get('past', e.catalogKey) ? e.catalogKey : e.id; if (id === e.id && !await get('past', id)) await put('past', { id, fiscalYear: e.fiscalYear, session: e.session, subject: e.subject, questionUrl: e.questionUrl, answerUrl: e.answerUrl, note: e.note || '', questions: [], order: 1000 }); await savePast(id, qs); }
      return seed();
    }
  };
  const table = Object.entries(routes).map(([k, fn]) => { const [m, p] = k.split(' '); return { m, re: new RegExp('^' + p.replace(/:id/g, '([^/]+)') + '$'), fn }; });
  let ready = null;
  async function call(path, opt) {
    await (ready = ready || seed()); const o = opt || {}, method = o.method || (o.json !== undefined ? 'POST' : 'GET'), [p, qs] = path.split('?');
    for (const r of table) { const m = r.m === method && p.match(r.re); if (m) return await r.fn(m.slice(1).map(decodeURIComponent), o.json === undefined ? undefined : JSON.parse(JSON.stringify(o.json)), new URLSearchParams(qs || '')) || {}; }
    throw new Error('機能が見つかりません: ' + method + ' ' + path);
  }
  return { call, title, setting, getFile: id => get('files', id), putFile: (id, blob) => put('files', { id, blob }), pastData: async () => (await pastAll()).filter(e => e.questions.length && e.catalogKey) };
})();
const api = (path, opt) => Store.call(path, opt);
