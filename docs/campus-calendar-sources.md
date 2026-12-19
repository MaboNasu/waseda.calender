# 学内カレンダーの情報源・運用方針

調査日：2026-12-19。公式サイトの「カレンダー」検索結果と公式リンクから確認した候補。
検索結果は発見用であり、掲載時は各公式本文・PDFを一次情報として照合する。
既存のイベント巡回（scripts/sources.json、161件）とは別管理にし、営業時間・休業等をイベントやSNS投稿キューに流さない。

## 収録済み

| 情報源 | URL | 収録範囲 |
|---|---|---|
| 大学暦 | https://www.waseda.jp/top/about/work/organizations/academic-affairs-division/academic-calendar | 2026年度の休業・式典・授業開始/終了等 |
| 図書館開館カレンダー | https://www.waseda.jp/library/services/calendar/ | 主要6館・室の通常時間（参考） |
| 冬季図書館サービス | https://www.waseda.jp/library/news/2026/11/25/30819/ | 2026/12/22〜2027/1/5、主要6館・室の日付別開館・休館 |
| 全学図書館冬季サービス時間表 | https://www.waseda.jp/library/assets/uploads/2026/11/open-2026win_261117.pdf | 目視照合済み |
| 中央図書館冬季サービス時間表 | https://www.waseda.jp/library/assets/uploads/2026/11/open-2026win-clib_261117.pdf | 中央図書館開館時間 |

## 年間予定収録済み・追加候補

| 情報源 | URL | 既存イベント巡回との関係 |
|---|---|---|
| 中央図書館年間予定 | https://www.waseda.jp/library/assets/uploads/2026/03/chuo_sched_260331.pdf | 年間予定を目視照合・収録済み |
| 高田早苗記念研究図書館年間予定 | https://www.waseda.jp/library/assets/uploads/2026/01/bf560df4e19a9b6b1e2ae2d8c1eb13ad-2.pdf | 年間予定を目視照合・収録済み |
| 戸山図書館年間予定 | https://www.waseda.jp/library/assets/uploads/2026/03/2026toyamalibrary_calender.pdf | 年間予定を目視照合・収録済み |
| 所沢図書館年間予定 | https://www.waseda.jp/library/assets/uploads/2026/02/d0b241397f5af7a1d30a9a566406e7ed-1.pdf | 年間予定を目視照合・収録済み |
| 学内施設の冬季開室情報 | https://www.waseda.jp/inst/student/news/12549 | 生協・各施設の公式情報への入口 |
| 学生会館 | https://www.waseda.jp/inst/student/facility/studentcenter/about | 学生会館トップを既存巡回済み |
| トレーニングセンター | https://www.waseda.jp/inst/student/facility/training | 施設時間として独立 |
| 生協 | https://www.wcoop.ne.jp/shop/ | 公式営業カレンダー |
| 文化施設 | https://www.waseda.jp/culture/about/facilities/ | 展示イベントと開館日を分離 |
| PCルーム | https://crai.waseda.jp/clv/s/ | 公開スケジュール |
| ICC | https://www.waseda.jp/inst/icc/calendar/ | 既存ICCイベント巡回のnotesに埋め込みカレンダーの確認手順あり |
| 文学研究科 | https://www.waseda.jp/flas/glas/students/calendar/ | 学部研究科ごとの日程として候補 |
| 会計研究科 | https://www.waseda.jp/fcom/gsa/students/class | 同上 |
| 情報生産システム研究科 | https://www.waseda.jp/fsci/gips/other/2024/07/23/26338/ | 同上 |
| 日本語教育研究科 | https://www.waseda.jp/fire/gsjal/student/calendar/ | 同上 |
| 国際コミュニケーション研究科 | https://www.waseda.jp/fire/gsiccs/students/calendar/ | 同上 |
| アジア太平洋研究科 | https://www.waseda.jp/fire/gsaps/academics/calendar | 同上 |
| 奨学金登録 | https://www.waseda.jp/inst/scholarship/applying-loans/application/ | 手続き・締切として候補 |

これは初回候補一覧。全学部・施設が網羅されているとみなさない。

