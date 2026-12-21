#!/usr/bin/env node
/**
 * scripts/local-read-queue.js — PC の Chrome で読む情報源の一覧（2026-12-21 運営者承認）
 *
 * クラウドの作業環境から届かない情報源（sources.json で cloudAccessible:false・preferredReader:"local"）は、
 * 夜の CI（GitHub Actions）では変化を検知できるが、朝の更新では中身を読めない。そこで、毎朝の
 * Instagram 収集（運営者の PC の Chrome）のあとに、変化のあった情報源のページを Chrome で1ページずつ読み、
 * 候補を `Web収集_YYYYMMDD.txt` に書く（docs/AUTOMATION_RULES.md 2.5章）。
 *
 *   node scripts/local-read-queue.js [--hours 48] [--limit 15]
 *     夜の CI が直近 --hours 時間に変化を検知した local の情報源を、重要度（A→B→C）の順に --limit 件まで出す。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { ROOT } = require('./lib/event-data');

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : dflt; };

function queue({ now = Date.now(), hours = 48, limit = 15, sources } = {}) {
  const data = sources || JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'sources.json'), 'utf8')).sources;
  const since = now - hours * 3600 * 1000;
  const order = { A: 0, B: 1, C: 2 };
  return data
    .filter((s) => s.preferredReader === 'local' && s.lastChangedAt && Date.parse(s.lastChangedAt) >= since)
    .sort((a, b) => ((order[a.priority] ?? 9) - (order[b.priority] ?? 9)) || String(b.lastChangedAt).localeCompare(String(a.lastChangedAt)))
    .slice(0, limit);
}

if (require.main === module) {
  const q = queue({ hours: opt('--hours', 48), limit: opt('--limit', 15) });
  console.log(`# Chrome で読む情報源 ${q.length}件（夜の CI が変化を検知したもの。重要度順）`);
  for (const s of q) console.log(`${s.id}|${s.priority || '-'}|${s.name}|${s.url}|検知 ${String(s.lastChangedAt).slice(0, 16)}Z`);
  if (!q.length) console.log('# 今日は読むものがありません');
}

module.exports = { queue };
