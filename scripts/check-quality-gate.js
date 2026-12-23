#!/usr/bin/env node
/**
 * scripts/check-quality-gate.js — 品質検査スクリプト自体のテスト（CIで実行）
 *
 * verify-event-sources.js の照合ルールと、events.js の部分書き換え（setEventField）を、
 * ネットワークを使わずに固定の文字列で確かめる。実際に起きた誤り（2026-11-14 のオール早慶戦・
 * 小野記念講堂の誤判定）を回帰テストとして入れてある。
 */
'use strict';

const assert = require('assert');
const { normalizeForMatch, setEventField, loadEvents, loadOrganizations, loadDictionary } = require('./lib/event-data');
const V = require('./verify-event-sources');
const { run: runDataCheck } = require('./check-event-data');

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

const SOUKEI_SOURCE = normalizeForMatch(`
  オール早慶戦 in 甲子園 2026年11月28日（土）、阪神甲子園球場（兵庫県西宮市）にて特別試合を開催します。
  13:00プレイボール。チケット S席：5,000円 A席：4,000円 B席 おとな 2,500円 こども（4歳～中学生） 1,000円
  主催：早稲田大学野球部・慶應義塾体育会野球部
`);

test('オール早慶戦：日程表の略記から作ったタイトルは止まる', () => {
  const r = V.titleCheck('オール早慶戦 in甲子園 vs全慶應義塾大学', SOUKEI_SOURCE);
  assert.strictEqual(r.ok, false);
  assert.match(r.reason, /全慶應義塾大学/);
});

test('オール早慶戦：公式の名称なら通る', () => {
  assert.strictEqual(V.titleCheck('オール早慶戦 in 甲子園', SOUKEI_SOURCE).ok, true);
});

test('試合の表記は相手の名前が出典にあれば通る', () => {
  const text = normalizeForMatch('11月3日(月) 13:00 vs 慶應義塾大学 アミノバイタルフィールド');
  assert.strictEqual(V.titleCheck('米式蹴球部(BIG BEARS) vs慶應義塾大学', text).ok, true);
});

test('タイトル末尾の「(1日目)」は整形として許す', () => {
  const text = normalizeForMatch('ワークショップ「漢字漢文文化圏の外交術とグローバル秩序（Global Order）」 11月21日（土）');
  assert.strictEqual(V.titleCheck('ワークショップ「漢字漢文文化圏の外交術とグローバル秩序(Global Order)」(1日目)', text).ok, true);
});

test('翻訳したタイトルは止まる', () => {
  const text = normalizeForMatch('SILS ART PROJECT 2026. Sophocles\'s Antigone  October 30');
  assert.strictEqual(V.titleCheck('SILSアートプロジェクト2026 ソフォクレス『アンティゴネ』', text).ok, false);
});

test('日付：複数の書き方を認め、桁の違う数字には一致しない', () => {
  assert.ok(V.containsDate(SOUKEI_SOURCE, '2026-11-28'));
  assert.ok(V.containsDate(normalizeForMatch('開催日 11/28(土)'), '2026-11-28'));
  assert.ok(!V.containsDate(normalizeForMatch('受付番号 11/280'), '2026-11-28'));
  assert.ok(!V.containsDate(normalizeForMatch('2026年11月29日'), '2026-11-28'));
  assert.ok(V.containsDate(normalizeForMatch('12月5日 14:00 開演'), '2026-12-05'), '日付の直後に時刻が続く書き方');
  assert.ok(!V.containsDate(normalizeForMatch('12月15日'), '2026-12-05'));
});

test('時刻：開始時刻の書き方を認め、別の時刻には一致しない', () => {
  assert.ok(V.containsTime(SOUKEI_SOURCE, '13:00'));
  assert.ok(V.containsTime(normalizeForMatch('午後1時開始'), '13:00'));
  assert.ok(V.containsTime(normalizeForMatch('18時30分開演'), '18:30'));
  assert.ok(!V.containsTime(normalizeForMatch('13時30分開始'), '13:00'));
  assert.ok(!V.containsTime(normalizeForMatch('開場 13:00 開演 13:30'), '3:00'));
});

