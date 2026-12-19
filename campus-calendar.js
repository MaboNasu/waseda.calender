/* 学内カレンダー。既存イベント処理・SNS投稿キューから独立。 */
(function (root) {
  'use strict';
  const academic = typeof module !== 'undefined' && module.exports ? require('./academic-calendar.js') : root.WC_ACADEMIC;
  const libraries = typeof module !== 'undefined' && module.exports ? require('./facilities.js') : root.WC_FACILITIES;
  const includesDate = (date, from, to) => date >= from && date <= to;
  const parseDate = (date) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return null;
    const d = new Date(date + 'T00:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === date ? d : null;
  };
  const iso = (d) => d.toISOString().slice(0,10);
  const shift = (date, days) => { const d = parseDate(date); d.setUTCDate(d.getUTCDate() + days); return iso(d); };
  const todayJST = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const academicOn = (date) => academic.entries.filter(([from,to]) => includesDate(date,from,to));
  const libraryOn = (facility,date) => {
    if (libraries.closed.some(([from,to]) => includesDate(date,from,to))) return {status:'closed', text:'休館', source:libraries.winterPdf};
    const period = facility.periods.find(([from,to]) => includesDate(date,from,to));
    if (period) return {status:'scheduled', text:period[2], source:facility.id==='central' ? libraries.centralWinterPdf : libraries.winterPdf};
    if (includesDate(date,'2026-12-22','2027-01-05')) return {status:'closed', text:'休館・休室', source:libraries.winterPdf};
    const plan = libraries.annualPlans[facility.id];
    if (parseDate(date) && plan && includesDate(date,...libraries.annualRange)) {
      const day = parseDate(date).getUTCDay();
      const inRanges = ranges => (ranges || []).some(([from,to]) => includesDate(date,from,to));
      const result = (time) => time ? {status:'scheduled',text:time,source:facility.annual} : {status:'closed',text:'休館',source:facility.annual};
      if (inRanges(plan.closed) || (day===0 && !plan.sunday)) return result(null);
      if (inRanges(plan.unknown)) return {status:'unknown',text:'年間予定で未定',source:facility.annual};
      if (inRanges(plan.short)) return result(plan.shortTime || '10:00–17:00');
      if (inRanges(plan.breaks)) return result(day===0 || day===6 ? '10:00–17:00' : '9:00–20:00');
      return result(day===0 ? plan.sunday : day===6 ? plan.saturday : plan.weekdays);
    }
    return {status:'unknown', text:'日付別の予定は未収録', source:facility.annual || libraries.source};
  };
  const upcoming = (date) => academic.entries.filter(([from,to]) => to >= date && from <= academic.to).slice(0,8);
  const api = {parseDate,shift,todayJST,academicOn,libraryOn,upcoming};
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const doc = root.document;
  const $ = id => doc.getElementById(id);
  const create = (tag,text,cls) => {
    const el=doc.createElement(tag);
    if(text) el.textContent=text;
    if(cls) el.className=cls;
    return el;
  };
  const jp = (date) => new Intl.DateTimeFormat('ja-JP',{month:'long',day:'numeric',weekday:'short',timeZone:'UTC'}).format(parseDate(date));
  const span = (from,to) => from===to ? jp(from) : jp(from)+' 〜 '+jp(to);
  const link = (label,url) => { const a=create('a',label,'cc-source'); a.href=url; return a; };
  const input=$('cc-date'), filter=$('cc-campus');
  const initial = new URLSearchParams(root.location.search).get('date');
  input.value = parseDate(initial) ? initial : todayJST();
  function render() {
    const date=input.value;
    if (!parseDate(date)) return;
    $('cc-selected').textContent=date.slice(0,4)+'年'+jp(date);
    $('cc-academic-date').textContent=jp(date);
    const entries=$('cc-academic-list');
    entries.replaceChildren();
    if (!includesDate(date,academic.from,academic.to)) entries.append(create('p','この年度の大学暦は未収録です。公式サイトをご確認ください。','cc-muted'));
    else if (!academicOn(date).length) entries.append(create('p','大学暦に記載された特別日程はありません。授業の有無は所属先で確認してください。','cc-muted'));
    else academicOn(date).forEach(([from,to,title,kind]) => {
      const item=create('div',null,'cc-academic-item cc-'+kind);
      item.append(create('strong',title),create('span',span(from,to)));
      entries.append(item);
    });
    const agenda=$('cc-upcoming');
    agenda.replaceChildren();
    const future=upcoming(date);
    if (!future.length) agenda.append(create('p','収録年度の今後の日程はありません。','cc-muted'));
    future.forEach(([from,to,title,kind]) => {
      const item=create('div',null,'cc-agenda-item cc-'+kind);
      item.append(create('span',span(from,to)),create('strong',title));
      agenda.append(item);
    });
    const list=$('cc-libraries');
    list.replaceChildren();
    libraries.facilities.filter(f=> !filter.value || f.campus===filter.value).forEach(f => {
      const status=libraryOn(f,date);
      const item=create('article',null,'cc-library');
      const heading=create('div',null,'cc-library-heading');
      heading.append(create('h3',f.name),create('span',f.campus+'キャンパス','cc-muted'));
      const info=create('div',null,'cc-library-info');
      info.append(create('span',status.text,'cc-status cc-status-'+status.status));
      info.append(link('公式日程を見る',status.source));
      const ordinary=create('p','通常時間：'+f.normal,'cc-muted');
      item.append(heading,info,ordinary);
      list.append(item);
    });
    $('cc-prev').disabled=date<='1900-01-01';
    $('cc-next').disabled=date>='2099-12-31';
    const url=new URL(root.location.href);
    url.searchParams.set('date',date);
    root.history.replaceState(null,'',url);
  }
  input.addEventListener('change',render);
  filter.addEventListener('change',render);
  $('cc-prev').addEventListener('click',()=>{if(parseDate(input.value)){input.value=shift(input.value,-1);render();}});
  $('cc-next').addEventListener('click',()=>{if(parseDate(input.value)){input.value=shift(input.value,1);render();}});
  $('cc-today').addEventListener('click',()=>{input.value=todayJST();render();});
  render();
})(typeof window !== 'undefined' ? window : globalThis);
