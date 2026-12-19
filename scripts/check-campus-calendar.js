'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const academic = require('../academic-calendar.js');
const library = require('../facilities.js');
const core = require('../campus-calendar.js');
const services = require('../campus-services.js');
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
// Every coop date has an explicit legend mapping; no weekday extrapolation.
const sf=id=>services.facilities.find(f=>f.id===id);
assert.equal(new Set(services.facilities.map(f=>f.id)).size,35);
const coop=services.facilities.filter(f=>f.category==='coop');
assert.equal(coop.length,27);
for(const f of coop) {
  for(const [month,plan] of Object.entries(f.months)) {
    assert.equal(plan.days.length,31);
    assert(plan.days.split('').every(d=>Number(d)<plan.times.length));
    for(let d=month+'-01'; d.slice(0,7)===month; d=core.shift(d,1)) {
      const status=core.serviceOn(f,d);
      assert.notEqual(status.status,'unknown',f.id+' '+d);
      assert(status.source.endsWith(month.replace('-','')+'.html'));
    }
  }
  assert.equal(core.serviceOn(f,'2027-02-01').status,'unknown');
}
for(const [id,date,time] of [
  ['coop-1','2026-12-21','10:30–14:00'],['coop-1','2026-12-22','休業'],['coop-2','2026-12-07','11:30–14:00'],
  ['coop-2','2027-01-27','10:30–16:00'],['coop-2','2027-01-28','10:30–18:00'],
  ['coop-6','2026-12-22','8:40–17:30'],['coop-16','2027-01-27','11:30–13:30'],['coop-25','2027-01-27','11:00–14:00'],
  ['training','2026-12-19','10:00–21:00'],['training','2026-12-20','閉室'],['training','2026-12-21','10:00–21:00'],
  ['training','2026-12-22','12:00–19:00'],['training','2026-12-25','12:00–19:00'],['training','2026-12-29','閉室'],
  ['training','2027-01-05','閉室'],['training','2027-01-06','10:00–21:00'],['training','2027-01-11','12:00–19:00'],
  ['training','2026-04-29','10:00–21:00'],['training','2026-05-02','12:00–19:00'],['training','2026-08-07','閉室'],
  ['hall','2026-12-20','休館'],['hall','2026-12-25','8:00–22:00'],['hall','2026-12-29','休館'],['hall','2027-01-06','8:00–22:00'],
  ['history','2026-12-20','10:00–17:00'],['history','2026-12-21','休館'],['history','2027-01-13','休館'],['history','2027-01-14','10:00–17:00'],
  ['sports-museum','2026-12-03','10:00–17:00'],['sports-museum','2026-12-07','休館'],['sports-museum','2026-12-11','10:00–17:00'],
  ['wihl','2027-01-13','休館'],['wihl','2027-01-14','10:00–17:00'],
  ['enpaku','2026-12-25','休館'],['enpaku','2027-01-06','休館'],['enpaku','2027-01-07','図書室 10:00–17:00'],['enpaku','2026-12-01','図書室 10:00–19:00'],['enpaku','2027-01-11','休館'],['enpaku','2027-01-22','図書室 10:00–19:00'],
  ['aizu','2026-12-21','10:00–17:00'],['aizu','2026-12-22','休館'],['aizu','2027-01-08','休館'],['aizu','2027-01-09','10:00–17:00'],
  ['pc-west','2026-12-19','1〜7限 利用可'],['pc-west','2026-12-26','1〜7限 利用不可'],['pc-west','2026-12-27','1〜7限 利用不可'],['pc-west','2026-12-23','1〜7限 一般利用不可'],['pc-west','2027-01-06','1〜7限 利用可能な部屋あり'],['pc-west','2027-02-01','日付別の予定は未収録'],
]) assert.equal(core.serviceOn(sf(id),date).text,time,id+' '+date);
assert.equal(core.serviceOn(sf('enpaku'),'2026-12-01').detail,'閲覧室 10:00–17:00');
assert.equal(core.serviceOn(sf('enpaku'),'2026-12-05').detail,'閲覧室 閉室');
assert.equal(core.serviceOn(sf('enpaku'),'2027-01-07').detail,'閲覧室 10:00–17:00');
assert.equal(core.serviceOn(sf('enpaku'),'2027-01-10').detail,'閲覧室 閉室');
assert.equal(core.serviceOn(sf('pc-west'),'2026-12-26').source,'https://waseda10.classview.jp/clv/cv.php?c=&t=1798210800');
for(let d='2026-12-22';d<='2027-01-05';d=core.shift(d,1)) assert.equal(core.serviceOn(sf('pc-west'),d).status,'closed');
assert.equal(services.facilities.filter(f=>f.category==='pc').length,1);
assert.equal(core.knownOn(services.facilities,'2026-12-24',core.serviceOn).length,35);
assert.equal(core.knownOn(services.facilities,'2027-02-01',core.serviceOn).length,2);
assert.equal(core.knownOn(services.facilities,'2027-04-01',core.serviceOn).length,0);
assert.equal(core.knownOn(library.facilities,'2027-01-06',core.libraryOn).length,4);
assert.equal(core.knownOn(library.facilities,'2027-01-06',core.libraryOn,f=>f.campus==='西早稲田').length,0);
assert.equal(core.serviceOn(sf('hall'),'2027-02-03').text,'開館予定');
assert.equal(core.serviceOn(sf('training'),'2027-04-01').status,'unknown');
assert.equal(core.serviceOn(sf('history'),'2027-02-01').status,'unknown');
assert.equal(core.serviceOn(sf('hall'),'2026-02-30').status,'unknown');
const html=fs.readFileSync(path.join(root,'campus-calendar.html'),'utf8');
for(const id of ['cc-date','cc-campus','cc-prev','cc-next','cc-today','cc-selected','cc-academic-list','cc-academic-date','cc-upcoming','cc-libraries','cc-category','cc-service-campus','cc-services','cc-service-count']) assert(html.includes('id="'+id+'"'),id);
assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('href="campus-calendar.html"'));
assert(fs.readFileSync(path.join(root,'scripts/generate-sitemap.js'),'utf8').includes('/campus-calendar.html'));
assert(!fs.readFileSync(path.join(root,'campus-calendar.js'),'utf8').includes('EVENTS'));
console.log('学内カレンダー：日付・年度境界、主要6館・追加35施設の予定、短縮営業、未収録日、導線 OK');