test('会場：辞書の別名で確認でき、出典にない会場は止まる', () => {
  const dict = loadDictionary();
  const text = normalizeForMatch('会場：早稲田大学 小野記念講堂');
  assert.strictEqual(V.venueCheck('小野記念講堂（27号館 地下2階）', text, dict).ok, true);
  assert.strictEqual(V.venueCheck('大隈記念講堂 大講堂', text, dict).ok, false);
});

test('辞書：誤った会場名「小野梓記念講堂」は禁止語、正式名称は「小野記念講堂」', () => {
  const ono = loadDictionary().venues.find((v) => v.id === 'ono-auditorium');
  assert.strictEqual(ono.name, '小野記念講堂');
  assert.ok(ono.forbidden.includes('小野梓記念講堂'));
});

test('料金：金額が出典にない有料表記は止まる', () => {
  assert.strictEqual(V.feeCheck({ feeType: 'paid', feeText: 'S席5,000円／A席4,000円' }, SOUKEI_SOURCE).ok, true);
  assert.strictEqual(V.feeCheck({ feeType: 'paid', feeText: '一般3,000円' }, SOUKEI_SOURCE).ok, false);
  assert.strictEqual(V.feeCheck({ feeType: 'free' }, SOUKEI_SOURCE).ok, false);
});

const ctx = () => ({
  dict: loadDictionary(),
  orgById: new Map(loadOrganizations().map((o) => [o.id, o])),
  evidence: {},
  cache: new Map(),
});

test('判定：主催名が本文になくても、対応表にある団体の公式アカウント自身の投稿なら主催を確認済みとみなす（紹介投稿・別アカウントは除く）', async () => {
  const base = { title: '第49回定期演奏会', date: '2026-12-25', startTime: '17:30', location: 'タワーホール船堀 大ホール', organizer: 'テスト弦楽団', orgId: 'X-1', feeType: 'unknown', externalUrl: 'https://www.instagram.com/p/TQ/' };
  const text = '【第49回定期演奏会のお知らせ】 日時 : 2026年12月25日（金） 開演 : 17:30 会場 : タワーホール船堀 大ホール';
  const mk = (account, kind) => {
    const c = ctx();
    c.accountOwner = (a) => (a === 'test_strings' ? { orgId: 'X-1', organizer: 'テスト弦楽団' } : null);
    c.evidence['evt-q'] = { url: 'https://www.instagram.com/p/TQ/', text, account, kind };
    return c;
  };
  assert.strictEqual((await V.verifyEvent({ id: 'evt-q', ...base }, mk('test_strings', '本人'))).gate, 'A');
  assert.strictEqual((await V.verifyEvent({ id: 'evt-q', ...base }, mk('test_strings', '紹介'))).gate, 'C');
  assert.strictEqual((await V.verifyEvent({ id: 'evt-q', ...base }, mk('other_account', '本人'))).gate, 'C');
  assert.strictEqual((await V.verifyEvent({ id: 'evt-q', ...base, externalUrl: 'https://www.instagram.com/p/OTHER/' }, mk('test_strings', '本人'))).gate, 'C');
});

test('判定：Instagramが出典のときは根拠の引用で照合し、全項目そろえば A', async () => {
  const c = ctx();
  c.evidence['evt-test1'] = { url: 'https://www.instagram.com/p/TEST/', text: '第12回定期演奏会 12月5日(金) 18:30開演 早稲田小劇場どらま館 主催 テスト研究会 入場無料' };
  const r = await V.verifyEvent({ id: 'evt-test1', title: '第12回定期演奏会', date: '2026-12-05', startTime: '18:30', location: '早稲田小劇場どらま館', organizer: 'テスト研究会', feeType: 'free', externalUrl: 'https://www.instagram.com/p/TEST/' }, c);
  assert.strictEqual(r.gate, 'A', JSON.stringify(r));
});

