#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs'),path = require('node:path'),vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const box = {};vm.createContext(box);
const data=fs.readFileSync(path.join(root,'events.js'),'utf8');
vm.runInContext(data+'\nvar __SEO_EVENTS__=EVENTS;',box);
const events=box.__SEO_EVENTS__;
const html=id=>fs.readFileSync(path.join(root,'event',id+'.html'),'utf8');
const title=id=>{const m=html(id).match(/<title id="event-page-title">([^<]+)<\/title>/);assert.ok(m,'missing title for '+id);return m[1];};
const byId=new Map(events.map(e=>[e.id,e]));
const target=byId.get('evt-304');assert.ok(target&&target.isPublished);
assert.ok(title(target.id).includes(target.organizer),'SEO title should name organizer');
assert.ok(title(target.id).includes('2026年12月26日'),'SEO title should include verified event date');
for(const e of events.filter(e=>e.scope==='schedule'&&e.isPublished)) {
  assert.ok(title(e.id).includes(e.date.replace(/^(\d{4})-(\d{2})-(\d{2})$/,(_,y,m,d)=>Number(y)+'年'+Number(m)+'月'+Number(d)+'日')),'schedule title missing date: '+e.id);
}
const ordinary=events.find(e=>e.isPublished&&e.scope!=='schedule'&&e.id==='evt-488');
if(ordinary)assert.equal(title(ordinary.id),ordinary.title+' – Waseda Calendar','non-pilot title changed');
console.log('SEO pilot title tests passed');
