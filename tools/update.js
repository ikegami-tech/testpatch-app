// 公開の作業のときに動かす：公式の過去問の一覧と、法律の改正の記録を最新にする。
// どちらも受け取るだけ。つながらないときは、今ある内容のまま公開を続ける。
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../data'), head = t => `/* ${t} */\nvar TP_DATA = globalThis.TP_DATA = globalThis.TP_DATA || {};\n`, today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
const LAWS = [
  ['copyright', '345AC0000000048', '著作権法', ['著作権', '著作物', '著作者']], ['privacy', '415AC0000000057', '個人情報保護法', ['個人情報保護法', '個人情報', '個人データ', '匿名加工情報']],
  ['access', '411AC0000000128', '不正アクセス禁止法', ['不正アクセス禁止法', '不正アクセス']], ['platform', '413AC0000000137', '情報流通プラットフォーム対処法', ['情報流通プラットフォーム対処法', 'プロバイダ責任制限法', '発信者情報開示']],
  ['civil', '129AC0000000089', '民法', ['成年年齢', '成人年齢', '民法', '未成年者']], ['penal', '140AC0000000045', '刑法', ['懲役', '禁錮', '拘禁刑', '刑法']],
  ['patent', '334AC0000000121', '特許法', ['特許権', '特許法']], ['design', '334AC0000000125', '意匠法', ['意匠権', '意匠法']], ['trademark', '334AC0000000127', '商標法', ['商標権', '商標法']],
  ['esign', '412AC0000000102', '電子署名法', ['電子署名法']], ['youth', '420AC1000000079', '青少年インターネット環境整備法', ['青少年インターネット環境整備法', '青少年が安全に安心して']],
  ['cyber', '426AC1000000104', 'サイバーセキュリティ基本法', ['サイバーセキュリティ基本法']], ['consumer', '412AC0000000061', '消費者契約法', ['消費者契約法']]
];
const day = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '';
async function catalog() {
  require(path.join(dir, 'catalog.js')); const old = TP_DATA.catalog, now = await require('./official.js').list();
  // 公開が終わって一覧から消えた試験も、分かっている情報は残す
  const out = old.map(e => ({ ...e, ...Object.fromEntries(Object.entries(now.find(n => n.catalogKey === e.catalogKey) || {}).filter(([, v]) => v)) })), added = now.filter(n => !old.some(e => e.catalogKey === n.catalogKey));
  out.push(...added); out.sort((a, b) => b.fiscalYear - a.fiscalYear);
  fs.writeFileSync(path.join(dir, 'catalog.js'), head('公式サイトにある「情報」関係の過去問の一覧（アドレスだけ。公開の作業のときに自動で更新される）') + 'TP_DATA.catalog = ' + JSON.stringify(out, null, 1) + ';\n');
  console.log(`過去問の一覧: ${out.length}試験（新しく見つかった試験 ${added.length}）`);
}
async function laws() {
  const out = [];
  for (const [key, id, name, words] of LAWS) {
    const r = await fetch(`https://laws.e-gov.go.jp/api/2/law_revisions/${id}?response_format=json`, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('e-Gov ' + r.status);
    const rev = (await r.json()).revisions.filter(v => v.law_revision_id && day(v.amendment_enforcement_date)).map(v => ({ id: v.law_revision_id, lawTitle: v.law_title || '', amendTitle: v.amendment_law_title || '', enforce: v.amendment_enforcement_date, tentative: /以内において|政令で定める日/.test(v.amendment_enforcement_comment || '') })).sort((a, b) => a.enforce.localeCompare(b.enforce));
    out.push({ key, id, name, words, revisions: rev });
  }
  fs.writeFileSync(path.join(dir, 'laws.js'), head('情報の授業に関わる法律の改正の記録（出典：e-Gov法令検索）') + `TP_DATA.lawsAt = '${today}';\nTP_DATA.laws = ${JSON.stringify(out)};\n`);
  console.log(`法律の改正: ${out.reduce((s, l) => s + l.revisions.length, 0)}件`);
}
(async () => { for (const [n, f] of [['過去問の一覧', catalog], ['法律の改正', laws]]) try { await f(); } catch (e) { console.warn(`${n}を更新できませんでした（今ある内容のまま続けます）: ${e.message}`); } })();