test('判定：開始時刻がないだけなら B', async () => {
  const c = ctx();
  c.evidence['evt-test2'] = { text: '秋の展示会 12月6日(土) 主催 テスト研究会 会場 早稲田小劇場どらま館' };
  const r = await V.verifyEvent({ id: 'evt-test2', title: '秋の展示会', date: '2026-12-06', location: '早稲田小劇場どらま館', organizer: 'テスト研究会', feeType: 'unknown', externalUrl: 'https://www.instagram.com/p/T2/' }, c);
  assert.strictEqual(r.gate, 'B', JSON.stringify(r));
});

test('判定：出典と時刻が食い違えば C（Bにしない）', async () => {
  const c = ctx();
  c.evidence['evt-test3'] = { text: '秋の展示会 12月6日(土) 14:00開始 主催 テスト研究会 会場 早稲田小劇場どらま館' };
  const r = await V.verifyEvent({ id: 'evt-test3', title: '秋の展示会', date: '2026-12-06', startTime: '13:00', location: '早稲田小劇場どらま館', organizer: 'テスト研究会', externalUrl: 'https://www.instagram.com/p/T3/' }, c);
  assert.strictEqual(r.gate, 'C');
});

test('判定：中止の記載があれば C', async () => {
  const c = ctx();
  c.evidence['evt-test4'] = { text: '秋の展示会 12月6日(土) 14:00開始 早稲田小劇場どらま館 主催 テスト研究会 ※荒天のため中止となりました' };
  const r = await V.verifyEvent({ id: 'evt-test4', title: '秋の展示会', date: '2026-12-06', startTime: '14:00', location: '早稲田小劇場どらま館', organizer: 'テスト研究会', externalUrl: 'https://www.instagram.com/p/T4/' }, c);
  assert.strictEqual(r.gate, 'C');
});

test('判定：出典を読めず根拠もなければ C', async () => {
  const r = await V.verifyEvent({ id: 'evt-test5', title: 'X', date: '2026-12-06', organizer: 'テスト研究会', externalUrl: 'https://www.instagram.com/p/T5/' }, ctx());
  assert.strictEqual(r.gate, 'C');
});


test('大会名(自分の部)の表記は、括弧の前の大会名が出典にあれば通る', () => {
  const text = normalizeForMatch('第75回 早慶戦 11月21日 講道館');
  assert.strictEqual(V.titleCheck('早慶戦(柔道部)', text, { organizer: '早稲田大学柔道部' }).ok, true);
});

test('種別を前に付けた題名は、かぎ括弧の中が出典にあれば通る', () => {
  const text = normalizeForMatch('星泉氏 講演会 チベット文学との出会い 11月20日');
  assert.strictEqual(V.titleCheck('星泉氏講演会「チベット文学との出会い」', text).ok, true);
});

test('主催：「早稲田大学」の有無と括弧の中の正式名を認め、複数主催は全員を確かめる', () => {
  const dict = loadDictionary();
  const orgs = new Map();
  const wavoc = normalizeForMatch('主催：平山郁夫記念ボランティアセンター（WAVOC）');
  assert.strictEqual(V.organizerCheck({ organizer: '早稲田大学WAVOC(平山郁夫記念ボランティアセンター)' }, wavoc, [], orgs, dict).ok, true);
  const onlyWaseda = normalizeForMatch('主催：早稲田大学野球部');
  assert.strictEqual(V.organizerCheck({ organizer: '早稲田大学野球部・慶應義塾体育会野球部' }, onlyWaseda, [], orgs, dict).ok, false);
  assert.strictEqual(V.organizerCheck({ organizer: '早稲田大学野球部・慶應義塾体育会野球部' }, SOUKEI_SOURCE, [], orgs, dict).ok, true);
});

