// 大学入試センターの公式ページから、「情報」関係の過去問PDFの一覧を作り、PDFを取り寄せる。
// アドレスだけを集める（問題文は著作物なのでサイトに載せない）。
const HOST = 'www.dnc.ac.jp', TOP = `https://${HOST}/kyotsu/kakomondai/`, TRIAL = `https://${HOST}/kyotsu/kako_shiken_jouhou/r7/r7_kentoujoukyou/r7mondai.html`;
const SUBJECT = [[/^旧情報関係基礎/, 'kiso', '旧情報関係基礎'], [/^情報関係基礎/, 'kiso', '情報関係基礎'], [/^旧情報/, 'old', '旧情報'], [/^情報(?:I|1)$/, 'joho1', '情報I']];

async function get(url, max) {
  for (let i = 0; i < 4; i++) {
    const u = new URL(url); if (u.protocol !== 'https:' || u.hostname !== HOST) throw new Error('公式サイト以外のアドレスです。');
    let r; try { r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(60000) }); } catch (e) { throw new Error('公式サイトにつながりません。インターネットの接続を確認してください。'); }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = new URL(r.headers.get('location'), u).href; continue; }
    if (!r.ok) throw new Error(`公式サイトから受け取れませんでした（${r.status}）。`);
    if (Number(r.headers.get('content-length')) > max) throw new Error('ファイルが大きすぎます。');
    const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) throw new Error('ファイルが大きすぎます。');
    return b;
  }
  throw new Error('公式サイトの転送が多すぎます。');
}
function links(html, base) {
  const out = [], unesc = s => s.replace(/&amp;/g, '&').replace(/&#x3D;/g, '=');
  html.replace(/<a\b[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (m, h, t) => { try { out.push({ url: new URL(unesc(h), base).href, text: t.replace(/<[^>]+>/g, '').normalize('NFKC').replace(/\s+/g, '').replace(/\((?:PDF|[\d.]+[KM]B)\)/gi, '') }); } catch (e) { /* 形の崩れたリンクは無視 */ } return m; });
  return out;
}
const isPdf = l => /\.pdf(?:&|$)/i.test(l.url);

// 公式ページを読み、[{catalogKey, fiscalYear, session, subject, questionUrl, answerUrl, questionPdf, answerPdf}] を返す
async function list() {
  const found = {}, page = async u => links((await get(u, 5e6)).toString('utf8'), u);
  const add = (key, base, kind, pageUrl, pdf) => { const e = found[key] = found[key] || { catalogKey: key, questionUrl: '', answerUrl: '', questionPdf: '', answerPdf: '', ...base }; if (!e[kind + 'Pdf']) { e[kind + 'Url'] = pageUrl; e[kind + 'Pdf'] = pdf; } };
  const pages = new Map(); (await page(TOP)).forEach(l => { const m = l.url.match(/\/r(\d+)\/r\d+_(hons?h?iken|tuisais?h?iken)_(mondai|seikai)\.html$/); if (m) pages.set(l.url, { n: Number(m[1]), main: m[2].startsWith('hon'), kind: m[3] === 'mondai' ? 'question' : 'answer' }); });
  if (!pages.size) throw new Error('公式ページの作りが変わったため、一覧を読み取れませんでした。');
  for (const [url, p] of pages) for (const l of (await page(url)).filter(isPdf)) {
    const s = SUBJECT.find(([re]) => re.test(l.text)); if (!s || /補足|出典|表紙/.test(l.text) || /hyoshi/i.test(l.url)) continue;
    add(`r${p.n}-${p.main ? 'main' : 'sub'}-${s[1]}`, { fiscalYear: 2018 + p.n, session: p.main ? '本試験' : '追・再試験', subject: s[2] }, p.kind, url, l.url);
  }
  try {
    for (const l of (await page(TRIAL)).filter(isPdf)) {
      const m = l.text.match(/^(試作問題|正解表)『(旧?情報)(?:I)?(\(仮\))?』(\(参考問題\))?/); if (!m) continue;
      const t = m[2] === '旧情報' ? ['r7-trial-old', '旧情報（仮）'] : m[4] ? ['r7-trial-ref', '情報I（参考問題）'] : ['r7-trial-joho1', '情報I'];
      add(t[0], { fiscalYear: 2025, session: '試作問題', subject: t[1] }, m[1] === '正解表' ? 'answer' : 'question', TRIAL, l.url);
    }
  } catch (e) { /* 試作問題のページが無くなっても、本試験の一覧は使う */ }
  return Object.values(found).filter(e => e.questionPdf);
}
async function pdf(url) { const b = await get(url, 40e6); if (!b.subarray(0, 1024).includes('%PDF')) throw new Error('公式サイトから受け取ったファイルがPDFではありませんでした。'); return b; }
module.exports = { list, pdf, HOST };
