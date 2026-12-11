#!/usr/bin/env node
/** Builds a non-JavaScript, source-backed results preview (no editorial changes). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..');
const box = {}; vm.createContext(box);
const source = fs.readFileSync(path.join(root,'events.js'),'utf8')
  + '\n' + fs.readFileSync(path.join(root,'results.js'),'utf8')
  + '\nvar __RESULT_PREVIEW_ENTRIES__ = wcResultEntries(EVENTS);';
vm.runInContext(source,box);
const escapeHtml = val => String(val == null ? '' : val)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  .replace(/"/g,'&quot;').replace(/'/g,'&#039;');
const jstToday = new Date(Date.now() + 9*3600000).toISOString().slice(0,10);
const rows = box.__RESULT_PREVIEW_ENTRIES__
  .filter(row => row.ev.date <= jstToday).slice(0,12);
const cards = rows.map(({ev}) =>
  `<article class="results-item"><div class="results-item-meta"><time datetime="${escapeHtml(ev.date)}">${escapeHtml(ev.date)}</time><span class="results-item-org">${escapeHtml(ev.organizer)}</span></div><h4 class="results-item-title"><a href="/event/${encodeURIComponent(ev.id)}.html">${escapeHtml(ev.title)}</a></h4></article>`
).join('\n');
const preview = rows.length ? `
        <section class="results-month" aria-label="確認済みの最近の試合・大会結果">
          <h3 class="results-month-heading">最近の結果</h3>
          <div class="results-month-items">${cards}</div>
        </section>
        ` : '<p>出典確認済みの結果はまだありません。</p>';
const file=path.join(root,'results.html'),html=fs.readFileSync(file,'utf8');
const start='<!-- results-preview-generated:start -->',end='<!-- results-preview-generated:end -->';
const i=html.indexOf(start),j=html.indexOf(end);
if(i<0||j<=i||html.lastIndexOf(start)!==i||html.lastIndexOf(end)!==j) throw Error('results preview markers missing');
const next=html.slice(0,i+start.length)+preview+html.slice(j);
if(next!==html)fs.writeFileSync(file,next,'utf8');
console.log('Results preview generated: '+rows.length+' events');