test('「雨天中止」は中止の告知として扱わない', async () => {
  const c = ctx();
  c.evidence['evt-test6'] = { text: '秋の清掃 12月6日(土) 9:00集合 早稲田小劇場どらま館 主催 テスト研究会 ※雨天中止の場合は前日に連絡します' };
  const r = await V.verifyEvent({ id: 'evt-test6', title: '秋の清掃', date: '2026-12-06', startTime: '09:00', location: '早稲田小劇場どらま館', organizer: 'テスト研究会', externalUrl: 'https://www.instagram.com/p/T6/' }, c);
  assert.strictEqual(r.gate, 'A', JSON.stringify(r.problems));
});


test('会場：語ごとにしか見つからない会場は A にしない（部分一致）', () => {
  const dict = loadDictionary();
  const text = normalizeForMatch('会場：大隈記念講堂 ／ 終演後は小講堂前で物販');
  const r = V.venueCheck('大隈記念講堂 小講堂', text, dict);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.code, 'weak');
});

test('会場：括弧内の号館・階が出典になければ A にしない', () => {
  const dict = loadDictionary();
  const text = normalizeForMatch('會津八一記念博物館 1階企画展示室');
  assert.strictEqual(V.venueCheck('會津八一記念博物館(早稲田キャンパス2号館)', text, dict).ok, false);
  assert.strictEqual(V.venueCheck('會津八一記念博物館(1階企画展示室)', text, dict).ok, true);
});

test('主催：団体自身のサイトが出典というだけでは A にしない', () => {
  const orgs = new Map([['C-999', { id: 'C-999', name: 'テスト研究会', websiteUrl: 'https://test.example/' }]]);
  const r = V.organizerCheck({ organizer: 'テスト研究会', orgId: 'C-999' }, normalizeForMatch('秋の展示会 12月6日'), ['https://test.example/news/1'], orgs, loadDictionary());
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.code, 'weak');
});

test('判定：日付がページにあってもイベントの記載から離れていれば A にしない', async () => {
  const c = ctx();
  const filler = 'あ'.repeat(2000);
  c.evidence['evt-test7'] = { text: `12月6日(土) 別の催し ${filler} 秋の展示会 14:00開始 早稲田小劇場どらま館 主催 テスト研究会` };
  const r = await V.verifyEvent({ id: 'evt-test7', title: '秋の展示会', date: '2026-12-06', startTime: '14:00', location: '早稲田小劇場どらま館', organizer: 'テスト研究会', externalUrl: 'https://www.instagram.com/p/T7/' }, c);
  assert.strictEqual(r.gate, 'C');
  assert.ok(r.codes.includes('weak'));
});

test('判定：出典を読めないときの理由は「読めない」として記録する', async () => {
  const r = await V.verifyEvent({ id: 'evt-test8', title: 'X', date: '2026-12-06', organizer: 'テスト研究会', externalUrl: 'https://www.instagram.com/p/T8/' }, ctx());
  assert.deepStrictEqual([...r.codes], ['unreadable']);
});

test('events.js の部分書き換え：他の項目と書式を変えない', () => {
  const src = [
    'const EVENTS = [',
    '  {',
    '    id: "evt-001",',
    '    title: "A {括弧} \\"引用\\"",',
    '    feeText: "料金不明",',
    '    lastUpdated: "2026-01-01",',
    '    isPublished: true',
    '  },',
    '  {',
    '    id: "evt-002",',
    '    title: "B",',
    '    isPublished: true',
    '  }',
    '];',
  ].join('\n');
  let out = setEventField(src, 'evt-001', 'feeText', '料金未確認');
  out = setEventField(out, 'evt-001', 'reviewStatus', 'pending');
  out = setEventField(out, 'evt-002', 'isPublished', false);
  out = setEventField(out, 'evt-002', 'sourceUrls', ['https://a.example/', 'https://b.example/']);
  const evs = loadEvents(out);
  assert.strictEqual(evs[0].feeText, '料金未確認');
  assert.strictEqual(evs[0].title, 'A {括弧} "引用"');
  assert.strictEqual(evs[0].reviewStatus, 'pending');
  assert.strictEqual(evs[1].isPublished, false);
  assert.strictEqual(JSON.stringify(evs[1].sourceUrls), JSON.stringify(['https://a.example/', 'https://b.example/']));
  assert.ok(out.includes('sourceUrls: ["https://a.example/", "https://b.example/"],'));
});

