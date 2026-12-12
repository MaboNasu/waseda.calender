#!/usr/bin/env node
/**
 * scripts/sns-priority.js — 投稿準備（X・Instagram）の候補に優先順位を付ける（2026-12-11 運営者の決定）
 *
 * 対象条件と上限は docs/AUTOMATION_RULES.md 4章のまま（明日〜14日後・開始時刻／会場／出典URLあり・
 * 公開中で確認待ちでない・同じSNSで過去7日に出したものは除く。X 10本・Instagram 5本）。
 * このスクリプトはその中で「どれを先に出すか」をスコアで決め、おすすめ枠と任意枠に分ける。
 *
 *   おすすめ: X 5本／Instagram 3本（運営者はここまで押せば十分）
 *   任意    : X 5本／Instagram 2本（押さなくてよい。押さなかったものは翌日に繰り越さない）
 *   試合結果: X 最大2本（おすすめ枠とは別。節目のもの＝早慶戦・決勝・優勝など を優先）。X の合計10本に含む
 *
 * 加点（そのSNSごとに計算）:
 *   申込締切が3日以内 +40 ／ 締切が7日以内 +25（締切は出典照合で確かめたものだけ。--checked で渡す）
 *   開催が明日 +40 ／ 2〜3日後 +30 ／ 4〜7日後 +20 ／ 8〜14日後 +10
 *   そのSNSでまだ出していない +15 ／ 事前申込制（registrationUrl あり、または照合で確認）+10
 *   直近7日にそのSNSでその団体を出していない +10 ／ 無料と明記（feeType: free）+5
 * おすすめ枠の多様性: 同じ団体は1日1本（SNSごと。任意枠も同じ）、同じカテゴリは X 3本・Instagram 2本まで。
 *
 * 使い方（投稿準備の P1・P2 で使う）:
 *   node scripts/sns-priority.js --history 投稿履歴.txt [--checked checked.txt] [--exclude evt-1,evt-2] [--today YYYY-MM-DD] [--json]
 *     --history  ドライブの「投稿履歴_」直近30日分をつなげたもの（行: 準備日|SNS|イベントID|状態|共同投稿者、
 *                「# 使わない: evt-xxx（理由）」行は過去7日分だけ除外に使う）
 *     --checked  出典照合の結果。1行1件: `evt-xxx|ok` / `evt-xxx|ok|締切=2026-12-20|申込制` / `evt-xxx|ng|理由`
 *                締切を過ぎたもの・ng のものは選ばない。締切は照合で出典に書かれていたものだけ書く（推測しない）
 *     --exclude  サイトのデータが朝の照合後に変わったときの、今日 lastUpdated が付いたイベントなど
 *   出力の「選んだもの」のうち「未照合」が残っていれば、その順に出典を開いて照合し、結果を --checked に足して
 *   もう一度実行する。全部「照合済み」になったら、その並び（おすすめ → 任意）でタブを用意する。
 *   出力の先頭の # 行は、そのまま 投稿履歴_YYYYMMDD.txt の先頭に書く。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, loadEvents, loadOrganizations, todayJst, addDays } = require('./lib/event-data');
const IG = require('./instagram-accounts');

const SLOTS = { X: { rec: 5, opt: 5 }, IG: { rec: 3, opt: 2 } };
const CATEGORY_CAP = { X: 3, IG: 2 };
const RESULTS_MAX = 2;
const CATEGORY_LABEL = { sports: 'スポーツ', culture: '文化', music: '音楽', theater: '演劇', lecture: '講演', community: '交流', other: 'その他' };

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

function parseHistory(text, today) {
  const posts = []; // { date, sns, id }
  const unusable = new Set();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      const m = /使わない[:：]\s*(evt-\d+)/.exec(line);
      const d = /^#.*?(\d{4}-\d{2}-\d{2})/.exec(line);
      if (m && (!d || daysBetween(d[1], today) <= 7)) unusable.add(m[1]);
      continue;
    }
    const c = line.split('|').map((s) => s.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c[0]) || !/^evt-\d+$/.test(c[2] || '')) continue;
    const sns = /^(ig|instagram)$/i.test(c[1]) ? 'IG' : /^x$/i.test(c[1]) ? 'X' : null;
    if (sns) posts.push({ date: c[0], sns, id: c[2] });
  }
  return { posts, unusable };
}

function parseChecked(text) {
  const map = new Map();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const c = raw.trim().split('|').map((s) => s.trim());
    if (!/^evt-\d+$/.test(c[0] || '')) continue;
    const ok = /^ok$/i.test(c[1] || '');
    const rest = c.slice(2).join('|');
    const dl = /締切\s*[=＝:：]\s*(\d{4}-\d{2}-\d{2})/.exec(rest);
    map.set(c[0], { ok, deadline: dl ? dl[1] : null, registration: /申込制/.test(rest), note: ok ? '' : rest });
  }
  return map;
}

function loadResults() {
  const src = fs.readFileSync(path.join(ROOT, 'results.js'), 'utf8');
  const ctx = vm.createContext({});
  vm.runInContext(`${src}\n;this.__r = RESULTS;`, ctx, { filename: 'results.js' });
  return ctx.__r;
}

function igAccountFor(ev, orgs, accounts) {
  if (ev.orgId) {
    const o = orgs.find((x) => x.id === ev.orgId);
    const h = o && IG.handleOf(o.instagramUrl);
    if (h) return h;
  }
  for (const [h, a] of Object.entries(accounts.accounts || {})) {
    if ((ev.orgId && a.orgId === ev.orgId) || (a.organizer && a.organizer === ev.organizer)) return h;
  }
  return null;
}

function scoreFor(ev, sns, ctx) {
  const parts = [];
  const add = (label, n) => parts.push({ label, n });
  const chk = ctx.checked.get(ev.id);
  const until = daysBetween(ctx.today, ev.date);
  if (chk && chk.deadline) {
    const d = daysBetween(ctx.today, chk.deadline);
    if (d >= 0 && d <= 3) add('締切3日以内', 40);
    else if (d >= 0 && d <= 7) add('締切7日以内', 25);
  }
  if (until === 1) add('開催明日', 40);
  else if (until <= 3) add('開催2〜3日後', 30);
  else if (until <= 7) add('開催4〜7日後', 20);
  else add('開催8〜14日後', 10);
  if (!ctx.posts.some((p) => p.sns === sns && p.id === ev.id)) add('未投稿', 15);
  if (ev.registrationUrl || (chk && chk.registration)) add('事前申込制', 10);
  const orgKey = orgKeyOf(ev);
  const recentOrg = ctx.posts.some((p) => p.sns === sns && daysBetween(p.date, ctx.today) <= 7 && ctx.orgKeyById.get(p.id) === orgKey);
  if (!recentOrg) add('団体7日なし', 10);
  if (ev.feeType === 'free' && ev.feeText !== '無料（告知に料金記載なし）') add('無料', 5); // 無料と明記されたものだけ
  return { score: parts.reduce((s, p) => s + p.n, 0), parts };
}

function orgKeyOf(ev) { return ev.orgId || ev.organizer || ev.id; }

function eligible(ev, sns, ctx) {
  const until = daysBetween(ctx.today, ev.date);
  if (until < 1 || until > 14) return null; // 対象期間外（理由は出さない）
  if (ev.isPublished === false || ev.mergedInto) return null;
  if (ev.reviewStatus) return '確認待ち';
  if (!ev.startTime || !ev.location || !ev.externalUrl) return '開始時刻・会場・出典URLのどれかがない';
  if (ctx.exclude.has(ev.id)) return '--exclude で除外';
  if (ctx.unusable.has(ev.id)) return '過去7日の投稿履歴で「使わない」';
  const chk = ctx.checked.get(ev.id);
  if (chk && !chk.ok) return `照合NG（${chk.note || '理由なし'}）`;
  if (chk && chk.deadline && chk.deadline < ctx.today) return `申込締切（${chk.deadline}）を過ぎた`;
  const recent = ctx.posts.filter((p) => p.sns === sns && p.id === ev.id && daysBetween(p.date, ctx.today) <= 7);
  if (recent.length) {
    // X だけ、開催前日に1回だけ「明日開催」でもう一度出してよい（今日すでに準備したものは除く）
    if (!(sns === 'X' && until === 1 && !recent.some((p) => p.date === ctx.today))) return `このSNSで過去7日に出した（${recent.map((p) => p.date).join('・')}）`;
  }
  if (sns === 'IG' && !igAccountFor(ev, ctx.orgs, ctx.accounts)) return '主催団体の Instagram が対応表にない';
  return '';
}

function select(events, sns, ctx) {
  const cands = [];
  const skipped = [];
  for (const ev of events) {
    const why = eligible(ev, sns, ctx);
    if (why === null) continue;
    if (why) { skipped.push({ ev, why }); continue; }
    const s = scoreFor(ev, sns, ctx);
    cands.push({ ev, ...s, reminder: sns === 'X' && ctx.posts.some((p) => p.sns === 'X' && p.id === ev.id && daysBetween(p.date, ctx.today) <= 7) });
  }
  cands.sort((a, b) => (b.score - a.score) || a.ev.date.localeCompare(b.ev.date) || (a.ev.startTime || '').localeCompare(b.ev.startTime || '') || a.ev.id.localeCompare(b.ev.id));
  const usedOrg = new Set();
  const usedCat = {};
  const rec = [];
  const optl = [];
  const { rec: nRec } = SLOTS[sns];
  const nOpt = sns === 'X' ? SLOTS.X.opt - Math.min(RESULTS_MAX, ctx.resultsCount) : SLOTS[sns].opt;
  for (const c of cands) {
    const org = orgKeyOf(c.ev);
    const cat = c.ev.category || 'other';
    if (rec.length < nRec && !usedOrg.has(org) && (usedCat[cat] || 0) < CATEGORY_CAP[sns]) {
      rec.push(c); usedOrg.add(org); usedCat[cat] = (usedCat[cat] || 0) + 1;
    }
  }
  for (const c of cands) {
    if (rec.includes(c)) continue;
    const org = orgKeyOf(c.ev);
    if (optl.length < nOpt && !usedOrg.has(org)) { optl.push(c); usedOrg.add(org); }
  }
  return { rec, opt: optl, cands, skipped };
}

function selectResults(events, ctx) {
  if (!ctx.results) return [];
  const byId = new Map(events.map((e) => [e.id, e]));
  const out = [];
  for (const [id, r] of Object.entries(ctx.results)) {
    const ev = byId.get(id);
    if (!ev || ev.isPublished === false || !Array.isArray(r.sources) || !r.sources.length) continue;
    const ago = daysBetween(ev.endDate || ev.date, ctx.today);
    if (ago < 1 || ago > 3) continue;
    if (ctx.posts.some((p) => p.sns === 'X' && p.id === id && daysBetween(p.date, ctx.today) <= 7)) continue;
    const text = `${ev.title} ${r.award || ''} ${r.detail || ''}`;
    const parts = [];
    if (/早慶/.test(text)) parts.push({ label: '早慶戦', n: 20 });
    if (/優勝|準優勝|第[1-3１-３]位|決勝|全国|全日本|インカレ/.test(text)) parts.push({ label: '大会の節目', n: 20 });
    if (r.outcome === 'win' || (r.award && /優勝|位/.test(r.award))) parts.push({ label: '勝利・入賞', n: 10 });
    parts.push({ label: `${ago}日前に終了`, n: ago === 1 ? 10 : ago === 2 ? 5 : 0 });
    out.push({ ev, score: parts.reduce((s, p) => s + p.n, 0), parts });
  }
  return out.sort((a, b) => (b.score - a.score) || a.ev.id.localeCompare(b.ev.id)).slice(0, RESULTS_MAX);
}

function fmtParts(c) { return c.parts.map((p) => `${p.label}+${p.n}`).join('／'); }

function run(opts = {}) {
  const today = opts.today || opt('--today') || todayJst();
  const events = opts.events || loadEvents();
  const hist = parseHistory(opts.historyText ?? (opt('--history') ? fs.readFileSync(opt('--history'), 'utf8') : ''), today);
  const ctx = {
    today,
    posts: hist.posts,
    unusable: hist.unusable,
    checked: parseChecked(opts.checkedText ?? (opt('--checked') ? fs.readFileSync(opt('--checked'), 'utf8') : '')),
    exclude: new Set(String(opts.exclude ?? opt('--exclude') ?? '').split(',').map((s) => s.trim()).filter(Boolean)),
    orgs: opts.orgs || loadOrganizations(),
    accounts: opts.accounts || IG.loadAccounts(),
    results: opts.results !== undefined ? opts.results : loadResults(),
  };
  ctx.orgKeyById = new Map(events.map((e) => [e.id, orgKeyOf(e)]));
  const resultPosts = selectResults(events, ctx);
  ctx.resultsCount = resultPosts.length;
  const x = select(events, 'X', ctx);
  const ig = select(events, 'IG', ctx);
  return { today, x, ig, resultPosts, ctx };
}

function status(ctx, id) {
  const c = ctx.checked.get(id);
  return c ? (c.ok ? '照合済み' : '照合NG') : '未照合';
}

function render(res) {
  const { x, ig, resultPosts, ctx } = res;
  const out = [];
  out.push('# おすすめ: X 5本／Instagram 3本（ここまで押せば十分です）／任意: X 5本／Instagram 2本');
  out.push(`# 試合結果: X ${resultPosts.length}本（おすすめ枠とは別。任意枠の X に含めて数える）。任意枠の未押下は翌日に繰り越しません`);
  const line = (sns, slot, c) => {
    const acct = sns === 'IG' ? `｜共同投稿者候補 @${igAccountFor(c.ev, ctx.orgs, ctx.accounts)}` : '';
    const cat = CATEGORY_LABEL[c.ev.category] || c.ev.category || '';
    return `# ${sns} ${slot} ${c.ev.id} ${c.score}点 = ${fmtParts(c)}｜${c.ev.date} ${c.ev.title}｜${cat}${c.reminder ? '｜前日リマインド' : ''}${acct}｜${status(ctx, c.ev.id)}`;
  };
  x.rec.forEach((c) => out.push(line('X', 'おすすめ', c)));
  x.opt.forEach((c) => out.push(line('X', '任意', c)));
  resultPosts.forEach((c) => out.push(`# X 試合結果 ${c.ev.id} ${c.score}点 = ${fmtParts(c)}｜${c.ev.date} ${c.ev.title}`));
  ig.rec.forEach((c) => out.push(line('IG', 'おすすめ', c)));
  ig.opt.forEach((c) => out.push(line('IG', '任意', c)));
  const chosen = [...x.rec, ...x.opt, ...ig.rec, ...ig.opt];
  const unverified = [...new Set(chosen.filter((c) => !ctx.checked.has(c.ev.id)).map((c) => c.ev.id))];
  out.push('');
  out.push(unverified.length
    ? `未照合 ${unverified.length}件（この順に出典を開いて照合し、--checked に足してもう一度実行）: ${unverified.join(', ')}`
    : '選んだものはすべて照合済みです。この並び（おすすめ → 任意）でタブを用意してください。');
  out.push(`候補数: X ${x.cands.length}件・Instagram ${ig.cands.length}件（対象外 X ${x.skipped.length}件・Instagram ${ig.skipped.length}件）`);
  return out.join('\n');
}

if (require.main === module) {
  try {
    const res = run();
    if (args.includes('--json')) {
      const pick = (c) => ({ id: c.ev.id, title: c.ev.title, date: c.ev.date, score: c.score, parts: c.parts, status: status(res.ctx, c.ev.id) });
      process.stdout.write(JSON.stringify({ today: res.today, X: { rec: res.x.rec.map(pick), opt: res.x.opt.map(pick) }, IG: { rec: res.ig.rec.map(pick), opt: res.ig.opt.map(pick) }, results: res.resultPosts.map(pick), skipped: { X: res.x.skipped.map((s) => ({ id: s.ev.id, why: s.why })), IG: res.ig.skipped.map((s) => ({ id: s.ev.id, why: s.why })) } }, null, 2) + '\n');
    } else {
      console.log(render(res));
    }
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
}

module.exports = { run, render, parseHistory, parseChecked, scoreFor, SLOTS };
