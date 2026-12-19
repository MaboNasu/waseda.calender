/* 学内カレンダー。既存イベント処理・SNS投稿キューから独立。 */
(function (root) {
  'use strict';
  const academic = typeof module !== 'undefined' && module.exports ? require('./academic-calendar.js') : root.WC_ACADEMIC;
  const libraries = typeof module !== 'undefined' && module.exports ? require('./facilities.js') : root.WC_FACILITIES;
  const services = typeof module !== 'undefined' && module.exports ? require('./campus-services.js') : root.WC_CAMPUS_SERVICES;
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
  const serviceOn = (f,date) => {
    const unknown = (source=f.otherSource || f.source) => ({status:'unknown',text:'日付別の予定は未収録',source});
    const result = (status,text,source=f.source) => ({status,text,source});
    const inRanges = (ranges=[]) => ranges.some(([from,to]) => includesDate(date,from,to));
    if (!parseDate(date)) return unknown();
    if (f.months) {
      const month=date.slice(0,7), plan=f.months[month];
      if (!plan) return unknown();
      const value=plan.times[Number(plan.days[Number(date.slice(8))-1])];
      const source='https://www.wcoop.ne.jp/schedule/schedule_'+month.replace('-','')+'.html';
      if(!value) return unknown(source);
      return result(value.startsWith('休業')?'closed':'scheduled',value,source);
    }
    if (f.category==='sport' || f.category==='hall') {
      if (!includesDate(date,...services.annualRange)) return unknown();
      if (inRanges(services.hallClosed)) return result('closed',f.category==='sport'?'閉室':'休館');
      if (f.category==='sport') return result('scheduled',parseDate(date).getUTCDay()===0 || inRanges(services.trainingShort)?'12:00–19:00':'10:00–21:00');
      if (includesDate(date,'2026-12-22','2027-01-05')) return result('scheduled','8:00–22:00',services.winterHours);
      // 休館日は年間表で確認。長期休業時の時間は別途告知される。
      if (inRanges([['2026-07-30','2026-09-20'],['2027-02-03','2027-03-31']])) return result('scheduled','開館予定',f.source);
      return result('scheduled','8:00–22:00',services.hallHours);
    }
    if (f.category==='culture') {
      if (inRanges(f.closed) || (f.closedDays || []).includes(date)) return result('closed','休館');
      if (f.range && includesDate(date,...f.range)) {
        if (f.id==='enpaku') {
          const day=parseDate(date).getUTCDay();
          return {...result('scheduled',day===2 || day===5?'図書室 10:00–19:00':'図書室 10:00–17:00'),detail:inRanges(f.readingDays)?'閲覧室 10:00–17:00':'閲覧室 閉室'};
        }
        return result('scheduled',f.normal);
      }
      return unknown();
    }
    if (f.category==='pc') {
      // 西早稲田の公式日付ナビゲーションは JST 0:00 の Unix 秒。
      // 取得できた日の公開予定のみを掲載し、それ以外は公式の選択日へ案内。
      const source=f.id==='pc-west'?'https://waseda10.classview.jp/clv/cv.php?c=&t='+Date.parse(date+'T00:00:00+09:00')/1000:f.source;
      const snap=f.snapshots && f.snapshots[date];
      if (inRanges(f.closedRanges)) return result('closed','1〜7限 利用不可',source);
      if (!snap) return unknown(source);
      const anyOpen=snap.some(row=>row.includes('2'));
      const detail=snap.map((row,i)=>String.fromCharCode(65+i)+'：'+row.split('').map((x,j)=>x==='2'?j+1:null).filter(x=>x!==null).join('・')+(row.includes('2')?'限':'利用不可')).join(' / ');
      const allOpen=snap.every(row=>row==='2222222');
      return {...result(anyOpen?'scheduled':'closed',allOpen?'1〜7限 利用可':anyOpen?'1〜7限 利用可能な部屋あり':'1〜7限 一般利用不可',source),
        detail:allOpen?'A〜G 全室で利用可':anyOpen?detail:'D・Eの1〜2限は専有予定。他の枠は利用不可。'};
    }
    return unknown();
  };
  const upcoming = (date) => academic.entries.filter(([from,to]) => to >= date && from <= academic.to).slice(0,8);
  // 未確認の状態は内部で区別し、画面に掲載しない。
  const knownOn = (facilities,date,statusOn,filter=()=>true) => facilities.filter(filter)
    .map(f=>({facility:f,status:statusOn(f,date)})).filter(x=>x.status.status!=='unknown');
  const api = {parseDate,shift,todayJST,academicOn,libraryOn,serviceOn,upcoming,knownOn};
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
  const input=$('cc-date'), filter=$('cc-campus'), serviceFilter=$('cc-service-campus'), category=$('cc-category');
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
    const visibleLibraries=knownOn(libraries.facilities,date,libraryOn,f=> !filter.value || f.campus===filter.value);
    if (!visibleLibraries.length) list.append(create('p','掲載日程はありません。','cc-muted'));
    visibleLibraries.forEach(({facility:f,status}) => {
      const item=create('article',null,'cc-library');
      const heading=create('div',null,'cc-library-heading');
      heading.append(create('h3',f.name),create('span',f.campus+'キャンパス','cc-muted'));
      const info=create('div',null,'cc-library-info');
      info.append(create('span',status.text,'cc-status cc-status-'+status.status));
      info.append(link('公式日程を見る',status.source));
      item.append(heading,info);
      list.append(item);
    });
    const serviceList=$('cc-services');
    serviceList.replaceChildren();
    const categories={coop:'生協・学食',sport:'トレーニングセンター',hall:'学生会館',culture:'文化施設',pc:'PCルーム'};
    const visible=knownOn(services.facilities,date,serviceOn,f=>(!serviceFilter.value||f.campus===serviceFilter.value)&&(!category.value||f.category===category.value));
    $('cc-service-count').textContent=visible.length+'件';
    if (!visible.length) serviceList.append(create('p','掲載日程はありません。','cc-muted'));
    for(const {facility:f,status} of visible) {
      const item=create('article',null,'cc-service');
      item.dataset.facility=f.id;
      const heading=create('div',null,'cc-library-heading');
      heading.append(create('h3',f.name),create('span',f.campus+'キャンパス'+(!category.value?' · '+categories[f.category]:''),'cc-muted'));
      const info=create('div',null,'cc-library-info');
      info.append(create('span',status.text,'cc-status cc-status-'+status.status),link('公式日程を見る',status.source));
      item.append(heading,info);
      if(status.detail) item.append(create('p',status.detail,'cc-muted'));
      if(f.note) item.append(create('p',f.note,'cc-muted'));
      serviceList.append(item);
    }
    $('cc-prev').disabled=date<='1900-01-01';
    $('cc-next').disabled=date>='2099-12-31';
    const url=new URL(root.location.href);
    url.searchParams.set('date',date);
    root.history.replaceState(null,'',url);
  }
  input.addEventListener('change',render);
  filter.addEventListener('change',render);
  serviceFilter.addEventListener('change',render);
  category.addEventListener('change',render);
  $('cc-prev').addEventListener('click',()=>{if(parseDate(input.value)){input.value=shift(input.value,-1);render();}});
  $('cc-next').addEventListener('click',()=>{if(parseDate(input.value)){input.value=shift(input.value,1);render();}});
  $('cc-today').addEventListener('click',()=>{input.value=todayJST();render();});
  render();
})(typeof window !== 'undefined' ? window : globalThis);