test('現在の events.js にエラーがない', () => {
  const { issues } = runDataCheck();
  const errors = issues.filter((i) => i.level === 'error');
  assert.strictEqual(errors.length, 0, errors.map((e) => `${e.id} ${e.message}`).join('\n'));
});

// ---- 取りこぼし監査（scripts/official-event-audit.js） ----
const OA = require('./official-event-audit');
const calLink = (text, dates, loc, url) => `<a href="https://www.google.com/calendar/render?action=TEMPLATE&amp;text=${encodeURIComponent(text)}&amp;dates=${dates}&amp;location=${encodeURIComponent(loc)}&amp;sprop=${encodeURIComponent(url)}">`;
test('取りこぼし監査：カレンダーのリンクから題名・期間・会場・URLを読む（終了日は1日戻す）', () => {
  const items = OA.parseCalendarLinks(calLink('講演会「テスト」', '20261120/20261121', '小野記念講堂', 'https://www.waseda.jp/x/1/'));
  assert.strictEqual(items.length, 1);
  assert.strictEqual(items[0].start, '2026-11-20');
  assert.strictEqual(items[0].end, '2026-11-20');
  assert.strictEqual(items[0].location, '小野記念講堂');
});
test('取りこぼし監査：題名先頭の「11/27【締切…】」は開催日、カレンダーの期間は申込期間', () => {
  const [it] = OA.parseCalendarLinks(calLink('11/27【締切：11/20, 9am】運動会', '20261029/20261121', '', 'https://www.waseda.jp/y/'));
  assert.strictEqual(it.start, '2026-11-27');
  assert.strictEqual(it.applyPeriod, '2026-10-29〜2026-11-20');
});
test('取りこぼし監査：URLが同じなら掲載済み、題名だけの一致は期間が重なるときだけ', () => {
  const events = [{ id: 'evt-1', title: 'ICC English Chat Club（2026/10）', date: '2026-10-07', externalUrl: 'https://www.waseda.jp/a/' }];
  assert.ok(OA.findListed({ title: '別の題名', start: '2026-11-01', end: '2026-11-01', url: 'http://waseda.jp/a' }, events));
  assert.strictEqual(OA.findListed({ title: 'ICC English Chat Club（2026/11）', start: '2026-11-04', end: '2026-11-25', url: 'https://www.waseda.jp/b/' }, events), null);
});

