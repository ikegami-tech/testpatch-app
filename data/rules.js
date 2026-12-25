/* 改正・旧用語の初期辞書と、年度ごとに確認する公式ページ
   action: replace=そのまま置き換えてよい / review=文脈しだいで正しい場合があり、人が判断する */
var TP_DATA = globalThis.TP_DATA = globalThis.TP_DATA || {};
TP_DATA.patchRules = [
 {
  "enabled": true,
  "effectiveDate": "2022-04-01",
  "sourceUrl": "https://www.moj.go.jp/",
  "category": "法改正",
  "oldWord": "成年年齢は20歳",
  "newWord": "成年年齢は18歳",
  "action": "replace",
  "note": "民法改正により成年年齢は18歳"
 },
 {
  "enabled": true,
  "effectiveDate": "2022-04-01",
  "sourceUrl": "https://www.moj.go.jp/",
  "category": "法改正",
  "oldWord": "成人年齢は20歳",
  "newWord": "成年年齢は18歳",
  "action": "replace",
  "note": "民法改正により成年年齢は18歳"
 },
 {
  "enabled": true,
  "effectiveDate": "2022-04-01",
  "sourceUrl": "https://www.moj.go.jp/",
  "category": "法改正",
  "oldWord": "20歳",
  "newWord": "",
  "action": "review",
  "note": "成年年齢の話なら18歳に。飲酒・喫煙・公営競技の年齢制限は20歳のまま"
 },
 {
  "enabled": true,
  "effectiveDate": "2025-04-01",
  "sourceUrl": "https://www.soumu.go.jp/johotsusintokei/whitepaper/ja/r07/html/nd123210.html",
  "category": "法改正",
  "oldWord": "プロバイダ責任制限法",
  "newWord": "情報流通プラットフォーム対処法（旧プロバイダ責任制限法）",
  "action": "replace",
  "note": "法律の題名が変わり、大規模事業者に削除対応の迅速化などを義務付け"
 },
 {
  "enabled": true,
  "effectiveDate": "2025-04-01",
  "sourceUrl": "https://www.soumu.go.jp/johotsusintokei/whitepaper/ja/r07/html/nd123210.html",
  "category": "法改正",
  "oldWord": "プロバイダー責任制限法",
  "newWord": "情報流通プラットフォーム対処法（旧プロバイダ責任制限法）",
  "action": "replace",
  "note": "法律の題名が変更"
 },
 {
  "enabled": true,
  "effectiveDate": "2025-06-01",
  "sourceUrl": "https://www.moj.go.jp/KANBOU/KOHOSHI/no89/3.html",
  "category": "法改正",
  "oldWord": "懲役",
  "newWord": "拘禁刑",
  "action": "review",
  "note": "懲役と禁錮は拘禁刑に一本化。不正アクセスや著作権侵害の罰則の説明に注意（過去の事件の説明なら懲役のままでよい）"
 },
 {
  "enabled": true,
  "effectiveDate": "2025-06-01",
  "sourceUrl": "https://www.moj.go.jp/KANBOU/KOHOSHI/no89/3.html",
  "category": "法改正",
  "oldWord": "禁錮",
  "newWord": "拘禁刑",
  "action": "review",
  "note": "懲役と禁錮は拘禁刑に一本化"
 },
 {
  "enabled": true,
  "effectiveDate": "2018-12-30",
  "sourceUrl": "https://www.bunka.go.jp/",
  "category": "法改正",
  "oldWord": "死後50年",
  "newWord": "死後70年",
  "action": "review",
  "note": "著作権の保護期間は原則、著作者の死後70年。延長前に保護が切れた作品は復活しない"
 },
 {
  "enabled": true,
  "effectiveDate": "2026-04-01",
  "sourceUrl": "https://www.bunka.go.jp/seisaku/chosakuken/seidokaisetsu/chosakukensha_fumei/tyosakubutsu/index.html",
  "category": "法改正",
  "oldWord": "裁定制度",
  "newWord": "",
  "action": "review",
  "note": "著作権法に「未管理著作物裁定制度」が加わった。著作権者不明の場合だけの説明になっていないか確認"
 },
 {
  "enabled": true,
  "effectiveDate": "2026-07-17",
  "sourceUrl": "https://www.ppc.go.jp/personalinfo/legal/r8kaiseihogohou",
  "category": "法改正",
  "oldWord": "個人情報保護法",
  "newWord": "",
  "action": "review",
  "note": "令和8年改正法が2026年7月17日に公布（日付は公布日）。施行はこれからなので、施行時期と変更点を確認"
 },
 {
  "enabled": true,
  "effectiveDate": "2023-07-24",
  "sourceUrl": null,
  "category": "SNS・IT用語",
  "oldWord": "Twitter",
  "newWord": "X（旧Twitter）",
  "action": "replace",
  "note": "サービス名称変更"
 },
 {
  "enabled": true,
  "effectiveDate": "2023-07-24",
  "sourceUrl": null,
  "category": "SNS・IT用語",
  "oldWord": "ツイッター",
  "newWord": "X（旧Twitter）",
  "action": "replace",
  "note": "サービス名称変更"
 },
 {
  "enabled": true,
  "effectiveDate": "2023-07-24",
  "sourceUrl": null,
  "category": "SNS・IT用語",
  "oldWord": "リツイート",
  "newWord": "リポスト",
  "action": "replace",
  "note": "呼称変更"
 },
 {
  "enabled": true,
  "effectiveDate": "2022-06-15",
  "sourceUrl": null,
  "category": "SNS・IT用語",
  "oldWord": "Internet Explorer",
  "newWord": "",
  "action": "review",
  "note": "サポート終了済み。現行ブラウザの例に差し替えを検討"
 },
 {
  "enabled": true,
  "effectiveDate": null,
  "sourceUrl": null,
  "category": "情報I新旧教科書",
  "oldWord": "SSL通信",
  "newWord": "TLS（SSL/TLS）通信",
  "action": "replace",
  "note": "SSLは脆弱性のため使用されず、現在はTLS"
 },
 {
  "enabled": true,
  "effectiveDate": null,
  "sourceUrl": null,
  "category": "情報I新旧教科書",
  "oldWord": "SSL暗号化",
  "newWord": "TLS暗号化",
  "action": "replace",
  "note": "SSLは脆弱性のため使用されず、現在はTLS"
 },
 {
  "enabled": true,
  "effectiveDate": "2022-04-01",
  "sourceUrl": null,
  "category": "情報I新旧教科書",
  "oldWord": "社会と情報",
  "newWord": "情報I",
  "action": "review",
  "note": "旧課程の科目名。科目名として使っている場合だけ変更"
 },
 {
  "enabled": true,
  "effectiveDate": "2022-04-01",
  "sourceUrl": null,
  "category": "情報I新旧教科書",
  "oldWord": "情報の科学",
  "newWord": "情報I",
  "action": "review",
  "note": "旧課程の科目名。「情報の科学的な理解」はそのままでよい"
 },
 {
  "enabled": true,
  "effectiveDate": "2021-01-16",
  "sourceUrl": null,
  "category": "情報I新旧教科書",
  "oldWord": "センター試験",
  "newWord": "大学入学共通テスト",
  "action": "review",
  "note": "2020年度までの出典表記ならそのままでよい"
 },
 {
  "enabled": true,
  "effectiveDate": null,
  "sourceUrl": null,
  "category": "情報I新旧教科書",
  "oldWord": "DNCL",
  "newWord": "共通テスト用プログラム表記",
  "action": "review",
  "note": "共通テスト「情報I」は「共通テスト用プログラム表記」。DNCLは旧「情報関係基礎」での表記"
 },
 {
  "enabled": false,
  "effectiveDate": null,
  "sourceUrl": null,
  "category": "元号・表記",
  "oldWord": "平成",
  "newWord": "",
  "action": "review",
  "note": "年度の更新もれの確認用（必要なときだけ有効にする）"
 }
];
TP_DATA.amendmentSources = [
 {
  "key": "curriculum",
  "name": "学習指導要領（情報科）",
  "org": "文部科学省",
  "url": "https://www.mext.go.jp/",
  "look": "情報Iの内容・用語の変更、解説の訂正"
 },
 {
  "key": "dnc",
  "name": "共通テスト「情報I」の出題方針・新しい過去問",
  "org": "大学入試センター",
  "url": "https://www.dnc.ac.jp/kyotsu/kakomondai/",
  "look": "出題範囲、プログラム表記の変更、新年度の問題と正解の公開"
 },
 {
  "key": "privacy",
  "name": "個人情報保護法",
  "org": "個人情報保護委員会",
  "url": "https://www.ppc.go.jp/personalinfo/legal/r8kaiseihogohou",
  "look": "令和8年改正法の施行日、同意や子どもの個人情報の扱い"
 },
 {
  "key": "copyright",
  "name": "著作権法",
  "org": "文化庁",
  "url": "https://www.bunka.go.jp/seisaku/chosakuken/",
  "look": "授業での利用、裁定制度、保護期間"
 },
 {
  "key": "platform",
  "name": "情報流通プラットフォーム対処法（旧プロバイダ責任制限法）",
  "org": "総務省",
  "url": "https://www.soumu.go.jp/",
  "look": "題名、削除申請や発信者情報開示の手続き"
 },
 {
  "key": "access",
  "name": "不正アクセス禁止法・刑法（情報犯罪の罰則）",
  "org": "警察庁・法務省",
  "url": "https://laws.e-gov.go.jp/",
  "look": "罰則の表記（懲役→拘禁刑）、禁止行為の追加"
 },
 {
  "key": "civil",
  "name": "民法・消費者関係（成年年齢、契約）",
  "org": "法務省・消費者庁",
  "url": "https://laws.e-gov.go.jp/",
  "look": "成年年齢、未成年者の契約、電子契約"
 },
 {
  "key": "textbook",
  "name": "使用教科書の改訂・訂正",
  "org": "各教科書会社",
  "url": "",
  "look": "用語・数値・図版の訂正表"
 }
];
