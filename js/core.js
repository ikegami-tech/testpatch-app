/* TestPatch 中核ロジック。
 * 画面（ブラウザ）とサーバー（Node.js）の両方から読み込む共通モジュール。
 * 画面部品やDBには触れず、「データを受け取って結果を返す」処理だけを置く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TPCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン'.split('');
  const CIRCLED = '⓪①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'.split('');
  const TYPES = {
    choice: '選択（1つ）',
    multi: '複数選択',
    fill: '穴埋め',
    short: '短答',
    text: '記述',
    mark: 'マーク（共通テスト型）'
  };

  // ------------------------------------------------------------------ 小道具
  const nfkc = s => String(s == null ? '' : s).normalize('NFKC');
  const uid = () => 'q-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  const clone = o => JSON.parse(JSON.stringify(o));

  function toNum(s) {
    const t = nfkc(s).trim();
    if (/^\d+$/.test(t)) return parseInt(t, 10);
    const d = '一二三四五六七八九';
    const m = t.match(/^([一二三四五六七八九])?(十)?([一二三四五六七八九])?$/);
    if (!m || !t) return NaN;
    if (!m[2]) return m[1] && !m[3] ? d.indexOf(m[1]) + 1 : NaN;
    return (m[1] ? d.indexOf(m[1]) + 1 : 1) * 10 + (m[3] ? d.indexOf(m[3]) + 1 : 0);
  }

  // 解答の照合用。全角半角・大文字小文字・空白・句読点・桁区切りの違いを吸収する
  function normAnswer(s) {
    return nfkc(s).toLowerCase().replace(/(\d),(?=\d{3}(\D|$))/g, '$1')
      .replace(/[\s、。]/g, '').replace(/\.$/, '');
  }

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // 種（シード）が同じなら必ず同じ並びになる乱数。問題用紙と模範解答のずれを防ぐ
  function makeRng(seed) {
    let a = hash(String(seed));
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const randInt = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
  function shuffled(rng, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // 整数の点数を重みに応じて配る（合計は必ず total になる）
  function distribute(total, weights) {
    const n = weights.length;
    if (!n) return [];
    let sum = weights.reduce((a, b) => a + (b > 0 ? b : 0), 0);
    const w = sum > 0 ? weights.map(x => Math.max(0, x)) : weights.map(() => 1);
    if (!(sum > 0)) sum = n;
    const raw = w.map(x => total * x / sum);
    const out = raw.map(Math.floor);
    let rest = total - out.reduce((a, b) => a + b, 0);
    raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
      .forEach(([, i]) => { if (rest > 0) { out[i]++; rest--; } });
    return out;
  }

  // ------------------------------------------------------------------ 穴埋め
  // 本文の [[答え|別解]] が空欄。{{語}} は「別日程で空欄にしてよい語」
  function parseFill(text) {
    const segs = [], blanks = [];
    const re = /\[\[([\s\S]+?)\]\]|\{\{([\s\S]+?)\}\}/g;
    let last = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) segs.push({ t: text.slice(last, m.index) });
      if (m[1] !== undefined) { segs.push({ b: blanks.length }); blanks.push(m[1].split('|').map(s => s.trim()).filter(Boolean)); }
      else segs.push({ t: m[2].split('|')[0] });
      last = m.index + m[0].length;
    }
    if (last < text.length) segs.push({ t: text.slice(last) });
    return { segs, blanks };
  }
  function displayText(q) {
    if (q.type !== 'fill') return q.text || '';
    return parseFill(q.text || '').segs.map(s => s.t !== undefined ? s.t : `【 ${KANA[s.b] || s.b + 1} 】`).join('');
  }

  // ------------------------------------------------------------------ 問題データの正規化
  function normalizeQuestion(src, idx) {
    const q = src || {};
    if (!q.id) q.id = uid();
    if (!TYPES[q.type]) q.type = 'choice';
    q.section = parseInt(q.section, 10) || 1;
    q.subNo = parseInt(q.subNo, 10) || (idx || 0) + 1;
    q.text = String(q.text || '');
    q.lead = String(q.lead || '');
    const pt = Number(q.points);
    q.points = q.points === undefined || q.points === null || q.points === '' || !Number.isFinite(pt) ? 5 : Math.max(0, Math.round(pt));
    q.hint = q.hint || '';
    q.topic = q.topic || '';
    q.options = Array.isArray(q.options) ? q.options.map(String) : [];
    if (!Array.isArray(q.correct)) {
      q.correct = [];
      if (Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length) q.correct = [q.correctIndex];
    }
    q.correct = [...new Set(q.correct.map(Number))].filter(i => i >= 0 && i < q.options.length).sort((a, b) => a - b);
    if (q.type === 'choice') q.correct = q.correct.slice(0, 1);
    q.answers = Array.isArray(q.answers) ? q.answers.map(String).filter(s => s.trim()) : [];
    q.keywords = Array.isArray(q.keywords) ? q.keywords.map(String).filter(s => s.trim()) : [];
    q.modelAnswer = q.modelAnswer || '';
    q.marks = Array.isArray(q.marks) ? q.marks : [];
    q.groups = Array.isArray(q.groups) ? q.groups : [];
    ['correctIndex', 'correctVal', 'correctKana', 'correctAnswer', 'originalText'].forEach(k => delete q[k]);
    return q;
  }
  const normalizeAll = qs => (qs || []).map((q, i) => normalizeQuestion(q, i));
  const sortQuestions = qs => qs.map((q, i) => [q, i]).sort((a, b) => a[0].section - b[0].section || a[1] - b[1]).map(x => x[0]);

  const optLabel = i => KANA[i] || String(i + 1);
  const LETTERS = 'ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙ'.split('');
  // 解答群の番号。共通テストでは ⓪〜⑨ の次は ⓐ, ⓑ … になる
  const groupMark = (g, i) => (!g.base && i > 9 ? LETTERS[i - 10] : CIRCLED[i + (g.base || 0)]) || String(i + (g.base || 0));
  const markToIndex = (g, a) => { const t = nfkc(a).trim().toLowerCase(); const n = /^\d+$/.test(t) ? Number(t) - (g.base || 0) : /^[a-j]$/.test(t) && !g.base ? t.charCodeAt(0) - 87 : -1; return n >= 0 && n < g.options.length ? n : -1; };
  const indexToMark = (g, i) => !g.base && i > 9 ? String.fromCharCode(87 + i) : String(i + (g.base || 0));
  const markLabel = m => m.labels.join('・');

  function answerText(q) {
    switch (q.type) {
      case 'choice': case 'multi':
        return q.correct.length ? q.correct.map(i => `${optLabel(i)}. ${q.options[i]}`).join(' ／ ') : '';
      case 'fill': return parseFill(q.text).blanks.map((b, i) => `${KANA[i] || i + 1}: ${b.join(' または ')}`).join('　');
      case 'short': return q.answers.join(' または ');
      case 'text': return [q.modelAnswer, q.keywords.length ? `採点のポイント: ${q.keywords.map(k => k.split('|').join('/')).join('、')}` : ''].filter(Boolean).join('\n');
      case 'mark': return q.marks.map(m => `${markLabel(m)}: ${m.answers.join('・')}${m.anyOrder ? '（順不同）' : ''}`).join('　');
    }
    return '';
  }

  // 印刷の前に、答えの入れ忘れなどを見つける
  function validate(questions) {
    const out = [];
    questions.forEach((q, i) => {
      const add = m => out.push({ index: i, id: q.id, label: `第${q.section}問 問${q.subNo}`, message: m });
      if (!q.text.trim() || q.placeholder) add('問題文が未入力です');
      if (q.type === 'choice' || q.type === 'multi') {
        if (q.options.filter(o => o.trim()).length < 2) add('選択肢が2つ以上必要です');
        else if (q.options.some(o => !o.trim())) add('空の選択肢があります');
        if (!q.correct.length) add('正解が未設定です');
        const s = q.options.map(normAnswer);
        if (new Set(s).size !== s.length) add('同じ内容の選択肢があります');
      }
      if (q.type === 'fill' && !parseFill(q.text).blanks.length) add('空欄がありません（本文の答えを [[ ]] で囲んでください）');
      if (q.type === 'short' && !q.answers.length) add('正解が未設定です');
      if (q.type === 'text' && !q.keywords.length && !q.modelAnswer) add('模範解答が未入力です');
      if (q.type === 'mark' && (!q.marks.length || q.marks.some(m => !m.answers.length))) add('正解表が未設定です');
      if (q.type === 'mark') {
        if (q.groups.some(g => g.uncertain)) add('選択肢の番号をPDFから読み取れなかった解答群があります。元PDFと見比べて直してください（直すまで並べ替えません）');
        if (q.groups.some(g => !g.labels.length)) add('どの解答記号の解答群か読み取れませんでした');
        if (q.guessed) add(`解答記号 ${q.guessed} は、本文に見つからず順番から推定しました`);
        q.marks.forEach(m => { const of = l => q.groups.find(x => x.labels.includes(l)); if (m.answers.some((a, i) => { const g = of(m.labels[i]); return g && markToIndex(g, a) < 0; })) add(`${markLabel(m)} の正解が、解答群にない番号です`); });
      }
      if (!q.points) add('配点が0点です');
      if (!q.image && /(?:次の|後の|右の|下の)?[図表]\s*[0-9０-９]/.test(q.text + q.lead)) add('本文が図表に触れていますが、画像が付いていません');
    });
    return out;
  }

  function balancePoints(questions, mode, total) {
    if (mode === 'manual' || !questions.length) return questions;
    const pts = distribute(total, questions.map(q => mode === 'scale' ? q.points : 1));
    questions.forEach((q, i) => { q.points = pts[i]; });
    return questions;
  }

  // ------------------------------------------------------------------ 数値問題の自動生成（情報I）
  const comma = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const GENERATORS = {
    dec2bin(r) { const n = randInt(r, 17, 120); return { topic: 'デジタル化', text: `10進数の ${n} を2進数で表せ。`, answer: n.toString(2), wrong: [n + 1, n - 1, n ^ 6, n ^ 12, n + 4].map(x => x.toString(2)), hint: '2で割った余りを下から順に並べます。' }; },
    bin2dec(r) { const n = randInt(r, 17, 120); return { topic: 'デジタル化', text: `2進数の ${n.toString(2)} を10進数で表せ。`, answer: String(n), wrong: [n + 1, n - 1, n + 2, n ^ 12, n + 8].map(String), hint: '各桁の重み（1, 2, 4, 8, 16…）を足し合わせます。' }; },
    dec2hex(r) { const n = randInt(r, 26, 250); return { topic: 'デジタル化', text: `10進数の ${n} を16進数で表せ。`, answer: n.toString(16).toUpperCase(), wrong: [n + 1, n - 1, n + 16, n - 16, n + 2].map(x => x.toString(16).toUpperCase()), hint: '16で割った商と余りを、10→A … 15→F に置き換えます。' }; },
    hex2dec(r) { const n = randInt(r, 26, 250); return { topic: 'デジタル化', text: `16進数の ${n.toString(16).toUpperCase()} を10進数で表せ。`, answer: String(n), wrong: [n + 1, n + 16, n - 16, n - 1, n + 6].map(String), hint: '上の桁×16＋下の桁 で求めます。' }; },
    binadd(r) { const a = randInt(r, 9, 40), b = randInt(r, 9, 40), n = a + b; return { topic: 'デジタル化', text: `2進数の足し算 ${a.toString(2)} ＋ ${b.toString(2)} の結果を2進数で表せ。`, answer: n.toString(2), wrong: [n + 1, n - 1, n + 2, a ^ b, n ^ 4].map(x => x.toString(2)), hint: '1＋1で繰り上がります。' }; },
    bits(r) { const b = randInt(r, 4, 10), n = randInt(r, 2 ** (b - 1) + 1, 2 ** b); return { topic: 'デジタル化', text: `${comma(n)} 種類の記号を区別するために、最低限必要なビット数を答えよ。（単位: ビット）`, answer: String(b), wrong: [b - 1, b + 1, b + 2, b * 2].map(String), hint: '2のn乗が種類の数以上になる、最小のnを探します。' }; },
    patterns(r) { const b = randInt(r, 4, 12); return { topic: 'デジタル化', text: `${b} ビットで表せる情報は最大で何通りか。`, answer: String(2 ** b), wrong: [2 ** (b - 1), 2 ** (b + 1), 2 * b, b * b + 1].map(String), hint: 'nビットで2のn乗通りを表せます。' }; },
    image(r) { const [w, h] = pick(r, [[640, 480], [800, 600], [1000, 800], [1200, 900], [1920, 1080], [400, 300]]), n = w * h * 3 / 1000; return { topic: 'デジタル化', text: `横 ${w} 画素 × 縦 ${h} 画素、1画素24ビットの画像の、圧縮前のデータ量は何kBか。ただし 1B＝8ビット、1kB＝1000B とする。`, answer: String(n), wrong: [n * 8, n / 3, n * 2, n / 2].map(String), hint: '画素数 × 24ビット ÷ 8 ÷ 1000 で求めます。' }; },
    sound(r) { const f = pick(r, [8, 16, 32, 44, 48]), b = pick(r, [8, 16]), c = pick(r, [1, 2]), s = pick(r, [5, 10, 20, 30]), n = f * b / 8 * c * s; return { topic: 'デジタル化', text: `標本化周波数 ${f}kHz、量子化ビット数 ${b}ビット、${c === 1 ? 'モノラル（1ch）' : 'ステレオ（2ch）'}で ${s} 秒間録音した音声の、圧縮前のデータ量は何kBか。ただし 1B＝8ビット、1kB＝1000B とする。`, answer: String(n), wrong: [n * 8, n * 2, n / 2, n * 4].map(String), hint: '標本化周波数 × 量子化ビット数 × チャンネル数 × 秒数 ÷ 8 で求めます。' }; },
    transfer(r) { const t = randInt(r, 2, 20), v = pick(r, [8, 16, 40, 80, 100]), mb = t * v / 8; return { topic: 'ネットワーク', text: `${mb}MB のファイルを、実効速度 ${v}Mbps の回線で送るのにかかる時間は何秒か。ただし 1B＝8ビット、1MB＝1000kB、1Mbps＝1000kbps とする。`, answer: String(t), wrong: [t * 8, t + 1, t * 2, t + 5].map(String), hint: 'データ量をビットに直してから、通信速度で割ります。' }; },
    hosts(r) { const p = randInt(r, 24, 29), n = 2 ** (32 - p) - 2; return { topic: 'ネットワーク', text: `IPv4 のネットワーク 192.168.10.0/${p} で、機器に割り当てられるIPアドレスは最大何個か。（ネットワークアドレスとブロードキャストアドレスは除く）`, answer: String(n), wrong: [n + 2, n + 1, n * 2 + 2, n / 2 - 1].map(String), hint: '2の(32−プレフィックス長)乗 から 2 を引きます。' }; },
    trace(r) { const n = randInt(r, 4, 9), k = randInt(r, 2, 4); let s = 0; for (let i = 1; i <= n; i++) s += i * k; return { topic: 'プログラミング', text: `次のプログラムを実行したとき、表示される値を答えよ。\ngoukei = 0\ni を 1 から ${n} まで 1 ずつ増やしながら繰り返す:\n    goukei = goukei + i * ${k}\n表示する(goukei)`, answer: String(s), wrong: [s - n * k, s + (n + 1) * k, s + k, n * k].map(String), hint: 'iが1つ増えるごとに、goukeiの値を表に書き出してみましょう。' }; },
    countif(r) { const a = Array.from({ length: 6 }, () => randInt(r, 30, 99)), th = 60, n = a.filter(x => x >= th).length; return { topic: 'プログラミング', text: `次のプログラムを実行したとき、表示される値を答えよ。\nTensu = [${a.join(', ')}]\nkazu = 0\ni を 0 から 5 まで 1 ずつ増やしながら繰り返す:\n    もし Tensu[i] >= ${th} ならば:\n        kazu = kazu + 1\n表示する(kazu)`, answer: String(n), wrong: [n + 1, n + 2, 6 - n === n ? n + 3 : 6 - n, n ? n - 1 : 4, 7].map(String), hint: '条件に当てはまる要素の数を数えるプログラムです。' }; },
    median(r) { const a = Array.from({ length: 7 }, () => randInt(r, 10, 60)), s = a.slice().sort((x, y) => x - y), n = s[3]; return { topic: 'データ活用', text: `次の7個のデータの中央値を答えよ。\n${a.join(', ')}`, answer: String(n), wrong: [s[2] === n ? n + 1 : s[2], s[4] === n ? n + 2 : s[4], a[3], n + 3, n - 3].map(String), hint: '小さい順に並べたとき、ちょうど真ん中にくる値です。' }; },
    mean(r) { const a = Array.from({ length: 4 }, () => randInt(r, 10, 40)), t = a.reduce((x, y) => x + y, 0), last = 45 - (t % 5), n = (t + last) / 5; a.push(last); return { topic: 'データ活用', text: `次の5個のデータの平均値を答えよ。\n${a.join(', ')}`, answer: String(n), wrong: [n + 1, n - 1, n + 2, n - 3].map(String), hint: '合計を個数で割ります。' }; }
  };
  const GEN_TYPES = ['choice', 'short', 'fill'];
  const GEN_LEVEL = { dec2bin: 1, bin2dec: 1, patterns: 1, median: 1, mean: 1, dec2hex: 2, hex2dec: 2, binadd: 2, bits: 2, image: 2, trace: 2, sound: 3, transfer: 3, hosts: 3, countif: 3 };

  function generate(name, type, rng, points) {
    const g = GENERATORS[name](rng);
    const q = { id: uid(), type, topic: g.topic, text: g.text, hint: g.hint, points: points || 5, gen: name, level: GEN_LEVEL[name], source: '自動生成' };
    if (type === 'choice') {
      const wrong = [...new Set(g.wrong)].filter(x => x !== g.answer && !/^-|NaN/.test(x)).slice(0, 3);
      let k = 1; while (wrong.length < 3) { const c = String(Number(g.answer) + 10 * k++); if (!wrong.includes(c) && c !== g.answer) wrong.push(c); }
      q.options = shuffled(rng, [g.answer, ...wrong]);
      q.correct = [q.options.indexOf(g.answer)];
    } else if (type === 'short') q.answers = [g.answer];
    else q.text = g.text + `\n答え: [[${g.answer}]]`;
    return normalizeQuestion(q);
  }

  // ------------------------------------------------------------------ 別日程（リメイク）
  const REPHRASE = [
    ['正しいものを選べ', '適切なものを選べ'], ['正しいものを一つ選べ', '最も適当なものを一つ選べ'],
    ['答えよ', '答えなさい'], ['表せ。', '表しなさい。'], ['説明せよ', '説明しなさい'], ['述べよ', '述べなさい'], ['選べ', '選びなさい']
  ];
  const NAMES = [['太郎', '健太', '翔太', '大輝'], ['花子', '美咲', '結衣', '陽菜'], ['Aさん', 'Xさん', 'Sさん'], ['Bさん', 'Yさん', 'Tさん']];

  function mapTexts(q, fn) {
    q.text = fn(q.text); if (q.lead) q.lead = fn(q.lead);
    q.options = q.options.map(fn);
    q.groups.forEach(g => { g.options = g.options.map(fn); });
    if (q.modelAnswer) q.modelAnswer = fn(q.modelAnswer);
  }

  const RADIX = [
    { re: /10進数の?\s*(\d{1,4})\s*を\s*2進数/, from: 10, to: 2, out: v => `10進数の ${v} を2進数` },
    { re: /2進数の?\s*([01]{3,10})\s*を\s*10進数/, from: 2, to: 10, out: v => `2進数の ${v} を10進数` },
    { re: /10進数の?\s*(\d{1,4})\s*を\s*16進数/, from: 10, to: 16, out: v => `10進数の ${v} を16進数` },
    { re: /16進数の?\s*([0-9A-Fa-f]{1,3})\s*を\s*10進数/, from: 16, to: 10, out: v => `16進数の ${v} を10進数` }
  ];
  function remakeNumber(q, rng) {
    if (q.gen && GENERATORS[q.gen] && GEN_TYPES.includes(q.type)) {
      const before = q.text;
      for (let i = 0; i < 20; i++) {
        const n = generate(q.gen, q.type, rng, q.points);
        if (n.text !== before) { q.text = n.text; q.options = n.options; q.correct = n.correct; q.answers = n.answers; q.hint = n.hint; return true; }
      }
      return false;
    }
    if (q.type !== 'choice' && q.type !== 'short') return false;
    for (const p of RADIX) {
      const m = q.text.match(p.re);
      if (!m) continue;
      const old = parseInt(m[1], p.from), fmt = v => v.toString(p.to).toUpperCase();
      // 今の正解が計算と一致するときだけ書き換える（書式の違う選択肢を壊さない）
      const cur = q.type === 'choice' ? q.options[q.correct[0]] : q.answers[0];
      if (cur === undefined || normAnswer(cur) !== normAnswer(fmt(old))) return false;
      let n; do { n = randInt(rng, 17, 120); } while (n === old);
      q.text = q.text.replace(m[0], p.out(n.toString(p.from).toUpperCase()));
      if (q.type === 'short') q.answers = [fmt(n)];
      else {
        const wrong = [n + 1, n - 1, n + 2, n - 2, n + 4, n + 8, n - 4, n + 16, n + 3].map(fmt).slice(0, q.options.length - 1);
        q.options = [fmt(n), ...wrong]; q.correct = [0];
      }
      if (/\d/.test(q.hint)) q.hint = '';
      return true;
    }
    return false;
  }

  function slideBlanks(q, rng) {
    const tokens = [];
    q.text.replace(/\[\[([\s\S]+?)\]\]|\{\{([\s\S]+?)\}\}/g, (all, a, b) => { tokens.push(a !== undefined ? a : b); return all; });
    const count = parseFill(q.text).blanks.length;
    if (tokens.length <= count) return false;
    const chosen = new Set(shuffled(rng, tokens.map((_, i) => i)).slice(0, count));
    let i = 0;
    q.text = q.text.replace(/\[\[([\s\S]+?)\]\]|\{\{([\s\S]+?)\}\}/g, (all, a, b) => { const w = a !== undefined ? a : b; return chosen.has(i++) ? `[[${w}]]` : `{{${w}}}`; });
    return true;
  }

  // 「上記すべて」「アとイ」など、並び順に意味がある選択肢は混ぜない
  const ORDERED = /上記|以上の(?:すべて|いずれ)|いずれも|すべて正しい|該当なし|正しいものはない|^[アイウエオカ](?:と|・|、|のみ)/;

  function shuffleOptions(q, rng) {
    if (q.type === 'choice' || q.type === 'multi') {
      if (q.options.length < 2 || q.options.some(o => ORDERED.test(o))) return false;
      const order = shuffled(rng, q.options.map((_, i) => i));
      const opts = q.options;
      q.options = order.map(i => opts[i]);
      q.correct = q.correct.map(c => order.indexOf(c)).sort((a, b) => a - b);
      return true;
    }
    if (q.type === 'mark') {
      let done = false;
      q.groups.forEach(g => {
        const targets = q.marks.filter(m => m.labels.some(l => g.labels.includes(l)));
        // 解答群の番号と正解が確実に対応しているときだけ並べ替える
        const ok = !g.uncertain && targets.length && targets.every(m => m.labels.every(l => g.labels.includes(l)) && m.answers.every(a => markToIndex(g, a) >= 0));
        // 数の並びや、ほかの選択肢の番号に触れている選択肢は、順番を変えない
        if (!ok || g.options.length < 2 || g.options.some(o => ORDERED.test(o) || /[⓪①-⑨]/.test(o)) || g.options.every(o => /^[-−－±約]?\s*\d/.test(nfkc(o)) || o.length < 3)) return;
        const order = shuffled(rng, g.options.map((_, i) => i)), opts = g.options;
        g.options = order.map(i => opts[i]);
        targets.forEach(m => { m.answers = m.answers.map(a => indexToMark(g, order.indexOf(markToIndex(g, a)))); });
        done = true;
      });
      return done;
    }
    return false;
  }

  function relieve(q, rng) {
    if ((q.type !== 'choice' && q.type !== 'multi') || q.options.length < 4 || !q.correct.length) return false;
    if (q.options.some(o => ORDERED.test(o))) return false;
    const wrong = q.options.map((_, i) => i).filter(i => !q.correct.includes(i));
    if (wrong.length < 2) return false;
    const rm = pick(rng, wrong);
    q.options.splice(rm, 1);
    q.correct = q.correct.map(c => c > rm ? c - 1 : c);
    return true;
  }

  // form: 'Form-A' は元のまま。'Form-B' と '追試' で中身を変える
  function remake(questions, form, opts, seed) {
    const out = normalizeAll(clone(questions));
    if (form !== 'Form-A') {
      const nameRng = makeRng(`${seed}|${form}|names`);
      const nameMap = NAMES.map(g => { const i = Math.floor(nameRng() * g.length); return [g, i || 1]; });
      out.forEach(q => {
        const rng = makeRng(`${seed}|${form}|${q.id}`);
        // 元ページの画像をそのまま見せている問題は、画像と本文がずれるため内容を変えない
        const locked = q.image && q.imageVisible !== false && q.imageKind === 'page';
        if (!locked) {
          if (opts.num) remakeNumber(q, rng);
          if (opts.slide && q.type === 'fill') slideBlanks(q, rng);
          if (opts.phrase) mapTexts(q, t => {
            let s = t;
            nameMap.forEach(([g, i]) => { if (s.includes(g[0])) s = s.split(g[0]).join(g[i]); });
            const p = REPHRASE.find(x => s.includes(x[0]) && !s.includes(x[1]));
            return p ? s.split(p[0]).join(p[1]) : s;
          });
          if (form === '追試' && opts.relief) relieve(q, rng);
          if (opts.shuffle) shuffleOptions(q, rng);
        }
      });
    }
    balancePoints(out, opts.pointMode || 'manual', opts.total || 100);
    return out;
  }

  // ------------------------------------------------------------------ 分野と難易度
  const TOPIC_WORDS = {
    情報社会: /著作|個人情報|知的財産|産業財産|特許|プライバシ|肖像権|SNS|フィッシング|不正アクセス|情報モラル|炎上|クリエイティブ・コモンズ|マルウェア|ソーシャルエンジニアリング|電子商取引|認証コード|住民証明/g,
    情報デザイン: /情報デザイン|ユニバーサルデザイン|アクセシビリティ|ピクトグラム|配色|レイアウト|インタフェース|インターフェース|スライド|ポスター|見出し|抽象化|可視化|構造化|メニュー項目|書体/g,
    デジタル化: /LED|ビット|バイト|2進|16進|10進|画素|解像度|標本化|量子化|符号化|圧縮|論理回路|真理値|AND|OR|NOT|文字コード|フレームレート|グレースケール|階調|浮動小数/g,
    プログラミング: /プログラム|変数|配列|添字|アルゴリズム|繰り?返|関数|代入|フローチャート|探索|整列|\(\d\d\)行目/g,
    ネットワーク: /ネットワーク|IPアドレス|プロトコル|サーバ|ルータ|通信|パケット|ドメイン|DNS|暗号|公開鍵|電子署名|デジタル署名|LAN|URL|HTTP|TCP|チェックディジット|パリティ/g,
    データ活用: /散布図|相関|箱ひげ|ヒストグラム|平均値?|中央値|回帰|標準偏差|分散|四分位|データベース|リレーション|シミュレーション|オープンデータ|乱数|グラフ|外れ値|表計算|セル|シート/g
  };
  const fullText = q => [q.text, ...q.options, ...q.groups.reduce((a, g) => a.concat(g.options), [])].join('\n');
  function topicOf(q) {
    let best = '', top = 0; const main = fullText(q), lead = q.lead || '';
    Object.entries(TOPIC_WORDS).forEach(([t, re]) => { const kinds = s => { const m = s.match(re) || []; return new Set(m).size * 2 + Math.min(m.length, 8) * 0.5; }, n = kinds(main) + kinds(lead) * 0.4; if (n > top) { top = n; best = t; } });
    return best;
  }
  // 分野を付ける。小問だけでは分からないときは、同じ大問の本文から決める
  function fillTopics(qs) {
    splitUnits({ questions: qs }).forEach(u => { const all = topicOf({ text: u.qs.map(q => (q.lead || '') + fullText(q)).join('\n'), options: [], groups: [] }); u.qs.forEach(q => { q.topic = q.topic || topicOf(q) || all; }); });
    return qs;
  }
  const LEVELS = { 1: 'やさしい', 2: 'ふつう', 3: 'むずかしい' };
  // 難易度の目安。先生が決めた値（q.level）があればそれを使い、無ければ問題の量と形から見積もる
  function levelScore(q) {
    const all = fullText(q), blanks = q.type === 'mark' ? q.marks.reduce((s, m) => s + m.labels.length, 0) : q.type === 'fill' ? parseFill(q.text).blanks.length : 1;
    const digits = q.type === 'mark' ? q.marks.reduce((s, m) => s + m.labels.filter(l => !q.groups.some(g => g.labels.includes(l))).length, 0) : 0;
    let s = Math.min(3, all.length / 500) + Math.min(2, blanks * 0.35) + Math.min(1, digits * 0.2);
    if (/\(\d\d\)行目|プログラム/.test(all)) s += 1.2;
    if (/相関係数|回帰|論理演算|2進|16進|シミュレーション/.test(all)) s += 0.5;
    if (q.marks.some(m => m.labels.length > 1)) s += 0.4;
    if (q.groups.some(g => g.options.length > 6)) s += 0.4;
    if (q.image) s += 0.3;
    return s;
  }
  const levelOf = q => [1, 2, 3].includes(q.level) ? q.level : q.type === 'text' ? 3 : q.type !== 'mark' ? 2 : (s => s < LEVEL_CUT[0] ? 1 : s < LEVEL_CUT[1] ? 2 : 3)(levelScore(q));
  const LEVEL_CUT = [1.8, 4]; // 令和6〜8年度の過去問（12試験）が、およそ3:4:3に分かれる値

  // ------------------------------------------------------------------ 改正の自動反映
  // from（出題された日）より後、to（使う日）までに変わった内容だけを対象にする。
  // changes=自動で直した所 / reviews=人が見ないと決められない所 / notices=関係する法律が改正されている
  function amendQuestion(q, rules, laws, from, to) {
    const due = d => !d || d > from && d <= to, changes = [], reviews = [], notices = [];
    const list = rules.filter(r => r.enabled && due(r.effectiveDate));
    (laws || []).forEach(l => {
      // 法律の題名が変わったときは、新しい題名に自動で置き換える
      const past = l.revisions.filter(r => r.enforce <= from), before = past[past.length - 1], now = l.revisions.filter(r => r.enforce <= to && !(r.tentative && r.enforce > from)), after = now[now.length - 1];
      if (before && after && before.lawTitle && after.lawTitle && before.lawTitle !== after.lawTitle) list.push({ category: '法改正', oldWord: before.lawTitle, newWord: after.lawTitle, action: 'replace', enabled: true, effectiveDate: after.enforce, note: '法律の題名が変更', sourceUrl: `https://laws.e-gov.go.jp/law/${l.id}` });
    });
    scanQuestions([q], list).forEach(h => {
      const item = { where: h.where.replace(/^.*?（(.*)）$/, '$1'), from: h.oldWord, to: h.newWord, date: h.effectiveDate, note: h.warn || h.note, url: h.sourceUrl };
      if (h.action === 'replace' && h.newWord && applyPatch([q], { ...h, qIndex: 0 })) changes.push(item); else reviews.push(item);
    });
    const all = fullText(q) + (q.lead || '');
    // ほかの法律の改正に合わせた字句の整理（「…の施行に伴う関係法律の整備に関する法律」など）は、内容が変わらないので知らせない
    (laws || []).forEach(l => {
      const revs = l.revisions.filter(r => r.enforce > from && r.enforce <= to && !r.tentative && !/の施行に伴う|整備|整理/.test(r.amendTitle)); if (!revs.length || !l.words.some(w => all.includes(w))) return;
      const r = revs[revs.length - 1]; notices.push({ law: l.name, date: r.enforce, count: revs.length, title: r.amendTitle, url: `https://laws.e-gov.go.jp/law/${l.id}` });
    });
    return { changes, reviews, notices };
  }

  // ------------------------------------------------------------------ ランダム問題作成
  // 大問は前の問いの文章や図を使って続いていくので、「大問のかたまり」を単位にして選ぶ。
  // 小問集合（第1問など）は1問ずつばらばらに選べる
  function splitUnits(exam) {
    const units = []; let u = null, sec = null;
    exam.questions.forEach(q => {
      const lead = (q.lead || '').replace(/（配点[^）]*）/g, '').replace(/^次の問い（A[^）]*）に答えよ。\s*/, '').trim(), part = /(?:^|\n)[A-D][\s　]/.test(lead);
      if (q.section !== sec || part) { sec = q.section; u = { exam, qs: [], single: q.section === 1 && lead.length < 50 && /次の問い[（(]問\d+[～~・]\d+[）)]に答え(?:よ|なさい)。?$/.test(lead) }; units.push(u); }
      if (u.single && u.qs.length) { u = { exam, qs: [], single: true }; units.push(u); }
      u.qs.push(q);
    });
    return units;
  }
  const usable = q => !validate([q]).some(v => /未設定|未入力|2つ以上|空欄がありません|解答群にない/.test(v.message));
  function drawRandom(exams, o) {
    const rng = makeRng(o.seed), seen = new Set(), avoid = new Set(o.avoid || []);
    let swapped = 0, units = [];
    exams.forEach(e => splitUnits({ ...e, questions: normalizeAll(clone(e.questions)) }).forEach(u => {
      const bad = u.qs.findIndex(q => !usable(q)); if (bad >= 0) u.qs = u.qs.slice(0, bad); // 続きの問いは前の問いが前提なので、使えない問いの手前まで
      if (!o.whole && !u.single) u.qs = u.qs.slice(0, 1);
      if (u.qs.length) units.push(u);
    }));
    const pool = units.length;
    units.forEach(u => { u.level = Math.round(u.qs.reduce((s, q) => s + levelOf(q), 0) / u.qs.length); u.old = u.qs.some(q => avoid.has(q.id)); });
    units = shuffled(rng, units.filter(u => (!o.level || u.level === o.level) && (!o.topics || !o.topics.length || u.qs.some(q => o.topics.includes(q.topic || topicOf(q)))))).sort((a, b) => a.old - b.old);
    const picked = [], held = []; let left = o.count;
    const take = (u, n) => {
      const key = normAnswer(u.qs[0].text).slice(0, 80) + answerText(u.qs[0]); if (seen.has(key)) return; // 旧情報と情報Iには同じ問題がある
      const qs = u.qs.slice(0, n).map(clone), info = qs.map(q => amendQuestion(q, o.rules || [], o.laws || [], u.exam.day, o.useDate));
      if (o.swap && info.some(i => i.reviews.length)) { swapped++; seen.add(key); return; }
      seen.add(key); picked.push({ ...u, qs: qs.map((q, i) => Object.assign(q, { amended: info[i] })) }); left -= qs.length;
    };
    units.forEach(u => { if (left <= 0) return; if (u.qs.length <= left) take(u, u.qs.length); else held.push(u); });
    held.forEach(u => { if (left > 0) take(u, left); });
    const out = [], singles = picked.filter(u => u.single || !o.whole), groups = picked.filter(u => !u.single && o.whole); let sec = 0;
    const put = (q, u, s, n) => {
      q.source = `${u.exam.title} 第${q.section}問 問${q.subNo}`; q.pageExamId = u.exam.id; q.fromId = q.id; q.id = uid(); q.topic = q.topic || topicOf(q); q.level = levelOf(q);
      q.lead = u.single ? '' : (q.lead || '').replace(/（配点[^）]*）/g, '').replace(/^次の問い（A[^）]*）に答えよ。\n?/, '').replace(/^[A-D][\s　]+/, '');
      if (!u.single && !o.whole) q.lead = q.lead.replace(/，?後の問い（問[^）]*）に答えよ。/, '，問いに答えよ。');
      if (!(q.image && q.imageKind === 'page')) shuffleOptions(q, rng);
      q.section = s; q.subNo = n; out.push(q);
    };
    if (singles.length) { sec++; singles.forEach((u, i) => u.qs.forEach(q => put(q, u, sec, i + 1))); }
    groups.forEach(u => { sec++; u.qs.forEach((q, i) => put(q, u, sec, i + 1)); });
    return { questions: out, pool, candidates: units.length, shortage: Math.max(0, left), swapped };
  }

  // ------------------------------------------------------------------ 用語問題の自動生成
  let TERMS = []; const BY_TERM = new Map();
  const setTerms = list => { TERMS = list || []; BY_TERM.clear(); TERMS.forEach(t => BY_TERM.set(t.term, t)); };
  const TERM_TYPES = ['choice', 'multi', 'fill', 'short', 'text'];
  function termQuestion(t, type, rng, points) {
    const mates = shuffled(rng, TERMS.filter(x => x.group === t.group && x.term !== t.term)), wrong = mates.slice(0, 3);
    const q = { id: uid(), type, topic: t.topic, level: Math.min(3, t.level + (type === 'text' ? 1 : 0)), points: points || 5, term: t.term, hint: '', source: '自動生成', options: [] };
    if (type === 'choice') {
      const byDef = rng() < 0.5, list = shuffled(rng, [t, ...wrong]);
      q.text = byDef ? `次の説明に当てはまる語句として最も適当なものを一つ選べ。\n${t.def}` : `「${t.term}」の説明として最も適当なものを一つ選べ。`;
      q.options = list.map(x => byDef ? x.term : x.def); q.correct = [list.indexOf(t)]; q.hint = byDef ? '' : `${t.term}は、${t.def}のことです。`;
    } else if (type === 'multi') {
      // 正しい組を2つ、説明を入れ替えた誤りの組を2つ作る
      const [a, b, c] = wrong, list = shuffled(rng, [[t, t, 1], [a, a, 1], [b, c, 0], [c, b, 0]].filter(x => x[0] && x[1]));
      q.text = '語句と説明の組合せとして正しいものを、すべて選べ。'; q.options = list.map(([x, y]) => `${x.term} ― ${y.def}`); q.correct = list.map((x, i) => x[2] ? i : -1).filter(i => i >= 0);
    } else if (type === 'fill') q.text = `次の文の空欄に当てはまる語句を答えよ。\n${t.def}を、[[${t.term}]]という。`;
    else if (type === 'short') { q.text = `次の説明に当てはまる語句を答えよ。\n${t.def}`; q.answers = [t.term]; }
    else { q.type = 'text'; q.text = `「${t.term}」とは何か。30〜60字程度で説明せよ。`; q.modelAnswer = `${t.def}。`; }
    return normalizeQuestion(q);
  }

  // ------------------------------------------------------------------ 1問をもとに問題を作る
  // 問題文に出てくる用語と計算の種類を調べる。一般の言葉と紛らわしい用語は、専門用語として使われているときだけ拾う
  const TERM_RE = { 選択: /選択(?:演算|操作)|関係(?:演算|データベース)/, 結合: /表[^。]{0,12}結合|結合(?:演算|操作)/, 射影: /射影/, IP: /\bIP(?!v?\d?アドレス)\b/, HTTP: /HTTP(?!S)/, API: /\bAPI\b/, 平均値: /平均/, 画素: /画素|ピクセル/, 関数: /関数/, 変数: /変数/, 正規化: /正規化/, 階調: /階調|グレースケール/, 線形探索: /線形探索|順に(?:調べ|比較)/, フィッシング: /フィッシング/, 分散: /分散(?!型|処理)/, 完全性: /(?:機密性|可用性)[^。]*完全性|完全性/, モデル化: /モデル化|モデル/, モンテカルロ法: /モンテカルロ|乱数/, 待ち行列: /待ち行列|待ち(?:時間|人数)/, 公開鍵暗号方式: /公開鍵|秘密鍵/, 共通鍵暗号方式: /共通鍵/, デジタル署名: /(?:デジタル|電子)署名/, ランサムウェア: /ランサムウェア|マルウェア/, パリティビット: /パリティ|チェックディジット|誤り検出/, 符号化: /符号化|2進/, 主記憶装置: /主記憶|メモリ/, 補助記憶装置: /補助記憶/, 線: /$^/ };
  const CALC_RE = { dec2bin: /2進/, bin2dec: /2進/, dec2hex: /16進/, hex2dec: /16進/, binadd: /2進|桁上がり|加算/, bits: /ビット/, patterns: /ビット|通り/, image: /画素|解像度|ピクセル/, sound: /標本化|サンプリング|量子化/, transfer: /bps|通信速度|転送/, hosts: /IPv4|IPアドレス|サブネット|ネットワーク部/, trace: /\(\d\d\)|プログラム/, countif: /\(\d\d\)|プログラム|配列/, median: /中央値|箱ひげ|四分位/, mean: /平均/ };
  function relatedKeys(q) {
    if (q.keys) return q.keys;
    const all = nfkc([q.lead, q.text, ...q.options, ...q.groups.flatMap(g => g.options), ...q.answers, q.modelAnswer].join('\n'));
    const n = t => { const re = TERM_RE[t.term]; return (all.match(re ? new RegExp(re.source, 'g') : new RegExp(nfkc(t.term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length; };
    return {
      terms: TERMS.map(t => [t.term, n(t) * (t.topic === q.topic ? 2 : 1)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]),
      calc: Object.keys(CALC_RE).filter(k => CALC_RE[k].test(all) && (k !== 'trace' && k !== 'countif' || q.topic === 'プログラミング'))
    };
  }
  const hasText = q => !!(q.text || '').trim() && !q.outline;
  // 共通テスト型（解答記号と解答群）の1か所だけを取り出して、1つの問いにする
  function fromMark(q, type, rng) {
    const out = [], numeric = /当てはまる(?:数字|文字|数値)/.test(q.text), choice = (l, a) => { const g = q.groups.find(x => x.labels.includes(l) && !x.uncertain), i = g ? markToIndex(g, a) : -1; return i >= 0 ? g.options[i] : ''; };
    // 「空欄ア・イに入れるのに…選べ。」のような指示文は、1か所だけの問いには合わないので除く
    const strip = t => t.replace(/[^。\n]*空欄【[^。\n]*(?:。|$)/gm, '').replace(/[^。\n]*(?:同じものを繰り返し選んでもよい|解答の順序は問わない)。/g, '');
    q.marks.forEach(m => m.labels.forEach((l, k) => {
      const g = q.groups.find(x => x.labels.includes(l) && !x.uncertain), right = m.anyOrder ? '' : choice(l, m.answers[k]); if (!right.trim()) return;
      const parts = q.text.split(/\n(?=[a-d][\s　])/), at = parts.findIndex(p => strip(p).includes(`【${l}】`)); if (at < 0) return;
      const small = parts.length > 1 && /^[a-d][\s　]/.test(parts[at]); let text = strip(small ? parts[at].replace(/^[a-d][\s　]+/, '') : q.text), ok = true;
      const asks = new RegExp(`(?:選べ|答えよ)。?\\s*【${l}】`).test(text); // 「〜を選べ。【ア】」の形か、文章の途中の空欄か
      if (!asks && !new RegExp(`【${l}】[^\\n]`).test(text)) return;
      // ほかの空欄は正解で埋めて、この1か所だけを問う。中身が図の中にあって埋められないときは作らない
      q.marks.forEach(o => o.labels.forEach((x, j) => { if (x === l || !text.includes(`【${x}】`)) return; const v = choice(x, o.answers[j]) || (numeric ? nfkc(o.answers[j] || '') : ''); if (!v) ok = false; text = text.split(`【${x}】`).join(v); }));
      if (!ok || /【[ァ-ヶ]】/.test(text.split(`【${l}】`).join(''))) return;
      const sentence = right.length >= 18, base = { id: uid(), topic: q.topic, points: q.points > 8 ? 5 : q.points || 5, lead: small ? '' : (q.lead || '').replace(/（配点[^）]*）/g, '').replace(/^次の問い（(?:問|A)[^）]*）に答えよ。\n?/, '').replace(/，?後の問い（問[^）]*）に答えよ。/, '，問いに答えよ。'), source: q.source, options: [], hint: '', pageNum: q.pageNum, pageExamId: q.pageExamId };
      if (q.image && /[図表]/.test(text)) Object.assign(base, { image: q.image, imageVisible: true, imageKind: q.imageKind, imageSize: q.imageSize });
      const stem = (asks ? text.replace(/，?(?:次|後|下)の[^。\n]*のうちから一つ(?:ずつ)?選べ。/, '一つ選べ。').replace(`【${l}】`, '') : text.split(`【${l}】`).join('【　　】')).replace(/\n{3,}/g, '\n\n').trim();
      if (type === 'choice') {
        const i = g.options.indexOf(right), wrong = shuffled(rng, g.options.filter((o, n) => n !== i && o.trim() && normAnswer(o) !== normAnswer(right) && g.options.findIndex(y => normAnswer(y) === normAnswer(o)) === n)).slice(0, 3); if (wrong.length < 2) return;
        const opts = shuffled(rng, [right, ...wrong]);
        out.push({ ...base, type, text: (asks ? '' : '空欄【　　】に入れるのに最も適当なものを一つ選べ。\n') + stem, options: opts, correct: [opts.indexOf(right)] });
      } else if (type === 'judge') {
        // 「〜に関する記述として最も適当なもの」のように、選択肢だけで正誤が決まる問いに限る
        if (!asks || !sentence || stem.length > 100 || !/(?:記述|説明)として/.test(stem) || /適当でない|誤っている|[図表]\s*\d|下線|この|次の文章|会話/.test(stem) || !/[。るいたすむ]$/.test(right)) return;
        const s = rng() < 0.5 ? right : pick(rng, g.options), yes = s === right, about = (stem.match(/([^。\n]+?)(?:に関する|について(?:の)?)(?:記述|説明)として/) || [])[1];
        out.push({ ...base, type: 'choice', text: `${about ? `${about}に関する` : ''}次の記述が正しければ「正しい」、誤っていれば「誤り」を選べ。\n${s}`, options: ['正しい', '誤り'], correct: [yes ? 0 : 1], hint: yes ? '' : `正しい記述の例：${right}`, image: null, lead: '' });
      } else if (!sentence && right.length <= 14 && !asks && !/[ぁ-ん]$/.test(right) && /^(?=.*[ぁ-んァ-ヶ一-龥A-Za-z].)[^[\]（）()【】]+$/.test(right)) {
        if (type === 'short') out.push({ ...base, type, text: `空欄【　　】に当てはまる語句を答えよ。\n${stem}`, answers: [right] });
        if (type === 'fill') out.push({ ...base, type, text: `次の文章の空欄に当てはまる語句を答えよ。\n${stem.replace('【　　】', () => `[[${right}]]`).split('【　　】').join('（同じ語句）')}` });
      }
    }));
    return out.map(x => normalizeQuestion(x));
  }
  function fromChoice(q, type, rng) {
    const right = q.type === 'choice' ? q.options[q.correct[0]] : q.type === 'short' ? q.answers[0] : ''; if (!right) return [];
    const base = { id: uid(), topic: q.topic, points: q.points, lead: q.lead, source: q.source, hint: q.hint, options: [], image: q.image, imageKind: q.imageKind, imageSize: q.imageSize, imageVisible: q.imageVisible };
    const t = q.text.replace(/として最も(?:適当|適切)なものを(?:一つ)?選べ/, 'を答えよ').replace(/に最も(?:適当|適切)なものを(?:一つ)?選べ/, 'を答えよ').replace(/(?:正しいもの|適切なもの|最も適当なもの)を(?:一つ)?選べ/, '答えよ');
    if (right.length > 16) return [];
    if (type === 'short') return q.type === 'short' ? [] : [normalizeQuestion({ ...base, type, text: t, answers: [right] })];
    if (type === 'fill') return [normalizeQuestion({ ...base, type, text: `${t}\n答え: [[${right}]]` })];
    return [];
  }
  // how: change=数字や並びを変える / convert=形式を変える / related=同じ用語・分野の別の問題
  function similar(src, o) {
    const rng = makeRng(o.seed), how = o.how || ['change', 'convert', 'related'], q = normalizeQuestion(clone(src)), out = [], seen = new Set([hasText(q) ? normAnswer(fullText(q)) : '']);
    const okType = t => !o.type || o.type === t, okLevel = x => !o.level || levelOf(x) === Number(o.level);
    const add = (x, h, note) => { const key = normAnswer(fullText(x) + answerText(x)); if (seen.has(key) || !usable(x) || !okType(x.type)) return false; seen.add(key); x.id = uid(); x.level = levelOf(x); out.push({ how: h, note, q: x }); return true; };
    if (hasText(q)) {
      if (how.includes('change') && okType(q.type)) for (let i = 0, n = 0; i < 12 && n < (q.gen ? 3 : 1); i++) {
        const [x] = remake([q], 'Form-B', { shuffle: true, num: true, slide: true, phrase: true, pointMode: 'manual' }, `${o.seed}|${i}`);
        if (JSON.stringify([x.text, x.options, x.groups, x.lead]) !== JSON.stringify([q.text, q.options, q.groups, q.lead]) && add(x, 'change', q.gen || /進数/.test(q.text) && x.text !== q.text ? '数字を変えました' : x.type === 'fill' ? '空欄の場所を変えました' : '選択肢の順番や言い回しを変えました')) n++;
      }
      if (how.includes('convert')) {
        const types = shuffled(rng, ['choice', 'judge', 'short', 'fill']);
        const made = types.map(t => shuffled(rng, q.type === 'mark' ? fromMark(q, t, rng) : fromChoice(q, t, rng)));
        for (let r = 0; r < 4; r++) made.forEach(l => { if (l[r]) add(l[r], 'convert', q.type === 'mark' ? '空欄1か所を取り出して、形式を変えました' : '答え方の形式を変えました'); });
      }
    }
    if (how.includes('related')) {
      const k = relatedKeys(q), want = o.type ? [o.type] : ['choice', 'short', 'fill', 'multi', 'choice', 'text'], pool = shuffled(rng, (o.pool || []).map(x => normalizeQuestion(clone(x))).filter(x => x.topic === q.topic && x.id !== q.id && x.fromId !== q.id && okType(x.type) && okLevel(x))), limit = out.length + Math.max(o.count * 2, 8); let n = 0;
      const terms = k.terms.map(t => BY_TERM.get(t)).filter(t => t && (!o.level || t.level === Number(o.level)));
      const same = shuffled(rng, TERMS.filter(t => (!q.topic || t.topic === q.topic) && !k.terms.includes(t.term) && (o.level ? t.level === Number(o.level) : Math.abs(t.level - levelOf(q)) < 2)));
      const near = terms.length ? shuffled(rng, same).sort((a, b) => terms.some(t => t.group === b.group) - terms.some(t => t.group === a.group)) : same, T = terms.concat(near), calcs = shuffled(rng, k.calc.filter(c => !o.level || GEN_LEVEL[c] === Number(o.level)));
      for (let i = 0; i < 40 && out.length < limit; i++) {
        const c = calcs[i], t = T[i], b = pool[i];
        if (c && (!o.type || GEN_TYPES.includes(o.type))) add(generate(c, o.type || pick(rng, GEN_TYPES), rng, q.points > 8 ? 5 : q.points), 'related', 'もとの問題と同じ考え方の計算問題です');
        if (t && TERM_TYPES.includes(want[n % want.length])) { add(termQuestion(t, want[n % want.length], rng, q.points > 8 ? 5 : q.points), 'related', terms.includes(t) ? `もとの問題に出てくる「${t.term}」を問います` : `同じ分野（${t.topic}）の用語を問います`); n++; }
        if (b) add(clone(b), 'related', `同じ分野（${q.topic}）の問題です`);
        if (!c && !t && !b) break;
      }
    }
    // 作り方がかたよらないように、順番に1つずつ取り出す
    const by = how.map(h => out.filter(x => x.how === h)), res = [];
    while (res.length < o.count && by.some(l => l.length)) by.forEach(l => { if (l.length && res.length < o.count) res.push(l.shift()); });
    return res;
  }
  // 生成AI（Geminiなど）に頼むときの文章。返事はそのまま「テキスト」として読み込める形にしてもらう
  function aiPrompt(src, o) {
    const q = normalizeQuestion(clone(src)), k = relatedKeys(q), type = o.type ? TYPES[o.type] : '選択式・穴埋め・短答を混ぜる', sample = toRawText([
      normalizeQuestion({ type: 'choice', subNo: 1, text: '（問題文）', options: ['（選択肢1）', '（選択肢2）', '（選択肢3）', '（選択肢4）'], correct: [1], points: 5, hint: '（解説）' }),
      normalizeQuestion({ type: 'short', subNo: 2, text: '（問題文）', answers: ['（正解）'], points: 5, hint: '（解説）' })]);
    return `あなたは高校「情報I」の先生です。下の【もとの問題】と同じ学習内容で、オリジナルの新しい問題を${o.count || 3}問作ってください。

条件
・分野：${q.topic || '情報I'}${k.terms.length ? `（${k.terms.slice(0, 5).join('、')}）` : ''}
・形式：${type}
・難易度：${o.level ? LEVELS[o.level] : LEVELS[levelOf(q)]}
・もとの問題の文章をそのまま使わず、場面や数値を変える
・正解は必ず1通りに決まるようにし、計算は検算する
・図がなくても解ける問題にする
・前置きや説明は書かず、次の【書き方】とまったく同じ形で出力する

【書き方】
${sample}

【もとの問題】
${hasText(q) ? toRawText([Object.assign(clone(q), { section: 1, subNo: 1 })]) : `${q.source || '共通テストの過去問'}（${q.topic}・${LEVELS[levelOf(q)]}）`}`;
  }

  // ------------------------------------------------------------------ テストの自動組み立て
  // rows: [{type, count, points}]、pool: 問題の候補（built-in・自作・過去問）
  const GEN_TOPIC = Object.fromEntries(Object.keys(GENERATORS).map(k => [k, GENERATORS[k](makeRng(k)).topic]));
  function buildExam(rows, pool, o) {
    const rng = makeRng(o.seed), used = new Set(), seen = new Set(), out = [];
    let shortage = 0, relaxed = 0;
    rows.forEach((row, ri) => {
      const topicOk = q => !o.topics || !o.topics.length || o.topics.includes(q.topic);
      const all = shuffled(rng, pool.filter(q => q.type === row.type && topicOk(q) && !used.has(q.id)));
      // 難易度の指定があるときは合うものを先に使い、足りない分だけ近い難易度で補う
      const cand = row.level ? all.filter(q => levelOf(q) === row.level) : all, spare = row.level ? all.filter(q => levelOf(q) !== row.level).sort((a, b) => Math.abs(levelOf(a) - row.level) - Math.abs(levelOf(b) - row.level)) : [];
      const gens = o.generators !== false && GEN_TYPES.includes(row.type) ? Object.keys(GENERATORS).filter(k => (!row.level || GEN_LEVEL[k] === row.level) && topicOk({ topic: GEN_TOPIC[k] })) : [];
      const terms = o.generators !== false && TERM_TYPES.includes(row.type) ? shuffled(rng, TERMS.filter(t => topicOk(t) && !seen.has(t.term) && (!row.level || Math.min(3, t.level + (row.type === 'text' ? 1 : 0)) === row.level))) : [];
      for (let i = 0; i < row.count; i++) {
        let q = null;
        // 内蔵・自作・過去問、用語問題、計算問題を、およそ 4:4:2 で混ぜる
        const w = [cand.length ? 4 : 0, terms.length ? 4 : 0, gens.length ? 2 : 0], r = rng() * (w[0] + w[1] + w[2]), kind = r < w[0] ? 0 : r < w[0] + w[1] ? 1 : w[2] ? 2 : 0;
        if (kind === 2) for (let t = 0; t < 40 && !q; t++) { const g = generate(pick(rng, gens), row.type, rng, row.points); if (!seen.has(g.text)) q = g; }
        while (kind && !q && terms.length) { const t = terms.shift(); if (!seen.has(t.term) && !out.some(x => (answerText(x) + x.text).includes(t.term))) { seen.add(t.term); q = termQuestion(t, row.type, rng, row.points); } }
        if (!q && !cand.length && spare.length) { cand.push(spare.shift()); relaxed++; }
        if (!q && cand.length) { const c = cand.shift(); used.add(c.id); q = normalizeQuestion(clone(c)); q.id = uid(); if (!(q.image && q.imageKind === 'page')) shuffleOptions(q, rng); }
        if (!q) {
          shortage++;
          q = normalizeQuestion({ type: row.type, text: '', placeholder: true, options: row.type === 'choice' || row.type === 'multi' ? ['', '', '', ''] : [] });
        }
        seen.add(q.text);
        q.section = ri + 1; q.subNo = i + 1; q.points = row.points;
        out.push(q);
      }
    });
    return { questions: out, shortage, relaxed };
  }

  // ------------------------------------------------------------------ 改正・旧用語チェック
  // action: replace（置き換えてよい）／ review（人が判断する。自動では選ばない）
  function scanText(text, rule) {
    const hits = [], t = String(text || '');
    if (!rule.oldWord) return hits;
    let from = 0, i;
    while ((i = t.indexOf(rule.oldWord, from)) >= 0) {
      from = i + rule.oldWord.length;
      // すでに新表記になっている箇所（例:「X（旧Twitter）」の中のTwitter）は除く
      const inNew = rule.newWord && rule.newWord.includes(rule.oldWord) && (() => {
        const off = rule.newWord.indexOf(rule.oldWord); return t.substr(i - off, rule.newWord.length) === rule.newWord;
      })();
      if (!inNew) hits.push({ index: i, around: t.slice(Math.max(0, i - 12), from + 12).replace(/\n/g, ' ') });
    }
    return hits;
  }
  function fieldsOf(q) {
    const f = [{ key: 'text', name: '問題文', get: () => q.text, set: v => { q.text = v; } }];
    if (q.lead) f.push({ key: 'lead', name: 'リード文', get: () => q.lead, set: v => { q.lead = v; } });
    q.options.forEach((_, i) => f.push({ key: 'opt' + i, name: `選択肢${optLabel(i)}`, opt: i, get: () => q.options[i], set: v => { q.options[i] = v; } }));
    q.groups.forEach((g, gi) => g.options.forEach((_, i) => f.push({ key: `g${gi}-${i}`, name: `解答群${groupMark(g, i)}`, grp: g, gi: i, get: () => g.options[i], set: v => { g.options[i] = v; } })));
    q.answers.forEach((_, i) => f.push({ key: 'ans' + i, name: '正解', get: () => q.answers[i], set: v => { q.answers[i] = v; } }));
    if (q.modelAnswer) f.push({ key: 'model', name: '模範解答', get: () => q.modelAnswer, set: v => { q.modelAnswer = v; } });
    if (q.hint) f.push({ key: 'hint', name: 'ヒント・解説', get: () => q.hint, set: v => { q.hint = v; } });
    return f;
  }
  function scanQuestions(questions, rules) {
    const out = [];
    const active = rules.filter(r => r.enabled);
    questions.forEach((q, qi) => fieldsOf(q).forEach(f => active.forEach(r => {
      const hits = scanText(f.get(), r);
      if (!hits.length) return;
      let action = r.newWord ? (r.action || 'replace') : 'review', warn = '';
      if (f.opt !== undefined) {
        const after = replaceText(f.get(), r);
        if (q.options.some((o, i) => i !== f.opt && normAnswer(o) === normAnswer(after))) { action = 'review'; warn = '置き換えると別の選択肢と同じ内容になります'; }
        else if (!q.correct.includes(f.opt)) { action = 'review'; warn = '誤答の選択肢です。わざと古い内容にしている可能性があります'; }
      }
      if (f.grp) {
        const after = replaceText(f.get(), r), right = q.marks.some(m => m.labels.some(l => f.grp.labels.includes(l)) && m.answers.some(a => markToIndex(f.grp, a) === f.gi));
        if (f.grp.options.some((o, i) => i !== f.gi && normAnswer(o) === normAnswer(after))) { action = 'review'; warn = '置き換えると別の選択肢と同じ内容になります'; }
        else if (!right) { action = 'review'; warn = '誤答の選択肢です。わざと古い内容にしている可能性があります'; }
      }
      if (f.key.startsWith('ans')) { action = 'review'; warn = '正解欄です。旧称そのものを問う問題ではないか確認してください'; }
      out.push({ qIndex: qi, qId: q.id, field: f.key, where: `第${q.section}問 問${q.subNo}（${f.name}）`, oldWord: r.oldWord, newWord: r.newWord || '', note: r.note || '', category: r.category, effectiveDate: r.effectiveDate || '', sourceUrl: r.sourceUrl || '', action, warn, around: hits[0].around, count: hits.length, ruleId: r.id });
    })));
    return out;
  }
  function replaceText(text, r) {
    const hits = scanText(text, r);
    let t = text;
    for (let i = hits.length - 1; i >= 0; i--) t = t.slice(0, hits[i].index) + r.newWord + t.slice(hits[i].index + r.oldWord.length);
    return t;
  }
  function applyPatch(questions, p) {
    const q = questions[p.qIndex];
    if (!q || !p.newWord) return false;
    const f = fieldsOf(q).find(x => x.key === p.field);
    if (!f) return false;
    const after = replaceText(f.get(), p);
    if (after === f.get()) return false;
    f.set(after); return true;
  }
  // 日本の年度（4月始まり）
  function fiscalYear(d) { const x = d || new Date(); return x.getMonth() >= 3 ? x.getFullYear() : x.getFullYear() - 1; }
  const eraYear = y => y >= 2019 ? `令和${y - 2018 === 1 ? '元' : y - 2018}` : `平成${y - 1988}`;

  // ------------------------------------------------------------------ テキスト → 問題
  const TYPE_WORDS = { 選択: 'choice', 単一選択: 'choice', 複数選択: 'multi', 穴埋め: 'fill', 短答: 'short', 記述: 'text', マーク: 'mark' };
  const TYPE_TAG = { choice: '', multi: '[複数選択] ', fill: '[穴埋め] ', short: '[短答] ', text: '[記述] ', mark: '[マーク] ' };

  const LABEL_SEQ = '[ア-ン](?:\\s*[・,、，~〜～\\-－−]?\\s*[ア-ン])*';
  function expandLabels(s) {
    const t = nfkc(s).replace(/\s/g, '').replace(/[−–—]/g, '-');
    const r = t.match(/^([ア-ン])[~〜]([ア-ン])$/);
    if (r) { const a = KANA.indexOf(r[1]), b = KANA.indexOf(r[2]); if (a >= 0 && b >= a) return KANA.slice(a, b + 1); }
    return (t.match(/[ア-ン]/g) || []);
  }

  // 選択肢の番号。PDFによっては丸数字が別の文字（ǎ Ǐ ǐ …や外字）に化けて出てくる
  const REAL_MARK = '⓪①-⑳ⓐ-ⓙ', ODD_MARK = '\\u01CD-\\u01DC\\uE000-\\uF8FF';
  const MARK_HEAD = new RegExp(`^[${REAL_MARK}${ODD_MARK}]`), MARK_SPLIT = new RegExp(`([${REAL_MARK}${ODD_MARK}])`);

  // 本文に出てくる解答記号のうち、数字を直接マークするものと、すでに解答群があるものを除く
  function newLabels(text, used) {
    const all = [], digit = new Set();
    text.split(/。|\n\n/).forEach(s => {
      const ls = []; s.replace(/【([ア-ン])】(?:[～〜]【([ア-ン])】)?/g, (m, a, b) => { const i = KANA.indexOf(a), j = b ? KANA.indexOf(b) : i; for (let k = i; k <= j; k++) ls.push(KANA[k]); return m; });
      if (/数字(?:または文字|や文字|，文字)?をマーク/.test(s)) ls.forEach(l => digit.add(l)); all.push(...ls);
    });
    return [...new Set(all)].filter(l => !digit.has(l) && !used.includes(l));
  }

  // 「ア」と「の解答群」が別の行に分かれて出てくるPDFをつなぎ直す
  function joinGroupHeads(lines) {
    lines = lines.map(l => /の解答群/.test(l) ? l.replace(/^((?:\s*[・～〜，,]?\s*【[ア-ン]】)+)\s*(?=の解答群)/, m => m.replace(/[【】]/g, ' ').trim() + ' ') : l);
    const only = new RegExp(`^\\s*${LABEL_SEQ}\\s*$`), tail = /^\s*の解答群/, out = [];
    for (let i = 0; i < lines.length; i++) {
      if (tail.test(lines[i])) {
        if (out.length && only.test(out[out.length - 1])) { out.push(out.pop() + ' ' + lines[i].trim()); continue; }
        if (i + 1 < lines.length && only.test(lines[i + 1])) { out.push(lines[i + 1] + ' ' + lines[i].trim()); i++; continue; }
      }
      out.push(lines[i]);
    }
    return out;
  }

  function parseRawText(text) {
    // 画像から読んだ文章では、選択肢の番号の前に見えない印（U+2060）が付いている。文中の「①の機器」などと区別するため
    const marked = String(text).includes('\u2060'), HEAD = marked ? new RegExp(`^\u2060[${REAL_MARK}]`) : MARK_HEAD, SPLIT = marked ? new RegExp(`\u2060([${REAL_MARK}])`) : MARK_SPLIT;
    const lines = joinGroupHeads(String(text || '').split(/\r?\n/));
    const strict = lines.some(l => /^\s*[【\[［〔]?問\s*[0-9０-９]+/.test(l));
    const exam = lines.some(l => /^\s*[【\[［]?第\s*[0-9０-９一二三四五六七八九十]+\s*問/.test(l));
    const qs = [], boxed = /【[ア-ン]】/.test(text); // OCRで読んだ共通テスト型（解答記号を【ア】と書く）
    let figs = [], part = 0, turned = false; // part: 直前の選択肢のあとから、いま読んでいる所までの本文の始まり
    let section = 1, q = null, page = 0, mode = 'text', group = null, lead = [], started = !exam, sawSection = false;
    const push = () => { if (q) qs.push(q); q = null; };
    const open = (no, body) => {
      push();
      q = { id: uid(), section, subNo: no, pageNum: page || undefined, text: body, lead: lead.join('\n').trim(), options: [], points: null, hint: '', type: '', topic: '', marks: [], groups: [], keywords: [], answers: [], modelAnswer: '', _ans: '' };
      lead = []; mode = 'text'; group = null; part = 0; if (figs.length) { q.figs = figs; figs = []; }
      const t = q.text.match(/^\s*[\[［【]([^\]］】]+)[\]］】]\s*/);
      if (t && TYPE_WORDS[t[1]]) { q.type = TYPE_WORDS[t[1]]; q.text = q.text.slice(t[0].length); }
    };
    for (const rawLine of lines) {
      const raw = rawLine.replace(/\s+$/, ''), line = raw.trim();
      let m;
      if ((m = line.match(/^===PAGE:(\d+)===/))) { page = parseInt(m[1], 10); turned = true; continue; }
      if ((m = line.match(/^===FIG:([\w-]+):([ア-ン]*)(:選択肢)?===$/))) {
        if (m[3] && q) part = q.text.length; // 選択肢が図の中にあるので、ここまでの解答記号は後の解答群のものではない
        if (!started) continue;
        if (q) { (q.figs = q.figs || []).push(m[1]); q.seen = (q.seen || '') + m[2]; if (mode === 'group') mode = 'text'; } else { figs.push(m[1]); }
        continue;
      }
      if (!line) { if (q && mode === 'text' && q.text) q.text += '\n'; else if (q && mode === 'group' && group && group.options.length && boxed) { mode = 'text'; } continue; }
      if ((m = line.match(/^[【\[［]?第\s*([0-9０-９一二三四五六七八九十]+)\s*[問章節]\s*[】\]］]?\s*(.*)$/)) && Number.isFinite(toNum(m[1]))) {
        // 「第1問に答えよ」のような文中の言及ではなく、見出しだけを大問とみなす
        if (!/^(?:の|を|は|に|から|で)/.test(m[2])) {
          push();
          // 表紙の「問題選択方法」の表などを大問と取りちがえていたら、最初の第1問で数え直す
          if (toNum(m[1]) === 1 && qs.length && qs.every(x => x._leadOnly)) { qs.length = 0; lead = []; }
          if (lead.length && sawSection) { open(1, lead.splice(0).join('\n')); q._leadOnly = true; push(); }
          section = toNum(m[1]); started = true; sawSection = true; lead = [];
          const rest = m[2].replace(/^[（(]\s*(?:必答問題|選択問題)\s*[)）]/, '').replace(/[（(［\[]\s*(?:配点|計)\s*[0-9０-９]+\s*点?\s*[)）\]］]/, '').trim();
          if (rest) lead.push(rest);
          continue;
        }
      }
      // ページが変わって選択肢の続きでなければ、本文に戻る
      if (turned && boxed && mode === 'group' && group && group.options.length && !HEAD.test(line)) mode = 'text';
      turned = false;
      if (!started) continue; // 表紙・注意事項
      if (/^[-－―ー—–]\s*[0-9０-９]+\s*[-－―ー—–]$/.test(line) || /^[（(]\s*[0-9０-９]{3,5}\s*[-－―ー—–]\s*[0-9０-９]+\s*[)）]$/.test(line) || (exam && /^(?:旧)?情\s*報\s*(?:Ⅰ|I)?$/.test(line))) continue; // ページ番号・欄外の科目名
      const qm = strict
        ? line.match(/^[【\[［〔]?問\s*([0-9０-９]+)\s*[】\]］〕]?[.．:：)）]?\s*(.*)$/)
        : line.match(/^(?:設問|Q)?\s*([0-9０-９]+)\s*[.．:：)）\]］]\s*(.*)$/) || line.match(/^(?:設問|Q)\s*([0-9０-９]+)\s+(.*)$/);
      // 「A 次の文章を読み，後の問い（問1～4）に答えよ」は、次の問いのリード文
      if (boxed && /^[A-DＡ-Ｄ][\s　].*(?:問い|答えよ)/.test(line)) { push(); lead.push(raw); continue; }
      if (qm && !/^[【\[［〔]?問\s*[0-9０-９]+(?:の|と|から|に|で|は|を|が|[~〜～])/.test(line)) { open(toNum(qm[1]), qm[2]); continue; }
      if (!q) { if (exam) { lead.push(raw); } continue; }

      if ((m = line.match(new RegExp(`^[＜<〈【〔\\[［]?\\s*(${LABEL_SEQ})\\s*の解答群\\s*[＞>〉】〕\\]］]?\\s*(.*)$`)))) {
        group = { labels: expandLabels(m[1]), options: [] }; q.groups.push(group); mode = 'group';
        if (!m[2] || !SPLIT.test(m[2])) continue;
      } else if (/^の解答群(?!の)/.test(line)) { group = { labels: [], options: [] }; q.groups.push(group); mode = 'group'; continue; } else if (/^[〔【［\[]?(?:選択肢|解答群)[〕】］\]]?\s*[:：]?$/.test(line)) { mode = 'options'; continue; }

      // 「答え: [[25]]」のように空欄を含む行は、正解の指定ではなく穴埋めの本文
      if ((m = line.match(/^(?:正解|正答|答え|答|解答)\s*[:：]\s*(.+)$/)) && !/\[\[.+?\]\]/.test(line)) { q._ans = m[1].trim(); mode = 'meta'; continue; }
      if ((m = line.match(/^(?:ヒント|解説)\s*[:：]\s*(.+)$/))) { q.hint = m[1].trim(); mode = 'hint'; continue; }
      if ((m = line.match(/^配点\s*[:：]\s*([0-9０-９]+)/))) { q.points = toNum(m[1]); mode = 'meta'; continue; }
      if ((m = line.match(/^キーワード\s*[:：]\s*(.+)$/))) { q.keywords = m[1].split(/[,、，]/).map(s => s.trim()).filter(Boolean); mode = 'meta'; continue; }
      if ((m = line.match(/^模範解答\s*[:：]\s*(.+)$/))) { q.modelAnswer = m[1].trim(); mode = 'model'; continue; }
      if ((m = line.match(/^分野\s*[:：]\s*(.+)$/))) { q.topic = m[1].trim(); mode = 'meta'; continue; }
      if ((m = line.match(/^部分点\s*[:：]\s*(.+)$/))) { q.partial = /あり|する|1/.test(nfkc(m[1])); mode = 'meta'; continue; }

      // 見出しのない選択肢の並び:「空欄【ア】に入れるのに…後の⓪～④のうちから」のように、直前の本文に出た記号のもの
      if (boxed && mode !== 'group' && (marked ? /^\u2060[⓪①]/ : /^[⓪①](?![～〜])/).test(line)) {
        // 「…のうちから一つ選べ。【オ】」の段落に記号があればそれを、なければそれまでに出た記号を割り当てる
        const used = q.groups.reduce((a, g) => a.concat(g.labels), []), ask = q.text.slice(part).split(/\n{2,}|\n(?=[a-d]　)/).filter(b => /のうちから/.test(b)).pop(), own = ask ? newLabels(ask, used) : [];
        const seen = own.length ? own : newLabels(q.text.slice(part), used);
        group = { labels: seen, options: [] }; q.groups.push(group); mode = 'group';
      }
      if (boxed && mode === 'group' && group && group.options.length && /^[a-dａ-ｄ][\s　]/.test(line)) mode = 'text';
      if (boxed && mode === 'text' && q.groups.length && part < q.text.length && !q.text.slice(part).trim()) part = q.text.length;
      if (boxed && mode === 'group' && group === q.groups[q.groups.length - 1]) part = q.text.length;
      if ((HEAD.test(line) && !/^.[～〜]/.test(line)) || (mode === 'group' && SPLIT.test(line) && !/の解答群/.test(line.split(SPLIT)[0]) && group && !group.options.length)) {
        const parts = line.split(SPLIT), target = mode === 'group' && group ? group.options : q.options;
        if (!target.length && parts[1] === '①') { if (mode === 'group' && group) group.base = 1; else q._base = 1; } // ①から始まる選択肢
        for (let k = 1; k < parts.length; k += 2) {
          target.push(parts[k + 1].trim());
          // 番号が⓪①②…と順につながらない、または化けた文字なら、読み取りに自信がないと記録する
          const g = mode === 'group' ? group : null;
          if (g && parts[k] !== groupMark(g, g.options.length - 1)) g.uncertain = true;
        }
        if (mode !== 'group') mode = 'options';
        continue;
      }
      if (mode === 'group' && group && (!group.options.length || group.bare)) {
        // 番号が消えているPDF: 行と広い空白を手がかりに選択肢を区切る（必ず人の確認が必要）
        if (/^[ａ-ｄa-d][\s　]/.test(line)) mode = 'text';
        else { group.bare = true; group.uncertain = true; line.split(/[\s　]{2,}/).filter(Boolean).forEach(o => group.options.push(o)); continue; }
      }
      if (!boxed && q.type !== 'text' && q.type !== 'fill' && q.type !== 'short') {
        const multi = line.split(/(?:^|\s+)([ア-コA-H])[.．]\s*/);
        if (multi.length >= 5 && !multi[0].trim()) { for (let k = 1; k < multi.length; k += 2) q.options.push(multi[k + 1].trim()); mode = 'options'; continue; }
        if ((m = line.match(/^([ア-ンA-H])\s*[.．:：)）]\s*(.*)$/)) || (mode === 'options' && (m = line.match(/^([0-9０-９]{1,2})\s*[.．:：)）]\s*(.*)$/)))) { q.options.push(m[2].trim()); mode = 'options'; continue; }
      }
      if (mode === 'text') q.text += (q.text ? '\n' : '') + raw;
      else if (mode === 'group' && group && group.options.length) group.options[group.options.length - 1] = (group.options[group.options.length - 1] + (boxed ? '' : ' ') + line).trim();
      else if (mode === 'options' && q.options.length) q.options[q.options.length - 1] = (q.options[q.options.length - 1] + ' ' + line).trim();
      else if (mode === 'hint') q.hint += '\n' + line;
      else if (mode === 'model') q.modelAnswer += '\n' + line;
    }
    push();
    if (lead.join('').trim() && sawSection) { open(1, lead.splice(0).join('\n')); q._leadOnly = true; push(); }
    const out = qs.map(finish);
    return marked ? JSON.parse(JSON.stringify(out).replace(/\u2060/g, '')) : out;
  }

  function finish(q, i) {
    q.text = q.text.replace(/\n{3,}/g, '\n\n').trim();
    delete q._leadOnly; q.groups.forEach(g => { delete g.bare; });
    const ans = q._ans; delete q._ans;
    if (!q.type) {
      // 解答記号が図のほうにある問題は、記号の付いていない最後の解答群に割り当てる
      const last = q.groups[q.groups.length - 1];
      if (last && !last.labels.length && q.seen) last.labels = [...new Set(q.seen)].filter(l => !q.groups.some(g => g.labels.includes(l)) && !q.text.includes(`【${l}】`));
      if (q.groups.length || /【[ア-ン]】/.test(q.text + (q.seen || ''))) q.type = 'mark';
      else if (/\[\[.+?\]\]/.test(q.text)) q.type = 'fill';
      else if (q.options.length) {
        const parts = ans.split(/[,、，・\s]+/).filter(Boolean);
        q.type = parts.length > 1 && parts.every(p => optIndex(p, q.options, q._base) >= 0) ? 'multi' : 'choice';
      }
      else if (q.keywords.length || q.modelAnswer) q.type = 'text';
      else if (ans) q.type = ans.length > 30 ? 'text' : 'short';
      else q.type = /(?:説明|述べ|理由|論じ)/.test(q.text) ? 'text' : 'short';
    }
    if (ans) setAnswer(q, ans);
    if (q.points === null) q.points = q.type === 'mark' && q.marks.length ? q.marks.reduce((s, m) => s + (m.points || 0), 0) || 5 : 5;
    delete q._base;
    return normalizeQuestion(q, i);
  }

  function optIndex(token, options, base) {
    const t = nfkc(token).trim().replace(/[.)]$/, '');
    if (CIRCLED.includes(token.trim())) { const k = CIRCLED.indexOf(token.trim()) - (base || 0); return k >= 0 && k < options.length ? k : -1; }
    let i = options.findIndex(o => normAnswer(o) === normAnswer(token));
    if (i >= 0) return i;
    i = KANA.indexOf(t); if (i >= 0 && i < options.length) return i;
    if (/^[A-Ha-h]$/.test(t)) { i = t.toUpperCase().charCodeAt(0) - 65; if (i < options.length) return i; }
    if (/^\d{1,2}$/.test(t)) { i = Number(t) - 1; if (i >= 0 && i < options.length) return i; }
    return -1;
  }

  function setAnswer(q, ans) {
    if (q.type === 'choice' || q.type === 'multi') {
      const whole = optIndex(ans, q.options, q._base);
      if (whole >= 0) q.correct = [whole];
      else q.correct = ans.split(/[,、，・\s]+/).filter(Boolean).map(p => optIndex(p, q.options, q._base)).filter(x => x >= 0);
    } else if (q.type === 'short') q.answers = ans.split(/\s*(?:\||または)\s*/).filter(Boolean);
    else if (q.type === 'text') q.modelAnswer = q.modelAnswer || ans;
    else if (q.type === 'mark') q.marks = parseMarks(ans);
  }

  // 「ア=3(2点), イ-ウ=1-4(4点)」（-でつなぐと順不同）
  function parseMarks(s) {
    return nfkc(s).replace(/[−–—]/g, '-').split(/[,、\n]+/).map(p => {
      const m = p.trim().match(/^([ア-ン](?:[・\-~〜]?[ア-ン])*)\s*=\s*(\S+?)\s*(?:\((\d+)点?\))?$/);
      if (!m) return null;
      const labels = expandLabels(m[1]), anyOrder = m[1].includes('-') && labels.length > 1;
      let a = m[2].split(/[・\-\/]/).filter(x => x !== '');
      if (a.length === 1 && labels.length > 1 && a[0].length === labels.length) a = a[0].split('');
      return { labels, answers: a, points: m[3] ? Number(m[3]) : 0, anyOrder };
    }).filter(Boolean);
  }
  const marksToText = marks => marks.map(m => `${m.labels.join(m.anyOrder ? '-' : '・')}=${m.answers.join(m.anyOrder ? '-' : '・')}${m.points ? `(${m.points}点)` : ''}`).join(', ');

  function toRawText(questions) {
    let out = '', last = null;
    questions.forEach(q => {
      if (q.section !== last) { out += `\n【第${q.section}問】\n`; last = q.section; }
      if (q.lead) out += q.lead + '\n';
      out += `問${q.subNo}. ${TYPE_TAG[q.type]}${q.text}\n`;
      if (q.type === 'choice' || q.type === 'multi') {
        if (q.options.length) out += '選択肢:\n' + q.options.map((o, i) => `${optLabel(i)}. ${o}\n`).join('');
        if (q.correct.length) out += `正解: ${q.correct.map(optLabel).join(', ')}\n`;
        if (q.type === 'multi' && q.partial) out += '部分点: あり\n';
      }
      if (q.type === 'mark') {
        q.groups.forEach(g => { out += `${g.labels.join('・')}の解答群\n` + g.options.map((o, i) => `${groupMark(g, i)} ${o}\n`).join(''); });
        if (q.marks.length) out += `正解: ${marksToText(q.marks)}\n`;
      }
      if (q.type === 'short' && q.answers.length) out += `正解: ${q.answers.join('|')}\n`;
      if (q.type === 'text') {
        if (q.keywords.length) out += `キーワード: ${q.keywords.join(', ')}\n`;
        if (q.modelAnswer) out += `模範解答: ${q.modelAnswer}\n`;
      }
      out += `配点: ${q.points}\n`;
      if (q.topic) out += `分野: ${q.topic}\n`;
      if (q.hint) out += `ヒント: ${q.hint}\n`;
      out += '\n';
    });
    return out.trim();
  }

  // ------------------------------------------------------------------ OCR結果の組み立て
  // pages: サーバーのOCRが返す1ページごとの「行」と「図」。読みやすい文章につなぎ直し、
  // 解答記号と選択肢の番号は「ア,イ,ウ…」「⓪,①,②…」の順に出るという規則も使って確定する
  const ODD = /([^\x00-\x7F])\1{3,}|それぞれぞれ|[のは，、]・[のがは]|^・[のがは]|[A-Za-z]\s*[～~][をのにが]|[～~]{2}|[～~]が|[，、,]{2}/; // 文字が抜けた・余分に読んだときに出やすい形
  function assembleOcr(pages) {
    const out = [], figs = [], warnings = [], doubts = [];
    let max = -1, started = false, expect = 0;
    const idx = c => KANA.indexOf(c);
    const label = cand => {
      if (cand.length === 1 && cand[0][1] === 1) { max = Math.max(max, idx(cand[0][0])); return cand[0][0]; } // PDFの文字から分かっているもの
      const ok = cand.filter(([c]) => idx(c) <= max + 4).map(([c, p]) => [c, p * (idx(c) <= max + 1 ? 1 : 0.5)]).sort((a, b) => b[1] - a[1]);
      const c = ok.length && ok[0][1] > 0.002 ? ok[0][0] : KANA[max + 1];
      max = Math.max(max, idx(c)); return c;
    };
    const MARKS = CIRCLED.slice(0, 10).concat(LETTERS), cjk = /[^\x00-\x7F]/;
    const tidy = s => s.replace(/(\S)\s+(\S)/g, (m, a, b) => cjk.test(a) || cjk.test(b) ? a + b : m).replace(/(\S)\s+(\S)/g, (m, a, b) => cjk.test(a) || cjk.test(b) ? a + b : m)
      .replace(/([^\x00-\x7F])\s*,\s*(?!\d)/g, '$1，').replace(/,\s*(?=[^\x00-\x7F])/g, '，').replace(/([^\x00-\x7F])\.(?=$|[^\x00-\x7F\d])/g, '$1。');
    // ページ番号の高さ（ページ番号ごと図とみなされたページで、図の下を切りそろえるために使う）
    const footY = pages.reduce((a, g) => a.concat(g.items.filter(r => r.type === 'row' && r.y0 > g.h * 0.83 && /\(\d{4}/.test(nfkc(r.tokens.map(t => t.s || '').join('')))).map(r => r.y0 / g.h)), []).sort((a, b) => a - b);
    pages.forEach(pg => {
      const { em, w, h } = pg;
      let rows = pg.items.filter(i => i.type === 'row'), fs = pg.items.filter(i => i.type === 'fig').map(f => ({ ...f }));
      const plain = r => r.tokens.map(t => t.t === 'text' ? t.s : t.t === 'box' ? '□' : '○').join('');
      if (rows.some(r => r.y0 < h * 0.35 && /^問\s*題\s*訂\s*正/.test(plain(r)))) warnings.push(`${pg.page}ページは「問題訂正」です。訂正の内容が問題に反映されているか確認してください`);
      // 欄外の科目名とページ番号を除く
      const foot = rows.filter(r => r.y0 > h * 0.83 && (/\(\d{4}/.test(nfkc(plain(r))) || /^[\s\d\-―ー—一_～~]+$/.test(nfkc(plain(r)))));
      rows = rows.filter(r => !foot.includes(r) && !/いずれか\d問を選択し，?解答しなさい|新教育課程履修者.{0,4}選択できません|の試験問題は次に続く|^\(下書き用紙\)/.test(nfkc(plain(r)).replace(/\s/g, '').replace(/,/g, '，')) && !(r.y1 < h * 0.16 && /^(?:旧)?\s*情\s*報(?:\s*関係基礎)?(?:.{0,3}(?:\([^)]{1,6}\))?|[情報Il1|Ⅰ.\s]*)$/.test(nfkc(plain(r)).trim())));
      fs.forEach(f => foot.forEach(r => { if (f.y1 > r.y0 && f.y0 < r.y0) f.y1 = r.y0 - 4; }));
      if (footY.length > 2) fs.forEach(f => { const y = footY[footY.length >> 1] * h - 4; if (f.y1 > y && f.y0 < y - em * 4) f.y1 = y; });
      // 横に並んだ図は1枚にまとめ、「図1 …」「表1 …」の見出しも画像に含める
      for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) { const o = Math.min(fs[i].y1, fs[j].y1) - Math.max(fs[i].y0, fs[j].y0); if (o > 0.4 * Math.min(fs[i].y1 - fs[i].y0, fs[j].y1 - fs[j].y0)) { const a = fs[i], b = fs[j]; fs[i] = { ...a, x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), labels: a.labels.concat(b.labels) }; fs.splice(j, 1); i = -1; break; } }
      const grow = (f, r) => { f.x0 = Math.min(f.x0, r.x0); f.x1 = Math.max(f.x1, r.x1); f.y0 = Math.min(f.y0, r.y0); f.y1 = Math.max(f.y1, r.y1); };
      const eaten = new Set();
      fs.forEach(f => {
        const below = rows.filter(r => r.y0 > f.y1 - em * 0.5 && !eaten.has(r)), above = rows.filter(r => r.y1 < f.y0 + em * 0.5 && !eaten.has(r)).reverse();
        const under = r => Math.min(r.x1, f.x1 + em) - Math.max(r.x0, f.x0 - em) > (r.x1 - r.x0) * 0.6; // 図の横に回り込んだ本文は含めない
        const cap = below.findIndex((r, i) => i < 12 && under(r) && r.y0 - f.y1 < em * 7 && /^図\s*\d/.test(nfkc(plain(r))) && !/^図\s*\d+[\s　]*(?:で|の|は|に|を|と|か)/.test(nfkc(plain(r))));
        if (cap >= 0) {
          let end = cap; // 見出しが2行に折り返しているとき
          while (below[end + 1] && below[end + 1].y0 - below[end].y1 < em * 1.3 && below[end + 1].x1 - below[end + 1].x0 < em * 30 && !/^(?:問|□|○|第)/.test(plain(below[end + 1])) && below[end + 1].x0 > f.x0 - em && end - cap < 2) end++;
          for (let i = 0; i <= end; i++) if (i >= cap || under(below[i])) { grow(f, below[i]); eaten.add(below[i]); }
        }
        if (above[0] && f.y0 - above[0].y1 < em * 4 && /^表\s*\d/.test(nfkc(plain(above[0]))) && above[0].x1 - above[0].x0 < em * 28) { grow(f, above[0]); eaten.add(above[0]); }
      });
      rows = rows.filter(r => !eaten.has(r) && !fs.some(f => (r.y0 + r.y1) / 2 > f.y0 && (r.y0 + r.y1) / 2 < f.y1 && r.x0 > f.x0 - em && r.x1 < f.x1 + em));
      // 図に添えられた番号だけの行（選択肢が図のとき）は、図に含める
      rows = rows.filter(r => { if (r.tokens.some(t => t.t !== 'ring')) return true; const f = fs.filter(f => Math.max(f.y0 - r.y1, r.y0 - f.y1) < em * 3).sort((a, b) => Math.abs(a.y0 - r.y1) - Math.abs(b.y0 - r.y1))[0]; if (!f) return true; grow(f, r); return false; });
      // グラフの軸の縦書き（1文字だけの行が続くもの）は本文に入れない
      const lone = rows.filter(r => r.tokens.length === 1 && r.tokens[0].t === 'text' && r.tokens[0].s.trim().length === 1); if (lone.length > 3) rows = rows.filter(r => !lone.includes(r));
      // 分数の選択肢（番号の行の上下に分子と分母が別の行で並ぶ）は、文字にすると崩れるので、見出しごと画像にする
      rows.filter(r => r.tokens.filter(t => t.t === 'ring').length > 1 && r.tokens[0].t === 'ring').forEach(r => {
        const mid = o => (o.y0 + o.y1) / 2, side = d => rows.find(o => o !== r && (mid(o) - mid(r)) * d > 0 && Math.abs(mid(o) - mid(r)) < em * 1.3 && !o.tokens.some(t => t.t === 'ring') && o.tokens.length > 1), a = side(-1), b = side(1);
        if (!a || !b) return;
        const f = { type: 'fig', x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, labels: [], rings: 3 }, hd = rows.filter(o => /の解答群$/.test(plain(o)) && o.y1 < a.y0 + em && a.y0 - o.y1 < em * 3).pop();
        [a, r, b, hd].filter(Boolean).forEach(o => { grow(f, o); eaten.add(o); }); fs.push(f);
      });
      rows = rows.filter(r => !eaten.has(r));
      for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) if (fs[i].rings === 3 && fs[j].rings === 3 && !fs[i].score && Math.abs(fs[j].y0 - fs[i].y1) < em * 2.5 && fs[j].labels.length === 0) { grow(fs[i], fs[j]); fs.splice(j, 1); j--; }
      const wide = rows.filter(r => r.x1 - r.x0 > em * 12), right = wide.length ? wide.map(r => r.x1).sort((a, b) => a - b)[Math.floor(wide.length * 0.75)] : w;
      const steps = rows.slice(1).map((r, i) => (r.y0 + r.y1 - rows[i].y0 - rows[i].y1) / 2).sort((a, b) => a - b), pitch = steps.length ? Math.max(em * 1.3, steps[Math.floor(steps.length * 0.3)]) : em * 2;
      out.push({ s: `===PAGE:${pg.page}===` });
      // 丸数字を見つけそこねて「0　…」と読んだ行も、すぐ上の選択肢と頭がそろっていれば選択肢とみなす
      const digitHead = r => r.tokens[0].t === 'text' && /^[0-9○◯〇⓪①-⑨◎]$/.test(r.tokens[0].s.trim()) && r.tokens[1] && r.tokens[1].gap > 0.45, col = rows.filter(r => digitHead(r) || r.tokens[0].t === 'ring' && r.tokens[1] && r.tokens[1].gap > 0.45);
      const heads = rows.filter(r => digitHead(r) && col.filter(o => Math.abs(o.x0 - r.x0) < em * 0.5).length > 2 || (r.tokens[0].t === 'ring' || /^[◎⓪①-⑨]$/.test((r.tokens[0].s || '').trim())) && r.tokens[1] && r.tokens[1].gap > 0.45);
      rows.forEach(r => { const t = r.tokens[0]; if (t.t === 'text' && /^[0-9O○〇◯◎①-⑨]$/.test(t.s.trim()) && r.tokens[1] && r.tokens[1].gap > 0.45 && (heads.includes(r) || heads.some(o => Math.abs(o.x0 - r.x0) < em * 0.5 && Math.abs(o.y0 - r.y0) < pitch * 2.6))) { t.t = 'ring'; t.c = [['⓪①②③④⑤⑥⑦⑧⑨'[Number(nfkc(t.s.trim()))] || '⓪', 0.3]]; } });
      rows.forEach(r => { const t = r.tokens[0], m = t.t === 'text' && heads.some(o => Math.abs(o.x0 - r.x0) < em * 0.5) && t.s.match(/^[○◯〇]\s*(?=[^～~\s])/); if (m) { r.tokens[0] = { t: 'ring', c: [['⓪', 0.7]], gap: 0, x0: t.x0, x1: t.x0 + em }; r.tokens.splice(1, 0, { ...t, s: t.s.slice(m[0].length), gap: 1 }); } });
      // 下線部の「(a)」は少し下にずれて印刷されていて別の行になるので、元の行の位置へ戻す
      rows = rows.filter(r => {
        const own = r.tokens.map(t => (t.s || '').trim()).join(''), lab = own.match(/^([，、。]?)(\([A-Za-z]\))([，、。]?)$/); if (!lab) return true;
        r.tokens = [{ ...r.tokens[r.tokens.length - 1], s: lab[1] + lab[2] + lab[3] }];
        const cy = (r.y0 + r.y1) / 2, n = rows.filter(o => o !== r && Math.abs((o.y0 + o.y1) / 2 - cy) < em * 0.8 && r.x0 < o.x1).sort((a, b) => Math.abs((a.y0 + a.y1) / 2 - cy) - Math.abs((b.y0 + b.y1) / 2 - cy))[0];
        if (!n) return true;
        const in1 = n.tokens.findIndex(t => t.t === 'text' && t.x0 < r.x0 - em * 0.5 && t.x1 > r.x0 + em * 0.5);
        if (in1 >= 0) { const t = n.tokens[in1], p = Math.round((r.x0 - t.x0) / (t.x1 - t.x0) * t.s.length); n.tokens[in1] = { ...t, s: t.s.slice(0, p) + r.tokens[0].s.trim() + t.s.slice(p) }; return false; }
        let k = n.tokens.findIndex(t => t.x0 >= r.x0); if (k < 0) k = n.tokens.length;
        if (n.tokens[k]) n.tokens[k] = { ...n.tokens[k], gap: 0.1 };
        n.tokens.splice(k, 0, { ...r.tokens[0], gap: 0.1 }); n.x0 = Math.min(n.x0, r.x0); return false;
      });
      let prev = null;
      [...rows, ...fs].sort((a, b) => a.y0 - b.y0).forEach(it => {
        if (it.type === 'fig') {
          const labels = [...new Set(it.labels.map(l => started ? label(l.c) : '').filter(Boolean))], id = `${pg.page}-${figs.filter(f => f.page === pg.page).length + 1}`;
          figs.push({ id, page: pg.page, x0: it.x0 - em * 0.4, y0: it.y0 - em * 0.4, x1: it.x1 + em * 0.4, y1: it.y1 + em * 0.4 });
          out.push({ s: `===FIG:${id}:${labels.join('')}${it.rings > 2 ? ':選択肢' : ''}===` }); prev = null; return;
        }
        const raw = nfkc(plain(it)).replace(/\s/g, '');
        if (it.tokens.length === 1 && it.tokens[0].t === 'ring' && !(prev && prev.list) && it.tokens[0].c[0][0] !== '⓪' && (it.tokens[0].c[0][0] !== MARKS[expect] || prev && prev.x1 > right - em * 1.4)) return; // 下線の番号などを丸数字と見誤ったもの
        if (/^第\d+問/.test(raw)) { max = -1; started = true; }
        if (/の解答群$/.test(raw) && it.tokens[0].t === 'box') expect = 0;
        const list = it.tokens[0].t === 'ring' && it.tokens[1] && (it.tokens[1].gap > 0.45 || it.tokens[1].gap >= 0.2 && !/^\s*[のかにをはがと]/.test(it.tokens[1].s || '') && rows.filter(r => r.tokens[0].t === 'ring' && Math.abs(r.x0 - it.x0) < em * 0.3).length > 1) && !((it.tokens[1] || {}).conf === 1 ? /^\s*[~〜～]/ : /^[~〜～N}\-ー―](?![a-z])/).test((it.tokens[1] || {}).s || '');
        // 新しい選択肢の並びは⓪から数え直す（ページをまたいで続く並びは、読めた番号が次の番号と合うときだけ続ける）
        if (list && !(prev && prev.list) && expect && it.tokens[0].c[0][0] !== MARKS[expect]) expect = 0;
        let s = '';
        it.tokens.forEach((t, i) => {
          const a = it.tokens[i - 1], b = it.tokens[i + 1], marks = x => x && x.t !== 'text';
          let v;
          if (t.t === 'box') v = started ? `【${label(t.c)}】` : '□';
          else if (t.t === 'ring') {
            if (list && (!i || t.gap > 1)) { if (!i && !(prev && prev.list) && t.c[0][0] === '⓪' && t.c[0][1] > 0.6) expect = 0; // 続いている並びの途中では数え直さない（⑧やⓒは⓪と見まちがえやすい）
              v = '\u2060' + (MARKS[expect++] || t.c[0][0]); } else if (b && b.t === 'text' && (b.conf === 1 ? /^\s*[~〜～]/ : /^\s*[N}~〜～\-―ー—:]/).test(b.s) && !/[〜～]$/.test(s) && t.c[0][1] < 0.95) v = '⓪'; // 「⓪～④のうちから」の始まりは⓪
            else v = t.c[0][0] === '⓪' && /[〜～~]$/.test(s) && t.c[1] ? t.c[1][0] : t.c[0][0]; // 「～」のあとが⓪になることはない
          } else {
            v = tidy(t.s.trim());
            if (!i) v = v.replace(/^[間聞閻]\s*(?=\d)/, '問'); // 行頭の「問1」
            if (started && v.length > 2 && (t.doubt || ODD.test(v))) doubts.push({ page: pg.page, s: v });
            if (list && i > 1 && a.t !== 'ring' && t.gap > 1 && (/^[◎○⓪①-⑳]\s*\S/.test(v) || v[0] === String(expect) && /^\d\s+[^\d\s.．,，]/.test(t.s.trim()))) v = ' \u2060' + (MARKS[expect++] || v[0]) + v.slice(1).trim(); // 形で見つけそこねた丸数字
            if (list && i > 1 && i === it.tokens.length - 1 && t.gap > 1 && /^[-_.・'`,|]$/.test(v)) v = '';
            if (marks(a) && marks(b) && !list && v.length <= 2) v = /^[.・．。,，、"'`1l|:;*]+$/.test(v) ? '・' : /^[NM}~〜～\-―ー—]+$/.test(v) ? '～' : v;
            else if (marks(a) && a.t === 'ring' && !list && t.conf !== 1) v = v.replace(/^[N}~〜\-](?![a-z])/, '～');
          }
          const wideGap = i && t.gap > 1.9 && !(a.t === 'ring' || t.t === 'ring' && list), headGap = i === 1 && a.t === 'text' && t.gap > 0.6 && /^(?:問\s*\d*|第\s*\d+\s*問|[A-Za-z]|[あ-お]|[I1l|]{1,3}|[Ⅰ-Ⅹ]|店|\(\d+\)|[図表]\s*\d+|・)$/.test(nfkc(a.s.trim()));
          s += (wideGap || headGap) && !/[，、。,.]$/.test(s) && t.t !== 'box' ? '　' + v : (t.t === 'ring' && list && i ? ' ' + v : v);
        });
        s = s.replace(/問い\(([a-d])([b-e])\)/, '問い($1・$2)').replace(/^問　?\s*(\d+)\s*　?(?!における|の|に|で|は|を|と|が|[~～])/, '問$1　').replace(/^[DＤ6h]　(?=次の)/, 'b　').replace(/(】)0(?=$|\n)/g, '$1。').replace(/^[*●•◦]\s*(?=.)/, '・').replace(/(⑤|⑥|⓪|①|②|③|④)?([あいう])。(?=[あいう])/g, '$1$2，');
        if (!s.trim()) return;
        const dy = prev ? (it.y0 + it.y1 - prev.y0 - prev.y1) / 2 : 0;
        if (prev && dy > pitch * 1.45) { out.push({ s: '' }); }
        const start = /^(?:問\d+　|第\s*\d+\s*問(?![のにでをはと])|[a-dA-D]　|\u2060|(?:【[ア-ン]】[・，、～]?)+の解答群$|【[^】]{2,}】|・|[ⅠⅡⅢⅣI]　|\(\d+\)|.{1,6}[:：]|r|[あ-お]　)/.test(s);
        const hang = prev && prev.start, full = prev && prev.x1 > right - em * 1.4;
        const cont = prev && dy <= pitch * 1.45 && full && !start && (hang || it.x0 < prev.x0 + em * 0.6);
        const inList = prev && prev.list && !start && it.x0 > prev.lx + em * 0.8 && dy <= pitch * 1.45; // 選択肢の折り返し
        if (cont || inList) out[out.length - 1].s += s; else out.push({ s });
        prev = { ...it, start: start || (cont || inList) && hang, list: list || inList, lx: list ? it.x0 : inList ? prev.lx : 0 };
      });
    });
    // 「Ⅰ・Ⅱ・Ⅲ」はOCRが読み分けられないので、行頭に続けて並んでいれば順番に番号を付ける
    let rn = 0;
    out.forEach(o => { const m = o.s.match(/^(?:[I1l|巨Ⅰ-Ⅲ]|I{2,3})　(?=\D)/) || rn && o.s.match(/^(?:巨|[I|]{1,3})(?=[^\x00-\x7F])/); if (m) o.s = 'ⅠⅡⅢⅣⅤ'[rn++ % 5] + '　' + o.s.slice(m[0].length); else if (o.s) rn = 0; });
    const text = out.map(o => o.s).join('\n').replace(/】\s*[.．]\s*(?=【)/g, '】・').replace(/([^\x00-\x7F])~(?=[^\x00-\x7F])/g, '$1～').replace(/(\d)~(\d)/g, '$1～$2').replace(/\)~\(/g, ')～(').replace(/(\d)．(?=\d)/g, '$1.').replace(/(\d)，(?=\d{3}(?!\d))/g, '$1,').replace(/([^\x00-\x7F]),(?=[^\x00-\x7F])/g, '$1，').replace(/^[(（]下書き用紙[)）]$/gm, '').replace(/。\d$/gm, '。').replace(/[○◯〇◎](?=\s*[～~]\s*[①-⑳])/g, '⓪')
      // くっついた四角の中の「ソタチ」など、続き番号のカタカナは解答記号
      .replace(/(空欄\s*|[^ァ-ヶー])([ア-ン]{2,4})(?=[にでとはがを。，）\s])/g, (m, a, k) => (k.length > 2 || /空欄/.test(a)) && [...k].every((c, i) => !i || idx(c) === idx(k[i - 1]) + 1) ? a + [...k].map(c => `【${c}】`).join('') : m).replace(/，[-ー](?=[ぁ-ん一-龥])/g, '，');
    return { text, figs, warnings, doubts };
  }

  // 読み取りに迷った行を、それが入っている問題にひも付ける
  function attachDoubts(questions, doubts) {
    const flat = s => String(s).replace(/[\s　，,。.・～~〜\-ー一（）()]/g, '');
    const all = questions.map(q => flat([q.lead, q.text, ...q.options, ...q.groups.reduce((a, g) => a.concat(g.options), [])].join('')));
    doubts.forEach(d => { const k = flat(d.s), i = k.length > 2 ? all.findIndex((t, i) => t.includes(k) && (questions[i].pageNum || 0) <= d.page) : -1; if (i >= 0) (questions[i].doubts = questions[i].doubts || []).push(d); });
    return questions;
  }

  // PDFに入っている文字を、1文字ずつの位置（画素）に直す。画像の読み取りの答え合わせに使う。
  // 戻り値 [[左, 右, 中心の高さ, 文字の大きさ, 文字, 化けた文字なら書体の名前], …]
  function pdfChars(items, scale, pageH) {
    const fonts = {}, out = [];
    items.forEach(i => { fonts[i.fontName] = (fonts[i.fontName] || '') + i.str; });
    items.forEach(i => {
      const [a, b, , d, x, y] = i.transform, h = Math.abs(d); if (!i.str || !/[^ \u3000]/.test(i.str) || !h || Math.abs(b) > Math.abs(a) * 0.1 || a < 0) return;
      // 丸数字や一部の数字は「!"#…」という記号に化けて入っている。その書体の文字は画像から読む
      const odd = /^[!-\/\x00-\x20]+$/.test(fonts[i.fontName]), cs = [...i.str], fw = c => /[^\x00-\x7F\uFF61-\uFF9F]/.test(c) ? 1 : 0.55;
      const seen = c => c !== ' ' && c !== '\u3000', sp = cs.filter(c => !seen(c)).length, solid = cs.reduce((s, c) => s + (seen(c) ? fw(c) : 0), 0) * h;
      const gap = sp ? Math.max(0, (i.width - solid) / sp) : 0, k = i.width / (solid + gap * sp || 1); let p = x;
      cs.forEach(c => {
        const w = (seen(c) ? fw(c) * h : gap) * k;
        if (seen(c)) out.push([Math.round(p * scale), Math.round((p + w) * scale), Math.round((pageH - y - h * 0.36) * scale), Math.round(h * scale), /[\u2F00-\u2FDF\u2E80-\u2EFF０-９Ａ-Ｚａ-ｚ]/.test(c) ? nfkc(c) : c, odd || /[\uE000-\uF8FF\uFFFD\x00-\x1F]/.test(c) ? i.fontName : '']);
        p += w;
      });
    });
    return out;
  }

  // OCRで読んだ正解表を、位置つきの文字の一覧に直す（parseAnswerItems に渡す）
  const ocrToItems = pg => pg.items.filter(i => i.type === 'row').reduce((a, r) => a.concat(r.tokens.map(t => ({ x: t.x0, y: (r.y0 + r.y1) / 2, w: t.x1 - t.x0, h: pg.em, s: t.t === 'text' ? t.s : t.c[0][0] }))), []);

  // ------------------------------------------------------------------ 共通テストの正解表
  // PDFから取り出した文字、または手で直した「第1問 問1 ア 3 2」形式の行を読む
  function parseAnswerTable(text) {
    const rows = [], heads = []; let sec = 0, sub = 0;
    String(text || '').split(/\r?\n/).forEach((l0, line) => {
      let l = nfkc(l0).replace(/[−–—]/g, '-').replace(/\s+/g, ' ').trim();
      // 「第1問 (20)」の配点は大問の合計なので読み飛ばす
      l = l.replace(/(第 ?\d+ ?問) ?\(\d+\)/g, '$1');
      if (!l) return;
      if (/順序は問わない|順不同/.test(l) && !/[ア-ン] [\da-j]/.test(l) && rows.length) { rows[rows.length - 1].anyOrder = true; return; }
      const re = new RegExp('第 ?(\\d+) ?問|問 ?(\\d+)|([ア-ン](?: ?[・,、~〜-]? ?[ア-ン])*) ([\\da-j](?: ?[・,、-]? ?[\\da-j])*?)(?: \\(?(?:各 ?)?(\\d{1,2})\\)?(?:点)?)?(?= |$)', 'g');
      let m, own = false; // own: この行に設問番号が書いてある
      while ((m = re.exec(l)) !== null) {
        if (m[1]) { sec = Number(m[1]); sub = 0; heads.push({ sec, line }); continue; }
        if (m[2]) { sub = Number(m[2]); own = true; continue; }
        const labels = expandLabels(m[3]), anyOrder = labels.length > 1 && m[3].includes('-');
        const answers = (m[4].match(/[\da-j]/g) || []), base = { section: sec, subNo: sub, line, own };
        if (answers.length !== labels.length) { rows.push({ ...base, labels, error: m[0] }); continue; }
        rows.push({ ...base, labels, answers, anyOrder, points: m[5] ? Number(m[5]) * (/各/.test(m[0]) ? labels.length : 1) : 0 });
      }
    });
    if (heads.length && rows.some(r => !r.section)) assignSections(rows, heads);
    return rows.map(({ line, own, ...r }) => r.section ? r : { ...r, error: r.error || r.labels.join('') });
  }
  // 大問の欄が縦に結合された表では「第1問」の文字が欄の中央にあり、上の行より後に出てくる。
  // その場合は、解答記号がアに戻る所で区切り、見出しが各範囲の中央に来るように割り当て直す。
  function assignSections(rows, heads) {
    const blocks = [];
    rows.forEach(r => {
      const k = KANA.indexOf(r.labels[0]), b = blocks[blocks.length - 1], end = KANA.indexOf(r.labels[r.labels.length - 1]);
      if (!b || k <= b.last) blocks.push({ rows: [r], last: end }); else { b.rows.push(r); b.last = end; }
    });
    let best = null;
    const tryCut = (h, from, cost, cuts) => {
      if (best && cost >= best.cost) return;
      if (h === heads.length) { if (from === blocks.length) best = { cost, cuts }; return; }
      for (let to = from + 1; to <= blocks.length - (heads.length - h - 1); to++) {
        const last = blocks[to - 1].rows, mid = (blocks[from].rows[0].line + last[last.length - 1].line) / 2;
        tryCut(h + 1, to, cost + Math.abs(mid - heads[h].line), cuts.concat(to));
      }
    };
    tryCut(0, 0, 0, []);
    if (!best) return;
    let from = 0;
    best.cuts.forEach((to, h) => { for (; from < to; from++) blocks[from].rows.forEach(r => { r.section = heads[h].sec; if (!r.own) r.subNo = 0; }); });
  }

  // 配点が何行分のマスかを決める。行を前から順に区切り、各区切りの中央が配点の高さに最も合う分け方を選ぶ
  function sharePoints(ys, ps) {
    const n = ys.length, m = ps.length; if (!m) return ys.map(() => -1);
    if (m >= n) return ys.map(y => ps.reduce((b, p, i) => Math.abs(p - y) < Math.abs(ps[b] - y) ? i : b, 0));
    const best = Array.from({ length: m + 1 }, () => Array(n + 1).fill(Infinity)), from = best.map(r => r.slice()); best[0][0] = 0;
    for (let j = 1; j <= m; j++) for (let i = j; i <= n; i++) for (let k = j - 1; k < i; k++) { const c = best[j - 1][k] + Math.abs((ys[k] + ys[i - 1]) / 2 - ps[j - 1]); if (c < best[j][i]) { best[j][i] = c; from[j][i] = k; } }
    const out = []; for (let j = m, i = n; j > 0; j--) { const k = from[j][i]; for (let x = k; x < i; x++) out[x] = j - 1; i = k; }
    return out;
  }

  // 文字の位置から正解表を復元する（公式の正解表は、同じ列が左右に並ぶ2段組）。
  // pages: [[{x, y, w, h, s}]]（yは上から下へ増える向き）。見出しを見つけられなければ null を返す
  function parseAnswerItems(pages) {
    const out = [];
    let found = false, lastSec = 0;
    pages.forEach(items => {
      // 近い文字をつないで、表のマスごとの語にまとめる
      const toks = [];
      items.filter(i => String(i.s).trim()).slice().sort((a, b) => a.y - b.y || a.x - b.x).forEach(i => {
        const h = i.h || 10;
        const t = toks.find(o => Math.abs(o.y - i.y) < Math.max(o.h, h) * 0.35 && i.x - o.x1 < h * 0.9 && i.x - o.x1 > -h * 0.5 && !(i.x - o.x1 > h * 0.3 && (/^(?:番号|設問|解答記号|正解|配点)$/.test(nfkc(o.s)) || /^(?:解答|[設番正配])/.test(nfkc(i.s)))));
        if (t) { t.s += i.s; t.x1 = Math.max(t.x1, i.x + i.w); } else toks.push({ x0: i.x, x1: i.x + i.w, y: i.y, h, s: String(i.s) });
      });
      toks.forEach(t => { t.t = nfkc(t.s).replace(/\s/g, '').replace(/[−–—]/g, '-'); t.c = (t.x0 + t.x1) / 2; });
      // マスの中で改行された語（「第１／問」「０，／１」「(各１／５)」）と、字間のあいた見出し（「正　解」）をつなぐ
      const eat = (t, o) => { t.t += o.t; t.x0 = Math.min(t.x0, o.x0); t.x1 = Math.max(t.x1, o.x1); t.c = (t.x0 + t.x1) / 2; toks.splice(toks.indexOf(o), 1); };
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i]; let o;
        const mate = { 正: '解', 配: '点' }[t.t];
        if (mate && (o = toks.find(x => x.t === mate && Math.abs(x.y - t.y) < t.h * 2 && x.x0 >= t.x0 - t.h * 0.5 && x.x0 - t.x1 < t.h * 3 && x !== t))) { eat(t, o); i = -1; continue; }
        if (/,$|^第\d*$|^\(各\d?$/.test(t.t) && (o = toks.filter(x => x.y > t.y && x.y - t.y < t.h * 2 && Math.abs(x.c - t.c) < t.h * 2.5).sort((a, b) => a.y - b.y)[0])) {
          const y = (t.y + o.y) / 2, sec = /^第/.test(t.t); eat(t, o); if (!sec) t.y = y; i = -1;
        }
      }
      const heads = toks.filter(t => /^解答(?:記号?|番号?)$/.test(t.t)).sort((a, b) => a.x0 - b.x0);
      if (!heads.length) return;
      const pitch = heads.length > 1 ? heads[1].x0 - heads[0].x0 : Infinity;
      heads.forEach(hd => {
        const near = re => toks.filter(t => re.test(t.t) && t.c > hd.c && t.c < hd.c + pitch && Math.abs(t.y - hd.y) < hd.h * 3).sort((a, b) => a.c - b.c)[0];
        const ans = near(/^正解$/), pt = near(/^配点$/);
        if (!ans || !pt) return;
        found = true;
        // 列の境目は、見出しどうしの中間
        const num = toks.filter(t => /^(?:問題|番号|\(配点\)|問題番号.*)$/.test(t.t) && t.c < hd.c && t.c > hd.c - Math.min(pitch, 1e6) && Math.abs(t.y - hd.y) < hd.h * 4).sort((a, b) => b.c - a.c)[0];
        const bNum = num ? (num.c + hd.c) / 2 : hd.x0 - hd.h, left = num ? num.c - (bNum - num.c) - hd.h : hd.x0 - pitch * 0.4, right = pt.c + (pt.c - ans.c) / 2 + hd.h;
        const bAns = (hd.c + ans.c) / 2, bPt = (ans.c + pt.c) / 2;
        const body = toks.filter(t => t.c > left && t.c < right && t.y > hd.y + hd.h * 0.5);
        const byY = (a, b) => a.y - b.y;
        const labels = body.filter(t => t.c >= bNum && t.c < ans.c && new RegExp(`^${LABEL_SEQ}$`).test(t.t)).sort(byY);
        const answers = body.filter(t => t.c >= bAns && t.c < bPt + hd.h && /^[\da-j](?:[,・、-]?[\da-j])*$/.test(t.t)).sort(byY);
        const points = body.filter(t => t.c >= bPt && /^各?\d{1,2}(?:\*\d?)?$/.test(t.t) && !answers.includes(t)).sort(byY);
        const share = sharePoints(labels.map(l => l.y), points.map(p => p.y));
        const nearest = (list, y) => list.slice().sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
        const rows = labels.map((l, i) => {
          const a = answers.length === labels.length ? answers[i] : nearest(answers, l.y), ls = expandLabels(l.t);
          const pi = share[i], p = points[pi], each = p && /^各/.test(p.t), pv = p ? Number(p.t.match(/\d+/)[0]) : 0;
          const av = a ? a.t.match(/[\da-j]/g) : [];
          const row = { section: 0, subNo: 0, line: l.y, labels: ls, answers: av, anyOrder: l.t.includes('-') && ls.length > 1, points: each ? pv * ls.length : pv };
          if (!each && share.filter(x => x === pi).length > 1) row.set = pi;
          if (av.length !== ls.length) row.error = `${l.t} ${a ? a.t : ''}`.trim();
          return row;
        });
        if (!rows.length) return;
        body.filter(t => /順序は問わない|順不同/.test(t.t)).forEach(t => { nearest(rows.map(r => ({ y: r.line, r })), t.y).r.anyOrder = true; });
        body.filter(t => /各\d/.test(t.t) && t.c >= bPt - hd.h).forEach(t => { const r = nearest(rows.map(x => ({ y: x.line, r: x })), t.y).r; if (!r.points) r.points = Number(t.t.match(/各(\d+)/)[1]) * r.labels.length; });
        // 「＊」全部正解の場合だけ点が入る組（配点のマスが縦に結合されている）は、1つの採点単位にまとめる
        for (let i = 1; i < rows.length; i++) {
          const a = rows[i - 1], b = rows[i];
          if (a.set === undefined || a.set !== b.set || a.error || b.error) continue;
          if (a.anyOrder || b.anyOrder) { const t = a.points; if (!a.halved) { a.points = Math.ceil(t / 2); b.points = t - a.points; b.halved = true; } continue; }
          a.labels = a.labels.concat(b.labels); a.answers = a.answers.concat(b.answers); rows.splice(i--, 1);
        }
        rows.forEach(r => { delete r.set; delete r.halved; });
        const secs = body.filter(t => t.c < bNum && /^第\d+問(?!,)/.test(t.t)).sort(byY).map(t => ({ sec: Number(t.t.match(/第(\d+)問/)[1]), line: t.y }));
        if (secs.length) assignSections(rows, secs);
        rows.forEach(r => { if (!r.section) r.section = lastSec; });
        lastSec = rows[rows.length - 1].section;
        rows.forEach(({ line, ...r }) => out.push(r.section ? r : { ...r, error: r.error || r.labels.join('') }));
      });
    });
    return found && out.length ? out : null;
  }

  const answerTableToText = rows => rows.map(r => r.error
    ? `# 読み取れない行（直してください）: ${r.error}`
    : `第${r.section}問 ${r.subNo ? `問${r.subNo} ` : ''}${r.labels.join(r.anyOrder ? '-' : '・')} ${r.answers.join(r.anyOrder ? '-' : '・')} ${r.points || ''}`.trim()).join('\n');

  function applyAnswerTable(questions, rows) {
    const unmatched = [], guessed = [], touched = new Map();
    questions.forEach(q => { delete q.guessed; });
    const has = (q, l) => q.groups.some(g => g.labels.includes(l)) || new RegExp(`(?:空欄|\\s|・|^)${l}(?=\\s|に|～|〜|・|$)`).test(q.text) || new RegExp(`【${l}】`).test(q.text + q.lead) || (q.seen || '').includes(l) || newLabels(q.text, []).includes(l);
    const used = (q, l) => (touched.get(q) || []).some(m => m.labels.includes(l));
    let sec = 0, cursor = 0;
    rows.forEach(r => {
      if (r.error) { unmatched.push(r); return; }
      if (r.section !== sec) { sec = r.section; cursor = 0; }
      // 第2問のA・Bのように記号がアから始まり直す大問があるので、前から順に当てはめる
      const list = questions.filter(q => q.section === sec), ok = q => !used(q, r.labels[0]) && has(q, r.labels[0]);
      let k = list.findIndex((q, i) => i >= cursor && ok(q) && (!r.subNo || q.subNo === r.subNo));
      // 問1の文章に後の問いの空欄まで出てくることがある。同じ大問の中に、その記号の解答群を持つ問いがあれば、そちらを優先する
      if (k >= 0 && !list[k].groups.some(g => g.labels.includes(r.labels[0]))) for (let i = k + 1; i < list.length && !/(?:^|\n)[A-D][\s　]/.test(list[i].lead); i++) if (list[i].groups.some(g => g.labels.includes(r.labels[0])) && !used(list[i], r.labels[0])) { k = i; break; }
      if (k < 0) k = list.findIndex((q, i) => i >= cursor && ok(q));
      if (k < 0) k = list.findIndex(ok);
      if (k < 0 && r.subNo) { const same = list.filter(q => q.subNo === r.subNo); if (same.length === 1) k = list.indexOf(same[0]); }
      // 四角囲みの記号が消えているPDF: 記号は前から順に並ぶので、直前に当てはめた問題のものとみなす
      if (k < 0 && list.length) { k = Math.min(cursor, list.length - 1); guessed.push(r); list[k].guessed = [list[k].guessed, r.labels.join('・')].filter(Boolean).join('、'); }
      if (k < 0) { unmatched.push(r); return; }
      cursor = k; const q = list[k];
      if (!touched.has(q)) touched.set(q, []);
      touched.get(q).push({ labels: r.labels, answers: r.answers, anyOrder: r.anyOrder, points: r.points });
    });
    touched.forEach((marks, q) => {
      // 「⓪〜の選択肢」が1つだけの小問は、解答群として扱う
      if (!q.groups.length && q.options.length) { q.groups = [{ labels: marks.reduce((a, m) => a.concat(m.labels), []), options: q.options }]; q.options = []; q.correct = []; }
      // 記号を読み取れなかった解答群は、残っている記号と数が合うときだけ順番に割り当てる
      const free = marks.filter(m => !q.groups.some(g => m.labels.some(l => g.labels.includes(l)))), empty = q.groups.filter(g => !g.labels.length);
      if (empty.length && empty.length === free.length) empty.forEach((g, i) => { g.labels = free[i].labels.slice(); g.uncertain = true; });
      q.type = 'mark'; q.marks = marks;
      const s = marks.reduce((a, m) => a + m.points, 0);
      if (s) q.points = s;
    });
    return { applied: rows.length - unmatched.length, unmatched, guessed };
  }

  // ------------------------------------------------------------------ Excel / CSV
  function parseRows(rows) {
    if (!rows || rows.length < 2) return [];
    const head = rows[0].map(c => nfkc(c).trim());
    const col = (...w) => head.findIndex(h => w.some(x => h.includes(x)));
    const c = { sec: col('大問', '章'), sub: col('小問', '番号', 'No'), type: col('形式', '種類'), q: col('問題文', '設問', '本文'), ans: col('正解', '正答'), pt: col('配点', '点数'), hint: col('ヒント', '解説'), topic: col('分野', '単元'), kw: col('キーワード'), model: col('模範解答') };
    if (c.q < 0) c.q = head.findIndex(h => h.includes('問題'));
    if (c.q < 0) c.q = 1;
    const optCols = head.map((h, i) => /選択肢|^肢?[1-9ア-コA-H]$/.test(h) ? i : -1).filter(i => i >= 0);
    const get = (r, i) => i >= 0 && r[i] !== undefined && r[i] !== null ? String(r[i]).trim() : '';
    return rows.slice(1).filter(r => r && get(r, c.q)).map((r, i) => finish({
      id: uid(), section: toNum(get(r, c.sec).replace(/[第問]/g, '')) || 1, subNo: toNum(get(r, c.sub).replace(/問/g, '')) || i + 1,
      type: TYPE_WORDS[get(r, c.type)] || '', text: get(r, c.q), options: optCols.map(k => get(r, k)).filter(Boolean),
      _ans: get(r, c.ans), points: toNum(get(r, c.pt)) || null, hint: get(r, c.hint), topic: get(r, c.topic),
      keywords: get(r, c.kw).split(/[,、，]/).filter(Boolean), modelAnswer: get(r, c.model), marks: [], groups: [], answers: []
    }, i));
  }

  return {
    KANA, CIRCLED, TYPES, GENERATORS, GEN_TYPES, uid, clone, nfkc, toNum, normAnswer, makeRng, distribute, parseFill, displayText,
    normalizeQuestion, normalizeAll, sortQuestions, optLabel, groupMark, markToIndex, parseAnswerItems, markLabel, answerText, validate, balancePoints,
    generate, setTerms, termQuestion, relatedKeys, similar, aiPrompt, assembleOcr, pdfChars, attachDoubts, ocrToItems, topicOf, fillTopics, levelOf, levelScore, LEVELS, amendQuestion, splitUnits, drawRandom, remake, buildExam, scanText, scanQuestions, applyPatch, fiscalYear, eraYear, parseRawText, parseMarks, marksToText,
    toRawText, parseAnswerTable, answerTableToText, applyAnswerTable, parseRows
  };
});