// ---- 2026-12-11 運営者の決定：一方だけ欠けた B の公開・期限切れ失効・SNS の優先順位 ----
test('B：開始時刻か会場の一方だけない＋出典URLありなら公開、両方なし・URLなしは非公開', () => {
  const V = require('./verify-event-sources');
  assert.strictEqual(V.bPublishable({ location: '大隈講堂', externalUrl: 'https://x/' }), true);
  assert.strictEqual(V.bPublishable({ startTime: '10:00', externalUrl: 'https://x/' }), true);
  assert.strictEqual(V.bPublishable({ externalUrl: 'https://x/' }), false);
  assert.strictEqual(V.bPublishable({ location: '大隈講堂' }), false);
});
test('失効：終了日を3日過ぎた pending/partial だけ。運営者の修正指示つきは残す', () => {
  const RQ = require('./review-queue');
  const evs = [
    { id: 'evt-1', isPublished: false, reviewStatus: 'pending', date: '2026-12-08' },
    { id: 'evt-2', isPublished: false, reviewStatus: 'partial', date: '2026-12-01', endDate: '2026-12-09' },
    { id: 'evt-3', isPublished: false, reviewStatus: 'pending', date: '2026-12-01', reviewReason: '[mismatch] 運営者の修正指示: 会場' },
    { id: 'evt-4', isPublished: false, reviewStatus: 'rejected', date: '2026-11-01' },
  ];
  assert.deepStrictEqual(RQ.expireCandidates(evs, '2026-12-11').map((e) => e.id), ['evt-1']);
  assert.deepStrictEqual(RQ.expiredOn([{ id: 'evt-9', reviewStatus: 'rejected', reviewReason: '[expired 2026-12-11] x' }], '2026-12-05', '2026-12-11'), ['evt-9']);
});
test('B公開の再確認は開催14・7・1日前だけ、欠けたままのものだけ', () => {
  const RQ = require('./review-queue');
  const evs = [
    { id: 'evt-1', bPublished: '2026-12-01', date: '2026-12-25', location: 'A' },
    { id: 'evt-2', bPublished: '2026-12-01', date: '2026-12-20', location: 'A' },
    { id: 'evt-3', bPublished: '2026-12-01', date: '2026-12-12', location: 'A', startTime: '10:00' },
  ];
  assert.deepStrictEqual(RQ.bRecheckTargets(evs, '2026-12-11').map((e) => e.id), ['evt-1']);
});
test('SNS優先順位：加点・締切切れ除外・同じ団体1日1本', () => {
  const SP = require('./sns-priority');
  const base = { isPublished: true, startTime: '10:00', location: '大隈講堂', externalUrl: 'https://x/', category: 'music' };
  const events = [
    { ...base, id: 'evt-1', date: '2026-12-12', orgId: 'A-1', feeType: 'free', registrationUrl: 'https://f/' },
    { ...base, id: 'evt-2', date: '2026-12-12', orgId: 'A-1' },
    { ...base, id: 'evt-3', date: '2026-12-20', orgId: 'A-2' },
    { ...base, id: 'evt-4', date: '2026-12-14', orgId: 'A-3' },
  ];
  const r = SP.run({ today: '2026-12-11', events, historyText: '', checkedText: 'evt-3|ok|締切=2026-12-13\nevt-4|ok|締切=2026-12-10', exclude: '', orgs: [], accounts: { accounts: {} }, results: {} });
  const ids = r.x.rec.map((c) => c.ev.id);
  assert.deepStrictEqual(ids, ['evt-1', 'evt-3']); // evt-2 は同じ団体、evt-4 は締切切れ
  assert.strictEqual(r.x.rec[0].score, 40 + 15 + 10 + 10 + 5);
  assert.strictEqual(r.x.rec[1].score, 40 + 10 + 15 + 10); // 締切3日以内＋8〜14日後
  assert.strictEqual(r.ig.rec.length, 0); // Instagram は対応表にないので出さない
});

test('学事日程は料金・時刻・会場を照合せず、題名・日付・主催で A', async () => {
  const V = require('./verify-event-sources');
  const ev = { id: 'evt-9', title: '春季休業', date: '2027-02-03', location: '', campus: 'waseda', organizer: '早稲田大学', scope: 'schedule', feeType: 'free', feeText: '無料' };
  const ctx = { dict: { venues: [], organizers: [] }, orgById: new Map(), evidence: { 'evt-9': { url: 'https://example.invalid/', text: '早稲田大学 大学暦 春季休業 ：2027年2月3日（水）～3月31日（水）' } }, cache: new Map() };
  const r = await V.verifyEvent(ev, ctx);
  assert.strictEqual(r.gate, 'A', JSON.stringify(r.problems));
});

test('結果の照合：早明戦は明大・明治を相手名として使う', () => {
  const R = require('./apply-result-drafts');
  const keys = R.opponentKeys({ title: '早明戦(ラグビー蹴球部)' });
  assert.ok(keys.includes('明大') && keys.includes('明治'));
});