## 更新

- 公開ページを目視し、確実に確認した事実・適用期間・公式URLだけを academic-calendar.js / facilities.js へ反映。
- PDFの色・記号による日付別予定は、テキスト抽出のみで確定しない。表を目視し、閉館日・短縮開館を別々に記録する。
- 日付指定の開館データがない日について、通常時間から開館中と断定しない。日付別予定が未収録の施設は表示しない。
- 冬季表の適用期間外には冬季例外を延長しない。年度切替時には大学暦も新年度の公式発表を確認して更新。
- 自動更新を追加する前に、対象ページのrobots.txt、利用条件、頻度、PDFの改訂検知を個別に確認する。公式サイト内検索の自動スクレイピングは今回未実装。
- 収録済みの大学暦・図書館データはイベント側の既存データと分離しており、日々のイベント収集・X投稿に影響させない。

## 追加収録（2026-12-19）

| 分類 | 一次情報 | 日付別収録範囲 |
|---|---|---|
| 生協・学食 | https://www.wcoop.ne.jp/schedule/schedule_202612.html / https://www.wcoop.ne.jp/schedule/schedule_202701.html | 早稲田13・戸山2・西早稲田9・所沢3店舗の全日（62日、1,674店舗日）。2月の表は現時点で404のため未収録。 |
| 学生会館 | https://www.waseda.jp/inst/student/assets/uploads/2026/01/AY2026_StudentCenterClosedDays.pdf / https://www.waseda.jp/inst/student/facility/studentcenter/about / https://www.waseda.jp/inst/student/assets/uploads/2026/12/2026winter_Campus-Opening-Hours.pdf | 2026年度の休館日・通常時間、冬季の開館時間。夏季・春季休業時は時間を表示せず、確認できた開館予定だけを表示。 |
| トレーニングセンター | https://www.waseda.jp/inst/student/assets/uploads/2026/04/AY2026_TC_openinghours.pdf | 2026年度365日。PDFの開室時間の色分けを目視確認し、学生会館休館日を優先。 |
| 早稲田大学歴史館 | https://www.waseda.jp/culture/about/facilities/rekishikan/ | 2026年12月・2027年1月の公開埋込カレンダーを目視照合。 |
| 早稲田スポーツミュージアム | https://www.waseda.jp/culture/spomu/ | 同上（展示替え休館も収録）。 |
| 国際文学館 | https://www.waseda.jp/culture/wihl/en | 同上。一般展示・館内利用のみ、研究書庫・カフェは別日程。 |
| 會津八一記念博物館 | https://www.waseda.jp/culture/aizu-museum/ | 2026年12月・2027年1月の開館表と年末年始および臨時休館告知を目視照合。 |
| 演劇博物館 | https://enpaku.w.waseda.jp/ / https://enpaku.w.waseda.jp/info/22077/ | 2026年12月・2027年1月の図書室・閲覧室の公開埋込カレンダーと開室時間、年末年始休館を照合。展示室の日付別予定は未収録。 |
| PCルーム（西早稲田） | https://waseda10.classview.jp/clv/s/ | A〜Gの12/19、12/21〜1/7、各7時限。公式の日付切替と色の凡例を確認し、専有と利用不可を区別。講義名や教員名は転記しない。GroupWork Spaceは未収録。 |
| PCルーム（早稲田・戸山・所沢・東伏見・北九州） | https://crai.waseda.jp/clv/s/ | 公開表のURLは確認済みだが当日日付の取得に接続エラーがあり、未収録のため画面に掲載しない。 |

日付データは campus-services.js に分離。生協は各店・各日を一次表の記号→時間へ対応づけ、休業も明示。文化施設の開館日は公開表のみを使用し、収録期間外の施設は表示しない。PCルーム西早稲田は日付ごとの公式ページに直接リンクする（公開ナビゲーションの日時形式を確認済み）。その他のキャンパスのPCルームは未収録。

自動取得、定期同期、Google Calendar埋め込み、外部サイトのHTML/画像転載は行っていない。更新の際は日付別の一次情報を再確認する。
