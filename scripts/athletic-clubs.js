#!/usr/bin/env node
/**
 * scripts/athletic-clubs.js — 競技スポーツセンターの「体育各部」ページから、各部の年間スケジュールと
 * 公式のホームページ・SNS を集めて scripts/athletic-clubs.json に保存する（2026-12-21 運営者承認）。
 *
 * 目的
 *   - 年間スケジュール（「12月 吹奏楽団定期演奏会、早明ラグビー、チアリーディングステージ」など）を、
 *     毎年決まった時期にある行事の見張りに使う（scripts/annual-watch.js）。
 *   - 各部の公式 Instagram / X を、大学公式ページの記載として確かめられる形で残す。
 *     organizations.js に足すときは、このファイルの sourceUrl を根拠にする。
 *
 * 使い方
 *   node scripts/athletic-clubs.js            # 取得して scripts/athletic-clubs.json を書き直す
 *   node scripts/athletic-clubs.js --compare  # 取得はせず、organizations.js と SNS を見比べて差を出す
 *
 * 大学のページは年に数回しか変わらないので、月に1回ほど実行すれば十分。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { ROOT, loadOrganizations } = require('./lib/event-data');
const { htmlToText } = require('./verify-event-sources');

const INDEX_URL = 'https://www.waseda.jp/inst/athletic/club/';
const OUT_PATH = path.join(ROOT, 'scripts', 'athletic-clubs.json');
// どの部のページにも載っている競技スポーツセンター自身のアカウントは除く
const COMMON_SNS = /wasedau_sports|wasedaSPORTS|instagram\.com\/kyosupo/i;

async function get(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (WasedaCalendar)' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.text();
}

function parseSchedule(text) {
  // 目次にも「スケジュール」「練習日時」が並ぶので、直後に「◯月」が続く本文側の見出しを探す
  const hit = /スケジュール\s*((?:1[0-2]|[1-9])月)/.exec(text);
  if (!hit) return {};
  const i = hit.index + 'スケジュール'.length;
  const end = text.indexOf('練習日時', i);
  const seg = ' ' + text.slice(i, end > i ? end : i + 1500).replace(/\s+/g, ' ').trim();
  const out = {};
  // 「11月 12月 吹奏楽団…」のように中身が空の月もあるので、月の見出しごとに区切ってから読む
  for (const part of seg.split(/\s(?=(?:1[0-2]|[1-9])月(?:\s|$))/)) {
    const m = /^\s*(1[0-2]|[1-9])月\s*(.*)$/.exec(part);
    if (m && m[2].trim()) out[m[1]] = m[2].trim();
  }
  return out;
}

function parseSns(html) {
  const re = /href="(https?:\/\/[^"]+)"/g;
  const out = { instagram: [], x: [], website: [] };
  let m;
  while ((m = re.exec(html))) {
    const u = m[1].replace(/&amp;/g, '&');
    if (COMMON_SNS.test(u)) continue;
    const ig = /instagram\.com\/([A-Za-z0-9._]+)/.exec(u);
    const x = /(?:twitter|x)\.com\/([A-Za-z0-9_]+)/.exec(u);
    if (ig && !['p', 'reel', 'explore'].includes(ig[1])) { if (!out.instagram.includes(ig[1])) out.instagram.push(ig[1]); continue; }
    if (x && !['intent', 'share', 'home'].includes(x[1])) { if (!out.x.includes(x[1])) out.x.push(x[1]); continue; }
  }
  return out;
}

async function build() {
  const index = await get(INDEX_URL);
  const re = /href="(https:\/\/www\.waseda\.jp\/inst\/athletic\/club\/([a-z0-9_-]+)\/)"[^>]*>([^<]+)</g;
  const clubs = new Map();
  let m;
  while ((m = re.exec(index))) {
    if (m[2] === 'fresher') continue;
    if (!clubs.has(m[1])) clubs.set(m[1], { slug: m[2], name: m[3].trim(), sourceUrl: m[1] });
  }
  const out = [];
  for (const club of clubs.values()) {
    try {
      const html = await get(club.sourceUrl);
      const text = htmlToText(html).replace(/\s+/g, ' ');
      out.push({ ...club, schedule: parseSchedule(text), sns: parseSns(html) });
    } catch (err) {
      out.push({ ...club, error: err.message });
    }
  }
  const data = { fetchedAt: new Date().toISOString().slice(0, 10), source: INDEX_URL, clubs: out };
  fs.writeFileSync(OUT_PATH, JSON.stringify(data, null, 2) + '\n');
  console.log(`${out.length}部を保存しました（スケジュールあり ${out.filter((c) => c.schedule && Object.keys(c.schedule).length).length}部・Instagramあり ${out.filter((c) => c.sns && c.sns.instagram.length).length}部）`);
}

/** 部名から organizations.js の団体を探す（「早稲田大学」を除いた名前の一致。男女に分かれた団体は両方） */
function matchOrgs(club, orgs) {
  const key = club.name.replace(/\s/g, '');
  return orgs.filter((o) => o.name.replace(/^早稲田大学/, '').replace(/[（(][^)）]*[)）]$/, '').replace(/\s/g, '') === key);
}

function compare() {
  const data = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'));
  const orgs = loadOrganizations();
  const handle = (u, re) => { const m = re.exec(u || ''); return m ? m[1].toLowerCase() : null; };
  for (const club of data.clubs) {
    const hits = matchOrgs(club, orgs);
    const ig = (club.sns && club.sns.instagram) || [];
    const x = (club.sns && club.sns.x) || [];
    if (!hits.length) { console.log(`未登録の部: ${club.name}｜IG ${ig.join(',') || '-'}｜X ${x.join(',') || '-'}｜${club.sourceUrl}`); continue; }
    for (const o of hits) {
      const oig = handle(o.instagramUrl, /instagram\.com\/([A-Za-z0-9._]+)/);
      const ox = handle(o.twitterUrl, /(?:twitter|x)\.com\/([A-Za-z0-9_]+)/);
      const igNote = !ig.length ? '' : !oig ? `IG未登録→${ig.join(',')}` : ig.map((h) => h.toLowerCase()).includes(oig) ? '' : `IG食い違い（団体 ${oig}／大学 ${ig.join(',')}）`;
      const xNote = !x.length ? '' : !ox ? `X未登録→${x.join(',')}` : x.map((h) => h.toLowerCase()).includes(ox) ? '' : `X食い違い（団体 ${ox}／大学 ${x.join(',')}）`;
      if (igNote || xNote) console.log(`${o.id} ${o.name}｜${[igNote, xNote].filter(Boolean).join('｜')}｜${club.sourceUrl}`);
    }
  }
}

if (require.main === module) {
  (process.argv.includes('--compare') ? Promise.resolve(compare()) : build()).catch((err) => { console.error(err.message); process.exit(1); });
}

module.exports = { parseSchedule, parseSns, matchOrgs };
