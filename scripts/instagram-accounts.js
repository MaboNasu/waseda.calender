#!/usr/bin/env node
/**
 * scripts/instagram-accounts.js — Instagram アカウントと主催団体の対応表
 *
 * 対応の決め方（docs/AUTOMATION_RULES.md 3章）：
 *   1. organizations.js の instagramUrl（公認団体一覧・掲載申請・運営者の承認で登録したもの）
 *   2. scripts/instagram-accounts.json（団体一覧にない大学の機関などのアカウント。運営者の承認済みだけ）
 * どちらにもないアカウントの投稿は、主催を推測で決めずに「対応の候補」に積む（scripts/instagram-account-proposals.json）。
 * 候補は週次確認の6章に並び、運営者が OK したものだけ weekly-report.js apply で対応表に入る。
 *
 *   node scripts/instagram-accounts.js lookup <アカウントID>
 *   node scripts/instagram-accounts.js propose <アカウントID> <団体ID か -> <団体名・主催名> <根拠の投稿URL> [取り込み待ちの候補行 ...]
 *   node scripts/instagram-accounts.js list            # 未決定の候補
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { ROOT, loadOrganizations, todayJst } = require('./lib/event-data');

const ACCOUNTS_PATH = path.join(ROOT, 'scripts', 'instagram-accounts.json');
const PROPOSALS_PATH = path.join(ROOT, 'scripts', 'instagram-account-proposals.json');
const ORGS_PATH = path.join(ROOT, 'organizations.js');

function handleOf(url) {
  const m = /instagram\.com\/([A-Za-z0-9._]+)/.exec(String(url || ''));
  if (m && !['p', 'reel', 'explore', 'stories'].includes(m[1])) return m[1].toLowerCase();
  return /^[A-Za-z0-9._]+$/.test(String(url || '')) ? String(url).toLowerCase() : null;
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function loadAccounts() { return readJson(ACCOUNTS_PATH, { accounts: {} }); }
function loadProposals() { return readJson(PROPOSALS_PATH, { proposals: [] }); }

/** アカウントの持ち主。{ orgId, organizer, source } か null */
function accountOwner(account, orgs = loadOrganizations(), accounts = loadAccounts()) {
  const h = handleOf(account);
  if (!h) return null;
  const org = orgs.find((o) => handleOf(o.instagramUrl) === h);
  if (org) return { orgId: org.id, organizer: org.name, source: 'organizations.js' };
  const a = accounts.accounts[h];
  if (a && a.organizer) return { orgId: a.orgId || null, organizer: a.organizer, source: 'instagram-accounts.json' };
  return null;
}

function propose(account, orgId, name, postUrl, lines = []) {
  const h = handleOf(account);
  if (!h) throw new Error(`アカウントIDが読めません: ${account}`);
  if (accountOwner(h)) { console.log(`@${h} はすでに対応表にあります`); return; }
  const data = loadProposals();
  let p = data.proposals.find((x) => x.account === h && !x.decision);
  if (!p) {
    p = { account: h, orgId: orgId && orgId !== '-' ? orgId : null, name, postUrl, proposedAt: todayJst(), pendingLines: [] };
    data.proposals.push(p);
  }
  for (const l of lines) if (l && !p.pendingLines.includes(l)) p.pendingLines.push(l);
  fs.writeFileSync(PROPOSALS_PATH, JSON.stringify(data, null, 2) + '\n');
  console.log(`対応の候補に入れました: @${h} → ${p.orgId || '-'} ${p.name}（取り込み待ち ${p.pendingLines.length}行）`);
}

/** organizations.js の該当団体の instagramUrl を空欄のときだけ埋める */
function setOrgInstagram(orgId, h) {
  const src = fs.readFileSync(ORGS_PATH, 'utf8');
  const i = src.indexOf(`id: "${orgId}"`);
  if (i < 0) return `団体 ${orgId} が organizations.js にない`;
  const j = src.indexOf('\n  }', i);
  const block = src.slice(i, j);
  if (!/instagramUrl: ""/.test(block)) return `団体 ${orgId} にはすでに instagramUrl がある（上書きしない）`;
  fs.writeFileSync(ORGS_PATH, src.slice(0, i) + block.replace('instagramUrl: ""', `instagramUrl: "https://www.instagram.com/${h}/"`) + src.slice(j));
  return null;
}

/** 週次確認6章の OK / NG を反映する。戻り値は取り込み直す候補行 */
function decide(account, decision, today = todayJst()) {
  const h = handleOf(account);
  const data = loadProposals();
  const p = data.proposals.find((x) => x.account === h && !x.decision);
  if (!p) return { ok: false, message: `@${h} の未決定の候補がない`, lines: [] };
  p.decision = decision;
  p.decidedAt = today;
  let message = '';
  if (decision === 'OK') {
    if (p.orgId) {
      const err = setOrgInstagram(p.orgId, h);
      if (err) { p.decision = null; delete p.decidedAt; fs.writeFileSync(PROPOSALS_PATH, JSON.stringify(data, null, 2) + '\n'); return { ok: false, message: err, lines: [] }; }
      message = `@${h} → ${p.orgId} ${p.name}（organizations.js の instagramUrl に登録）`;
    } else {
      const acc = loadAccounts();
      acc.accounts[h] = { organizer: p.name, approvedAt: today };
      fs.writeFileSync(ACCOUNTS_PATH, JSON.stringify(acc, null, 2) + '\n');
      message = `@${h} → ${p.name}（instagram-accounts.json に登録）`;
    }
  } else {
    message = `@${h} は対応づけない（${p.name}）`;
  }
  fs.writeFileSync(PROPOSALS_PATH, JSON.stringify(data, null, 2) + '\n');
  return { ok: true, message, lines: decision === 'OK' ? p.pendingLines : [] };
}

function undecided() { return loadProposals().proposals.filter((p) => !p.decision); }

module.exports = { handleOf, loadAccounts, loadProposals, accountOwner, propose, decide, undecided, ACCOUNTS_PATH, PROPOSALS_PATH };

if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (cmd === 'lookup') console.log(JSON.stringify(accountOwner(rest[0])));
    else if (cmd === 'propose') propose(rest[0], rest[1], rest[2], rest[3], rest.slice(4));
    else if (cmd === 'list') undecided().forEach((p) => console.log(`@${p.account}|${p.orgId || '-'}|${p.name}|${p.postUrl}|取り込み待ち${p.pendingLines.length}行`));
    else { console.error('使い方: node scripts/instagram-accounts.js lookup|propose|list ...'); process.exit(2); }
  } catch (err) { console.error(err.message); process.exit(2); }
}
