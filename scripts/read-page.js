#!/usr/bin/env node
/**
 * scripts/read-page.js — 出典ページを本文テキストで読む（定期実行用）
 *
 * 定期実行では WebFetch が許可待ちで止まり、出典を読めないことがある（2026-12-13〜16 に実際に起きた）。
 * waseda.jp など、この環境から node で届くサイトはこのスクリプトで読む。届かないサイト（fetch failed）は
 * 追加も変更もしない（docs/AUTOMATION_RULES.md 3章）。
 *
 *   node scripts/read-page.js <URL> [探す語 …] [--len 600]
 *     探す語を省くと本文の先頭から --len 字（既定3000）を出す。探す語を渡すと、その語の前後を出す（各3か所まで）。
 *   node scripts/read-page.js --links <一覧ページのURL> [絞り込む語 …]
 *     一覧ページのリンク（URL｜リンクの文字）を出す。新しい告知を探すのに使う。
 */
'use strict';

const { htmlToText } = require('./verify-event-sources');

const args = process.argv.slice(2);
const lenIdx = args.indexOf('--len');
const len = lenIdx >= 0 ? Number(args.splice(lenIdx, 2)[1]) || 3000 : 3000;
const linksMode = args[0] === '--links';
if (linksMode) args.shift();
const [url, ...keys] = args;

async function main() {
  if (!/^https?:\/\//.test(url || '')) {
    console.error('使い方: node scripts/read-page.js <URL> [探す語 …] [--len 600] ／ node scripts/read-page.js --links <URL> [絞り込む語 …]');
    process.exit(2);
  }
  let res;
  try {
    res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (WasedaCalendar source check)' } });
  } catch (err) {
    console.error(`読めませんでした（${err.message}）。このサイトはこの環境から届きません。追加・変更はしないでください。`);
    process.exit(1);
  }
  const html = await res.text();
  if (!res.ok) console.error(`HTTP ${res.status}`);
  if (/Just a moment|cf-browser-verification|challenge-platform/.test(html)) {
    console.error('Cloudflare の確認画面で止められています。読めないので追加・変更はしないでください。');
    process.exit(1);
  }
  if (linksMode) {
    const re = /<a[^>]+href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/g;
    const seen = new Set();
    let m;
    while ((m = re.exec(html))) {
      const text = m[2].replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#[0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
      let href;
      try { href = new URL(m[1], url).href; } catch { continue; }
      if (!text || seen.has(href)) continue;
      if (keys.length && !keys.some((k) => text.includes(k))) continue;
      seen.add(href);
      console.log(`${href}｜${text.slice(0, 120)}`);
    }
    return;
  }
  const text = htmlToText(html).replace(/\s+/g, ' ');
  if (!keys.length) { console.log(text.slice(0, len)); return; }
  for (const k of keys) {
    let i = text.indexOf(k);
    if (i < 0) { console.log(`-- 「${k}」は見つかりません`); continue; }
    let n = 0;
    while (i >= 0 && n < 3) {
      console.log(`-- 「${k}」: ${text.slice(Math.max(0, i - 120), i + Math.min(len, 600))}`);
      i = text.indexOf(k, i + k.length);
      n += 1;
    }
  }
}

main().catch((err) => { console.error(err.message); process.exit(1); });
