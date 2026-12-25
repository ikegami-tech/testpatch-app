/* 内蔵のオリジナル問題・分野・テンプレート */
var TP_DATA = globalThis.TP_DATA = globalThis.TP_DATA || {};
TP_DATA.topics = ["情報社会","情報デザイン","デジタル化","プログラミング","ネットワーク","データ活用"];
TP_DATA.templates = [
 {
  "id": "std-teiki",
  "name": "定期考査（25問・100点）",
  "rows": [
   {
    "type": "choice",
    "count": 12,
    "points": 3
   },
   {
    "type": "multi",
    "count": 4,
    "points": 4
   },
   {
    "type": "fill",
    "count": 4,
    "points": 5
   },
   {
    "type": "short",
    "count": 3,
    "points": 4
   },
   {
    "type": "text",
    "count": 2,
    "points": 8
   }
  ]
 },
 {
  "id": "std-tani",
  "name": "単位認定試験（20問・100点）",
  "rows": [
   {
    "type": "choice",
    "count": 10,
    "points": 5
   },
   {
    "type": "fill",
    "count": 5,
    "points": 5
   },
   {
    "type": "short",
    "count": 5,
    "points": 5
   }
  ]
 },
 {
  "id": "std-mini",
  "name": "小テスト（10問・50点）",
  "rows": [
   {
    "type": "choice",
    "count": 6,
    "points": 5
   },
   {
    "type": "fill",
    "count": 2,
    "points": 5
   },
   {
    "type": "short",
    "count": 2,
    "points": 5
   }
  ]
 },
 {
  "id": "std-choice",
  "name": "選択式のみ（20問・100点）",
  "rows": [
   {
    "type": "choice",
    "count": 16,
    "points": 5
   },
   {
    "type": "multi",
    "count": 4,
    "points": 5
   }
  ]
 },
 {
  "id": "std-text",
  "name": "記述中心（10問・100点）",
  "rows": [
   {
    "type": "short",
    "count": 5,
    "points": 6
   },
   {
    "type": "text",
    "count": 5,
    "points": 14
   }
  ]
 },
 {
  "id": "std-kyotsu",
  "name": "共通テスト型（過去問から4問・100点）",
  "rows": [
   {
    "type": "mark",
    "count": 4,
    "points": 25
   }
  ]
 }
];
TP_DATA.bank = [
 {
  "id": "bank-1",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "choice",
  "topic": "情報社会",
  "text": "情報の特性に関する説明として、最も適当なものを一つ選べ。",
  "options": [
   "人に渡しても、渡した人の手元に残る",
   "使うと減って、いずれなくなる",
   "複製すると、元の情報は消える",
   "一度広まっても、簡単にすべて回収できる"
  ],
  "correct": [
   0
  ],
  "hint": "「残存性」「複製性」「伝播性」を思い出しましょう。"
 },
 {
  "id": "bank-2",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "choice",
  "topic": "情報社会",
  "text": "現在の日本の民法で定められている成年年齢として、正しいものを選べ。",
  "options": [
   "16歳",
   "18歳",
   "20歳",
   "22歳"
  ],
  "correct": [
   1
  ],
  "hint": "2022年4月1日に変わりました。"
 },
 {
  "id": "bank-3",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "choice",
  "topic": "情報社会",
  "text": "個人情報にあたるものとして、最も適当なものを一つ選べ。",
  "options": [
   "氏名と生年月日の組み合わせ",
   "都道府県別の人口",
   "日本の平均気温",
   "架空の人物の住所"
  ],
  "correct": [
   0
  ],
  "hint": "生存する特定の個人を識別できるかどうかがポイントです。"
 },
 {
  "id": "bank-4",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "情報社会",
  "text": "著作権に関する説明として、最も適当なものを一つ選べ。",
  "options": [
   "作品を創作した時点で自動的に発生する",
   "役所に届け出て初めて発生する",
   "作品を販売した時点で発生する",
   "18歳未満の作者には認められない"
  ],
  "correct": [
   0
  ],
  "hint": "特許権などの産業財産権との違いを考えましょう。"
 },
 {
  "id": "bank-5",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "choice",
  "topic": "情報社会",
  "text": "実在する企業を装ったメールから偽のWebサイトへ誘導し、パスワードなどを盗み取る手口を何というか。",
  "options": [
   "フィッシング",
   "バックアップ",
   "ストリーミング",
   "デフラグメンテーション"
  ],
  "correct": [
   0
  ],
  "hint": "「釣り」に由来する言葉です。"
 },
 {
  "id": "bank-6",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "choice",
  "topic": "情報デザイン",
  "text": "できるだけ多くの人が使えるように、初めから考えて製品や環境を設計することを何というか。",
  "options": [
   "ユニバーサルデザイン",
   "レスポンシブデザイン",
   "パッケージデザイン",
   "モックアップ"
  ],
  "correct": [
   0
  ],
  "hint": "「すべての人のための」という意味の言葉です。"
 },
 {
  "id": "bank-7",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "情報デザイン",
  "text": "各都道府県の人口の割合を、全体に対する比率として示すのに最も適したグラフはどれか。",
  "options": [
   "円グラフ",
   "散布図",
   "折れ線グラフ",
   "箱ひげ図"
  ],
  "correct": [
   0
  ],
  "hint": "全体に対する内訳を表すグラフです。"
 },
 {
  "id": "bank-8",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "デジタル化",
  "text": "アナログの音をデジタルデータに変換する手順として、正しいものを選べ。",
  "options": [
   "標本化 → 量子化 → 符号化",
   "量子化 → 標本化 → 符号化",
   "符号化 → 標本化 → 量子化",
   "標本化 → 符号化 → 量子化"
  ],
  "correct": [
   0
  ],
  "hint": "時間で区切る → 段階に直す → 0と1にする、の順です。"
 },
 {
  "id": "bank-9",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "choice",
  "topic": "デジタル化",
  "text": "ディスプレイで色を表すときに使う、光の三原色の組み合わせとして正しいものを選べ。",
  "options": [
   "赤・緑・青",
   "シアン・マゼンタ・イエロー",
   "赤・黄・青",
   "白・黒・灰"
  ],
  "correct": [
   0
  ],
  "hint": "RGBの頭文字を考えましょう。"
 },
 {
  "id": "bank-10",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "デジタル化",
  "text": "圧縮したデータを、完全に元どおりに戻せる圧縮方式を何というか。",
  "options": [
   "可逆圧縮",
   "非可逆圧縮",
   "標本化",
   "暗号化"
  ],
  "correct": [
   0
  ],
  "hint": "「逆に戻すことが可能」という意味です。"
 },
 {
  "id": "bank-11",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "デジタル化",
  "text": "2つの入力がともに1のときだけ、出力が1になる論理回路はどれか。",
  "options": [
   "AND回路",
   "OR回路",
   "NOT回路",
   "XOR回路"
  ],
  "correct": [
   0
  ],
  "hint": "「かつ」を表す回路です。"
 },
 {
  "id": "bank-12",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "プログラミング",
  "text": "整列済みのデータを半分ずつに絞り込みながら、目的の値を探すアルゴリズムを何というか。",
  "options": [
   "二分探索",
   "線形探索",
   "交換法",
   "選択法"
  ],
  "correct": [
   0
  ],
  "hint": "「半分に分ける」がヒントです。"
 },
 {
  "id": "bank-13",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "choice",
  "topic": "プログラミング",
  "text": "同じ処理を条件が満たされる間くり返す制御構造を何というか。",
  "options": [
   "反復構造",
   "順次構造",
   "分岐構造",
   "階層構造"
  ],
  "correct": [
   0
  ],
  "hint": "ループとも呼ばれます。"
 },
 {
  "id": "bank-14",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "ネットワーク",
  "text": "Webブラウザとサーバーの間の通信を暗号化するために、現在使われている技術を選べ。",
  "options": [
   "TLS",
   "FTP",
   "DNS",
   "DHCP"
  ],
  "correct": [
   0
  ],
  "hint": "かつてのSSLの後継です。"
 },
 {
  "id": "bank-15",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "ネットワーク",
  "text": "ドメイン名とIPアドレスを対応付ける仕組みを選べ。",
  "options": [
   "DNS",
   "HTTP",
   "SMTP",
   "NAT"
  ],
  "correct": [
   0
  ],
  "hint": "インターネットの「住所録」にたとえられます。"
 },
 {
  "id": "bank-16",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 3,
  "type": "choice",
  "topic": "ネットワーク",
  "text": "メールの送信やサーバー間の転送に使われるプロトコルを選べ。",
  "options": [
   "SMTP",
   "POP",
   "HTTP",
   "IP"
  ],
  "correct": [
   0
  ],
  "hint": "受信に使われるPOPやIMAPと区別しましょう。"
 },
 {
  "id": "bank-17",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "データ活用",
  "text": "2つの量的データの関係を調べるのに、最も適したグラフを選べ。",
  "options": [
   "散布図",
   "円グラフ",
   "帯グラフ",
   "レーダーチャート"
  ],
  "correct": [
   0
  ],
  "hint": "点の散らばりから相関を読み取ります。"
 },
 {
  "id": "bank-18",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "choice",
  "topic": "データ活用",
  "text": "ほかの値から極端に離れた値を何というか。",
  "options": [
   "外れ値",
   "中央値",
   "最頻値",
   "四分位数"
  ],
  "correct": [
   0
  ],
  "hint": "平均値はこの値の影響を受けやすくなります。"
 },
 {
  "id": "bank-19",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "multi",
  "topic": "情報社会",
  "text": "安全なパスワードの管理方法として適切なものはどれか。（すべて選べ）",
  "options": [
   "サービスごとに異なるパスワードを使う",
   "推測されにくい長いパスワードにする",
   "友人と同じパスワードを共有する",
   "多要素認証を併用する",
   "誕生日をそのまま使う"
  ],
  "correct": [
   0,
   1,
   3
  ],
  "partial": true,
  "hint": "使い回しと推測のしやすさが危険です。"
 },
 {
  "id": "bank-20",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 3,
  "type": "multi",
  "topic": "情報社会",
  "text": "産業財産権に含まれるものはどれか。（すべて選べ）",
  "options": [
   "特許権",
   "商標権",
   "著作権",
   "意匠権",
   "肖像権"
  ],
  "correct": [
   0,
   1,
   3
  ],
  "partial": true,
  "hint": "特許庁に出願して得る権利です。"
 },
 {
  "id": "bank-21",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "multi",
  "topic": "情報デザイン",
  "text": "見やすいスライドを作る工夫として適切なものはどれか。（すべて選べ）",
  "options": [
   "1枚で伝える内容をしぼる",
   "背景と文字の明るさの差を大きくする",
   "使う色をできるだけ増やす",
   "色だけに頼らず形や文字でも区別する"
  ],
  "correct": [
   0,
   1,
   3
  ],
  "partial": true,
  "hint": "色の見え方は人によって異なります。"
 },
 {
  "id": "bank-22",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "multi",
  "topic": "デジタル化",
  "text": "デジタルデータの特徴として正しいものはどれか。（すべて選べ）",
  "options": [
   "複製しても品質が劣化しにくい",
   "文字・音・画像をまとめて扱える",
   "コンピュータで加工しやすい",
   "量子化による誤差がまったく生じない"
  ],
  "correct": [
   0,
   1,
   2
  ],
  "partial": true,
  "hint": "アナログからの変換では誤差が生じます。"
 },
 {
  "id": "bank-23",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "multi",
  "topic": "プログラミング",
  "text": "アルゴリズムの基本となる制御構造はどれか。（すべて選べ）",
  "options": [
   "順次構造",
   "分岐構造",
   "反復構造",
   "表構造"
  ],
  "correct": [
   0,
   1,
   2
  ],
  "partial": true,
  "hint": "基本の制御構造は3つです。"
 },
 {
  "id": "bank-24",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "multi",
  "topic": "ネットワーク",
  "text": "無線LANを安全に使うための対策として適切なものはどれか。（すべて選べ）",
  "options": [
   "WPA2やWPA3で暗号化する",
   "初期設定の管理用パスワードを変更する",
   "機器のファームウェアを更新する",
   "暗号化なしで公開する"
  ],
  "correct": [
   0,
   1,
   2
  ],
  "partial": true,
  "hint": "盗聴と不正利用を防ぐ対策を選びます。"
 },
 {
  "id": "bank-25",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "multi",
  "topic": "データ活用",
  "text": "量的データにあたるものはどれか。（すべて選べ）",
  "options": [
   "身長",
   "血液型",
   "1日の通信時間",
   "郵便番号",
   "気温"
  ],
  "correct": [
   0,
   2,
   4
  ],
  "partial": true,
  "hint": "数値の大小や差に意味があるものです。"
 },
 {
  "id": "bank-26",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "fill",
  "topic": "情報社会",
  "text": "情報を発信する人の考えや目的を意識しながら、メディアの情報を読み解き活用する力を [[メディアリテラシー|メディア・リテラシー]] という。",
  "hint": "カタカナで答えましょう。"
 },
 {
  "id": "bank-27",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "fill",
  "topic": "情報社会",
  "text": "インターネットを利用できる人とできない人との間に生じる格差を [[デジタルデバイド|デジタル・デバイド|情報格差]] という。",
  "hint": "デジタル＋「分断」という意味の言葉です。"
 },
 {
  "id": "bank-28",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 3,
  "type": "fill",
  "topic": "情報社会",
  "text": "自分の氏名や写真などをみだりに公開されない権利を [[プライバシー|プライバシー権|プライバシーの権利]]、有名人の氏名や肖像がもつ経済的な価値を守る権利を [[パブリシティ権|パブリシティ]] という。",
  "hint": "「私生活」と「宣伝」に関係する言葉です。"
 },
 {
  "id": "bank-29",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "fill",
  "topic": "デジタル化",
  "text": "コンピュータが扱う情報の最小単位を [[ビット|bit]]、それを8個まとめた単位を [[バイト|byte]] という。",
  "hint": "1B＝8bit です。"
 },
 {
  "id": "bank-30",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 3,
  "type": "fill",
  "topic": "デジタル化",
  "text": "音を一定の時間間隔で区切って値を取り出すことを [[標本化|サンプリング]]、取り出した値を段階的な数値に直すことを {{量子化}}、それを2進数で表すことを {{符号化}} という。",
  "hint": "時間で区切る操作です。"
 },
 {
  "id": "bank-31",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "fill",
  "topic": "プログラミング",
  "text": "プログラムで値を入れておく名前付きの入れ物を [[変数]]、複数の値を番号で管理するものを {{配列|リスト}}、処理をひとまとまりにして名前を付けたものを {{関数}} という。",
  "hint": "「変わる数」と書きます。"
 },
 {
  "id": "bank-32",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "fill",
  "topic": "ネットワーク",
  "text": "データを小さく分割して送る単位を [[パケット]]、通信の約束ごとを [[プロトコル]] という。",
  "hint": "「小包」と「規約」に由来する言葉です。"
 },
 {
  "id": "bank-33",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "fill",
  "topic": "ネットワーク",
  "text": "ネットワーク上の機器を識別する番号を [[IPアドレス|アイピーアドレス]]、外部からの不正な通信を遮断する仕組みを {{ファイアウォール}} という。",
  "hint": "インターネット上の「住所」です。"
 },
 {
  "id": "bank-34",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "fill",
  "topic": "データ活用",
  "text": "データを小さい順に並べたとき中央にくる値を [[中央値|メジアン]]、最も多く現れる値を {{最頻値|モード}} という。",
  "hint": "「中央」にくる値です。"
 },
 {
  "id": "bank-35",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 3,
  "type": "fill",
  "topic": "情報デザイン",
  "text": "情報を {{抽象化}}・{{可視化}}・[[構造化]] することで、受け手に伝わりやすい表現にできる。",
  "hint": "情報どうしの関係を整理して並べることです。"
 },
 {
  "id": "bank-36",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "short",
  "topic": "情報社会",
  "text": "本人確認で、パスワードに加えてスマートフォンの確認コードや指紋などを組み合わせる認証方式を何というか。",
  "answers": [
   "多要素認証",
   "二要素認証",
   "2要素認証",
   "二段階認証",
   "2段階認証"
  ],
  "hint": "「複数の要素」で認証します。"
 },
 {
  "id": "bank-37",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 3,
  "type": "short",
  "topic": "情報社会",
  "text": "2025年4月に施行された「情報流通プラットフォーム対処法」の、改正前の通称を答えよ。",
  "answers": [
   "プロバイダ責任制限法",
   "プロバイダー責任制限法",
   "プロ責法"
  ],
  "hint": "インターネット接続事業者を表す語が入ります。"
 },
 {
  "id": "bank-38",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "short",
  "topic": "デジタル化",
  "text": "文字とそれに割り当てられた数値との対応を定めたものを何というか。",
  "answers": [
   "文字コード",
   "文字符号化方式",
   "キャラクターコード"
  ],
  "hint": "UTF-8 などがあります。"
 },
 {
  "id": "bank-39",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "short",
  "topic": "デジタル化",
  "text": "画像を構成する最小単位の点を何というか。",
  "answers": [
   "画素",
   "ピクセル",
   "pixel"
  ],
  "hint": "漢字2文字でもカタカナでも構いません。"
 },
 {
  "id": "bank-40",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "short",
  "topic": "プログラミング",
  "text": "プログラムの誤りを見つけて直す作業を何というか。",
  "answers": [
   "デバッグ",
   "debug"
  ],
  "hint": "「虫（バグ）を取り除く」という意味です。"
 },
 {
  "id": "bank-41",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "short",
  "topic": "ネットワーク",
  "text": "Webページを閲覧するときに、ブラウザのアドレス欄に入力するWebページの場所を表す文字列を何というか。アルファベット3文字で答えよ。",
  "answers": [
   "URL"
  ],
  "hint": "https:// から始まる文字列です。"
 },
 {
  "id": "bank-42",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "short",
  "topic": "データ活用",
  "text": "現実の現象をモデル化し、コンピュータなどで模擬的に試すことを何というか。",
  "answers": [
   "シミュレーション",
   "simulation"
  ],
  "hint": "カタカナで答えましょう。"
 },
 {
  "id": "bank-43",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "short",
  "topic": "情報デザイン",
  "text": "Webサイトなどを、年齢や障害の有無にかかわらず誰もが利用できる度合いを何というか。",
  "answers": [
   "アクセシビリティ",
   "accessibility",
   "ウェブアクセシビリティ",
   "Webアクセシビリティ"
  ],
  "hint": "「アクセスのしやすさ」という意味です。"
 },
 {
  "id": "bank-44",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 1,
  "type": "text",
  "topic": "情報社会",
  "text": "SNSに写真を投稿するとき、位置情報について注意すべき点とその理由を説明せよ。",
  "keywords": [
   "位置情報|GPS|ジオタグ",
   "自宅|住所|居場所|特定",
   "削除|オフ|無効|確認|公開範囲"
  ],
  "modelAnswer": "写真に位置情報が含まれていると、自宅や居場所を特定されるおそれがあるため、投稿前に位置情報を削除するか、記録をオフにしておく。",
  "hint": "写真のデータに何が記録されているかを考えましょう。"
 },
 {
  "id": "bank-45",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "text",
  "topic": "情報社会",
  "text": "インターネット上の情報の信頼性を確かめる方法を2つ以上挙げて説明せよ。",
  "keywords": [
   "発信者|発信元|誰が",
   "複数|比較|ほかの|他の",
   "日付|日時|更新|いつ|一次情報|根拠"
  ],
  "modelAnswer": "発信者が誰かを確認し、複数の情報源と比較する。また、いつ書かれた情報か、根拠となる一次情報があるかを確かめる。",
  "hint": "「誰が」「いつ」「ほかでは何と言っているか」。"
 },
 {
  "id": "bank-46",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "text",
  "topic": "デジタル化",
  "text": "画像の解像度を高くしたときの利点と欠点を説明せよ。",
  "keywords": [
   "細か|きれい|鮮明|なめらか|滑らか",
   "データ量|容量|ファイルサイズ",
   "大き|増え|多く"
  ],
  "modelAnswer": "細かい部分まで鮮明に表現できる一方で、画素数が増えるためデータ量が大きくなり、保存容量や通信時間が増える。",
  "hint": "画質とデータ量の両方に触れましょう。"
 },
 {
  "id": "bank-47",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 3,
  "type": "text",
  "topic": "プログラミング",
  "text": "線形探索と二分探索の違いを、データの並び方と探索の速さに触れて説明せよ。",
  "keywords": [
   "順|先頭|1つずつ|一つずつ",
   "整列|並べ|並んで|昇順|ソート",
   "半分|速|少な"
  ],
  "modelAnswer": "線形探索は先頭から順に調べるため並び順を問わないが、データが多いと時間がかかる。二分探索は整列済みのデータが必要だが、半分ずつ絞り込むため少ない回数で見つけられる。",
  "hint": "二分探索を使うための条件は何でしたか。"
 },
 {
  "id": "bank-48",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 3,
  "type": "text",
  "topic": "ネットワーク",
  "text": "共通鍵暗号方式と公開鍵暗号方式の違いを説明せよ。",
  "keywords": [
   "同じ鍵|共通の鍵|同一の鍵",
   "公開鍵|公開",
   "秘密鍵|異なる鍵|別の鍵"
  ],
  "modelAnswer": "共通鍵暗号方式は暗号化と復号に同じ鍵を使う。公開鍵暗号方式は、公開鍵で暗号化し、対になる秘密鍵で復号するため、鍵を安全に渡しやすい。",
  "hint": "暗号化と復号に使う鍵の数に注目しましょう。"
 },
 {
  "id": "bank-49",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 3,
  "type": "text",
  "topic": "データ活用",
  "text": "2つのデータに相関があっても、因果関係があるとは限らない。その理由を例を挙げて説明せよ。",
  "keywords": [
   "別の|ほかの|他の|第三|第3|共通",
   "要因|原因|因子",
   "例|気温|たとえば"
  ],
  "modelAnswer": "別の要因が両方に影響している場合があるため。たとえばアイスの売上と水難事故の件数は、どちらも気温の上昇という共通の要因で増えるだけで、一方が他方の原因ではない。",
  "hint": "両方に影響する「第三の要因」を考えましょう。"
 },
 {
  "id": "bank-50",
  "points": 5,
  "source": "TestPatchオリジナル",
  "level": 2,
  "type": "text",
  "topic": "情報デザイン",
  "text": "色の見え方の違いに配慮した案内図を作るとき、どのような工夫ができるか説明せよ。",
  "keywords": [
   "色だけ|色のみ|色以外",
   "文字|記号|形|模様|ラベル",
   "明るさ|明度|コントラスト|見分け|区別|配色"
  ],
  "modelAnswer": "色だけで区別せず、文字や記号、模様を併用する。また、明るさの差が大きい配色を選び、だれでも見分けられるようにする。",
  "hint": "色以外の手がかりを考えましょう。"
 }
];