test('料金：「無料（告知に料金記載なし）」は大学機関の主催で出典に料金の記載がないときだけ', () => {
  const V = require('./verify-event-sources');
  const ev = { feeType: 'free', feeText: '無料（告知に料金記載なし）', organizer: '早稲田大学 国際教養学部' };
  assert.strictEqual(V.feeCheck(ev, '日時 12月12日 場所 26号館').ok, true);
  assert.strictEqual(V.feeCheck(ev, '参加費 1,000円').ok, false);
  assert.strictEqual(V.feeCheck({ ...ev, organizer: '演劇研究会' }, '日時').ok, false);
});

test('体育各部の年間スケジュールを月ごとに読む（中身が空の月を飛ばす）', () => {
  const A = require('./athletic-clubs');
  const t = '部員数 222名 スケジュール 10月 稲穂祭 11月 12月 吹奏楽団定期演奏会、チアリーディングステージ 1月 箱根駅伝応援 2月 3月 卒部式 練習日時 火';
  const sch = A.parseSchedule(t);
  assert.strictEqual(sch['12'], '吹奏楽団定期演奏会、チアリーディングステージ');
  assert.strictEqual(sch['11'], undefined);
  assert.strictEqual(sch['3'], '卒部式');
});
test('恒例行事の見張り：載っていない行事だけ出し、合宿・納会は出さない', () => {
  const W = require('./annual-watch');
  assert.ok(W.INTERNAL_RE.test('冬山合宿') && W.INTERNAL_RE.test('後期納会') && !W.INTERNAL_RE.test('チアリーディングステージ'));
});
test('Chrome で読む情報源：local で直近に変化したものだけ、重要度順', () => {
  const Q = require('./local-read-queue');
  const now = Date.parse('2026-12-21T00:00:00Z');
  const q = Q.queue({ now, sources: [
    { id: 'a', preferredReader: 'local', priority: 'B', lastChangedAt: '2026-12-20T20:00:00Z' },
    { id: 'b', preferredReader: 'local', priority: 'A', lastChangedAt: '2026-12-19T20:00:00Z' },
    { id: 'c', preferredReader: 'cloud', priority: 'A', lastChangedAt: '2026-12-20T20:00:00Z' },
    { id: 'd', preferredReader: 'local', priority: 'A', lastChangedAt: '2026-12-10T20:00:00Z' },
  ] });
  assert.deepStrictEqual(q.map((s) => s.id), ['b', 'a']);
});

test('PDFだけの告知：【】や日付のある PDF リンクを拾い、掲載済みは除く', () => {
  const A = require('./official-event-audit');
  const html = '<a href="/culture/assets/uploads/2026/12/x.pdf">【ワセダギャラリー】吉村作治エジプト調査60周年記念展 探求の軌跡 ー12/23(水)</a>'
    + '<a href="/culture/assets/uploads/2026/12/y.pdf">年報2025</a>'
    + '<a href="https://example.com/a.html">【告知】ページ</a>';
  const items = A.parsePdfLinks(html, 'https://www.waseda.jp/culture/');
  assert.strictEqual(items.length, 1);
  assert.strictEqual(items[0].url, 'https://www.waseda.jp/culture/assets/uploads/2026/12/x.pdf');
  assert.strictEqual(A.pdfLastDate(items[0], '2026-12-20'), '2026-12-23');
  assert.strictEqual(A.pdfListed(items[0], [{ title: '関係のない講演会', date: '2026-12-20' }]), null);
  assert.ok(A.pdfListed(items[0], [{ title: '吉村作治エジプト調査60周年記念展 探求の軌跡', date: '2026-12-10' }]));
});

(async () => {
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
      console.log(`  ok  ${t.name}`);
    } catch (err) {
      console.error(`  NG  ${t.name}\n      ${err.message}`);
      process.exitCode = 1;
    }
  }
  console.log(`\n${passed}/${tests.length} 件成功`);
})();
