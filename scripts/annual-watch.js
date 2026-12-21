#!/usr/bin/env node
/**
 * scripts/annual-watch.js — 毎年決まった時期にある行事の見張り（2026-12-21 運営者承認）
 *
 * 告知が少ない恒例行事（例：応援部のチアリーディングステージ＝12月）を取りこぼさないよう、
 * 「その時期が近いのに、まだサイトに載っていない恒例行事」を一覧にする。結果は調べる先の目安で、
 * これだけでイベントを追加しない（必ず出典で日時・会場を確かめる。docs/EDITORIAL_RULES.md）。
 *
 * 見るもの
 *   1. scripts/athletic-clubs.json の各部の年間スケジュール（大学公式の体育各部ページ。
 *      scripts/athletic-clubs.js で更新）。今月と来月に書かれた行事のうち、合宿・納会・オフなど
 *      外の人が見に行けないものを除き、その部のイベントが今月・来月に1件もないものを出す。
 *   2. events.js の去年の同じ時期（今日〜60日後の1年前）にあったイベントのうち、
 *      同じ団体のイベントが今年の同じ時期（前後30日）にまだないもの。
 *
 *   node scripts/athletic-clubs.js            # 月に1回ほど、年間スケジュールを取り直す
 *   node scripts/annual-watch.js [--today YYYY-MM-DD] [--days 60]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { ROOT, loadEvents, loadOrganizations, todayJst, addDays } = require('./lib/event-data');
const { matchOrgs } = require('./athletic-clubs');

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

// 外の人が見に行く催しではないもの（合宿・納会・審査・オフなど）
const INTERNAL_RE = /合宿|納会|納射会|射初め|寒稽古|稽古|オフ|審査|卒部式|代交代|予餞会|新勧|練習|随時|試合期|総会|追いコン|記念式典/;

function monthsAround(today) {
  const d = new Date(`${today}T00:00:00Z`);
  const m1 = d.getUTCMonth() + 1;
  const m2 = (m1 % 12) + 1;
  return [m1, m2];
}

function inMonth(dateStr, today, month) {
  const y = Number(today.slice(0, 4));
  const thisMonth = Number(today.slice(5, 7));
  const year = month >= thisMonth ? y : y + 1;
  return dateStr.startsWith(`${year}-${String(month).padStart(2, '0')}`);
}

function clubWatch(today, events, orgs) {
  const p = path.join(ROOT, 'scripts', 'athletic-clubs.json');
  if (!fs.existsSync(p)) return { lines: ['# scripts/athletic-clubs.json がありません（node scripts/athletic-clubs.js で作る）'], count: 0 };
  const data = JSON.parse(fs.readFileSync(p, 'utf8'));
  const lines = [];
  for (const month of monthsAround(today)) {
    for (const club of data.clubs) {
      const raw = (club.schedule || {})[String(month)];
      if (!raw) continue;
      const items = raw.split(/[、,]\s*/).map((s) => s.trim()).filter((s) => s && !INTERNAL_RE.test(s) && !/^\d+月$/.test(s));
      if (!items.length) continue;
      const hits = matchOrgs(club, orgs);
      const names = [`早稲田大学${club.name}`, ...hits.map((o) => o.name)];
      const ids = new Set(hits.map((o) => o.id));
      const listed = events.filter((e) => inMonth(e.date, today, month)
        && (ids.has(e.orgId) || names.some((n) => (e.organizer || '').includes(n) || (e.title || '').includes(club.name))));
      for (const item of items) {
        // 題名と4文字以上が重なれば載っているとみなす（「吹奏楽団定期演奏会」と「第63回定期演奏会」など）
        const core = item.replace(/[「」『』（）()\s]/g, '');
        const grams = [];
        for (let k = 0; k + 4 <= core.length; k += 1) grams.push(core.slice(k, k + 4));
        if (!grams.length) grams.push(core);
        const found = listed.some((e) => grams.some((g) => (e.title || '').includes(g)) || (/早慶/.test(item) && /早慶/.test(e.title || '')));
        if (!found) lines.push(`${month}月｜${club.name}｜${item}｜掲載 ${listed.length}件（この行事らしいものなし）｜${club.sourceUrl}`);
      }
    }
  }
  return { lines, count: lines.length, fetchedAt: data.fetchedAt };
}

function lastYearWatch(today, events, days) {
  const from = addDays(today, -365);
  const to = addDays(today, -365 + days);
  const past = events.filter((e) => e.isPublished !== false && e.date >= from && e.date <= to);
  const lines = [];
  const seen = new Set();
  for (const e of past) {
    const key = e.orgId || e.organizer;
    if (!key || seen.has(key)) continue;
    const thisYear = events.filter((x) => (x.orgId || x.organizer) === key && x.date >= addDays(e.date, 365 - 30) && x.date <= addDays(e.date, 365 + 30));
    if (thisYear.length) continue;
    seen.add(key);
    lines.push(`${e.date.slice(5)}ごろ｜${e.organizer}｜去年: ${e.title}（${e.id}）｜${e.externalUrl || ''}`);
  }
  return lines;
}

function run(opts = {}) {
  const today = opts.today || opt('--today') || todayJst();
  const days = Number(opts.days || opt('--days') || 60);
  const events = opts.events || loadEvents();
  const orgs = opts.orgs || loadOrganizations();
  const club = clubWatch(today, events, orgs);
  const last = lastYearWatch(today, events, days);
  const out = [];
  out.push(`# 恒例行事の見張り（${today}・今月と来月）`);
  out.push(`# 1. 体育各部の年間スケジュール（大学公式・${club.fetchedAt || '未取得'} 取得）にあるのに、まだ載っていない行事 ${club.count}件`);
  out.push(...club.lines);
  out.push(`# 2. 去年の同じ時期にあったのに、今年はまだ載っていない団体 ${last.length}件`);
  out.push(...last);
  out.push('# これは調べる先の目安。各部の公式サイト・SNS・早稲田スポーツ新聞会などで日時・会場を確かめられたものだけ追加する。');
  return out.join('\n');
}

if (require.main === module) {
  try { console.log(run()); } catch (err) { console.error(err.message); process.exit(1); }
}

module.exports = { run, clubWatch, lastYearWatch, INTERNAL_RE };
