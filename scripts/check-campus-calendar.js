'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const academic = require('../academic-calendar.js');
const library = require('../facilities.js');
const core = require('../campus-calendar.js');
const root = path.resolve(__dirname,'..');
assert.equal(core.parseDate('2026-02-30'),null);
assert.equal(core.parseDate('2027-01-04').toISOString(),'2027-01-04T00:00:00.000Z');
assert.equal(core.shift('2026-12-31',1),'2027-01-01');
assert.equal(core.shift('2027-01-01',-1),'2026-12-31');
for (const [from,to,title] of academic.entries) {
  assert(core.parseDate(from) && core.parseDate(to) && from <= to && from >= academic.from && to <= academic.to && title);
}
assert(core.academicOn('2026-12-22').some(x=>x[2]==='冬季休業'));
assert(core.academicOn('2027-01-05').some(x=>x[2]==='冬季休業'));
assert(!core.academicOn('2027-01-06').some(x=>x[2]==='冬季休業'));
assert.equal(core.academicOn('2026-12-25').length,2);
assert(core.academicOn('2027-03-26').some(x=>x[2]==='卒業式・学位授与式'));
assert.equal(core.academicOn('2027-04-01').length,0);
assert.equal(new Set(library.facilities.map(f=>f.id)).size,6);
const expected = {
 central:['9:00–20:00','9:00–20:00','10:00–17:00'],
 takata:['9:00–19:30','9:00–19:30','休館・休室'],
 toyama:['9:00–19:20','9:00–17:00','休館・休室'],
 science:['9:00–20:00','9:00–20:00','休館・休室'],
 'science-reading':['9:00–18:00','9:00–18:00','休館・休室'],
 tokorozawa:['9:00–18:00','9:00–18:00','休館・休室']
};
for (const f of library.facilities) {
  for(const [from,to,time] of f.periods) {
    assert(core.parseDate(from) && core.parseDate(to) && from<=to && /^\d{1,2}:\d{2}–\d{1,2}:\d{2}$/.test(time));
    assert(from>='2026-12-22' && to<='2027-01-05');
  }
  assert.deepEqual(['2026-12-22','2026-12-24','2026-12-25'].map(d=>core.libraryOn(f,d).text),expected[f.id]);
  for(let d='2026-12-22';d<='2027-01-05';d=core.shift(d,1)) {
    const status=core.libraryOn(f,d);
    assert.notEqual(status.status,'unknown');
    assert(status.source.startsWith('https://www.waseda.jp/library/'));
    if(d>='2026-12-28' && d<='2027-01-03') assert.equal(status.status,'closed');
  }
  assert.equal(core.libraryOn(f,'2026-12-21').status,f.annual?'scheduled':'unknown');
  assert.equal(core.libraryOn(f,'2027-01-06').status,f.annual?'scheduled':'unknown');
  assert.equal(core.libraryOn(f,'2027-04-01').status,'unknown');
  assert.equal(core.libraryOn(f,'2027-01-04').status,f.id==='central'?'scheduled':'closed');
}
const byId=id=>library.facilities.find(f=>f.id===id);
for(const [id,date,expected] of [
  ['central','2026-09-20','10:00–17:00'],['central','2026-09-21','休館'],
  ['central','2026-11-07','10:00–17:00'],['central','2027-01-11','10:00–17:00'],
  ['central','2027-03-27','10:00–17:00'],['central','2027-03-29','9:00–20:00'],
  ['takata','2027-02-03','年間予定で未定'],['takata','2027-02-11','休館'],
  ['toyama','2027-02-12','休館'],['toyama','2027-02-24','9:00–19:20'],
  ['tokorozawa','2027-02-23','休館'],['tokorozawa','2027-03-29','9:00–18:00'],
]) assert.equal(core.libraryOn(byId(id),date).text,expected,id+' '+date);
const html=fs.readFileSync(path.join(root,'campus-calendar.html'),'utf8');
for(const id of ['cc-date','cc-campus','cc-prev','cc-next','cc-today','cc-selected','cc-academic-list','cc-academic-date','cc-upcoming','cc-libraries']) assert(html.includes('id="'+id+'"'),id);
assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('href="campus-calendar.html"'));
assert(fs.readFileSync(path.join(root,'scripts/generate-sitemap.js'),'utf8').includes('/campus-calendar.html'));
assert(!fs.readFileSync(path.join(root,'campus-calendar.js'),'utf8').includes('EVENTS'));
console.log('学内カレンダー：日付・年度境界、主要6館の冬季例外、未収録日、導線 OK');
