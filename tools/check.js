// 公開の前の確認：データが壊れていないか、問題が正しく作れるかを確かめる。1つでも合わなければ公開を止める
const path = require('path'), assert = require('assert/strict'), d = f => path.join(__dirname, '..', f);
['catalog', 'rules', 'bank', 'terms', 'laws', 'outline', 'recipes'].forEach(n => require(d(`data/${n}.js`)));
const C = require(d('js/core.js')), D = TP_DATA; C.setTerms(D.terms);
assert.ok(D.catalog.length >= 12, '過去問の一覧が少なすぎます'); assert.equal(new Set(D.catalog.map(c => c.catalogKey)).size, D.catalog.length);
D.catalog.forEach(c => { assert.ok(c.fiscalYear > 2000 && c.session && c.subject); [c.questionPdf, c.answerPdf].filter(Boolean).forEach(u => assert.match(u, /^https:\/\/www\.dnc\.ac\.jp\//)); });
assert.equal(D.laws.length, 13); D.laws.forEach(l => assert.ok(l.revisions.length, l.name));
Object.keys(D.recipes).forEach(k => assert.equal(D.recipes[k].qs.length, D.outline[k].qs.length));
for (let i = 0; i < 50; i++) { const r = C.buildExam(D.templates[0].rows, D.bank, { seed: 'check' + i }); assert.equal(r.shortage, 0); assert.deepEqual(C.validate(r.questions).filter(v => !/画像/.test(v.message)), []); }
console.log('確認OK');
