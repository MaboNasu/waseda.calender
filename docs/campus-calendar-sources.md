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
| PCルーム | https://crai.waseda.jp/clv/i/ | 公開スケジュール |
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
- 日付指定の開館データがない日について、通常時間から開館中と断定しない。日付別予定未収録として公式資料へ案内。
- 冬季表の適用期間外には冬季例外を延長しない。年度切替時には大学暦も新年度の公式発表を確認して更新。
- 自動更新を追加する前に、対象ページのrobots.txt、利用条件、頻度、PDFの改訂検知を個別に確認する。公式サイト内検索の自動スクレイピングは今回未実装。
- 収録済みの大学暦・図書館データはイベント側の既存データと分離しており、日々のイベント収集・X投稿に影響させない。
