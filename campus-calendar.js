/* 学内カレンダー。既存イベント処理・SNS投稿キューから独立。
   2026-12-23 画面を作り直し（Claude×GPT の統合案）。判定（libraryOn/serviceOn/academicOn）は従来のまま。 */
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
  root.WC_CAMPUS_CALENDAR = api; // トップページの学事日程の欄（campus-home.js）と共用
  const doc = root.document;
  if (!doc || !doc.getElementById('cc-strip')) return; // 学内カレンダーのページ以外では画面を作らない
  const $ = id => doc.getElementById(id);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const WD = ['日','月','火','水','木','金','土'];
  const jp = d => { const x=parseDate(d); return (x.getUTCMonth()+1)+'月'+x.getUTCDate()+'日('+WD[x.getUTCDay()]+')'; };
  const md = d => { const x=parseDate(d); return (x.getUTCMonth()+1)+'/'+x.getUTCDate(); };
  const span = (a,b) => a===b ? md(a) : md(a)+'〜'+md(b);
  const CAMPUS = ['早稲田','戸山','西早稲田','所沢'];
  const CATS = {library:'図書館',coop:'生協・学食',hall:'学生会館',sport:'トレーニングセンター',culture:'文化施設',pc:'PCルーム'};
  const ORDER = Object.keys(CATS);
  const all = [...libraries.facilities.map(f=>({...f,category:'library'})), ...services.facilities];
  const statusOf = (f,d) => f.category==='library' ? libraryOn(f,d) : serviceOn(f,d);
  const today = todayJST();
  const initial = new URLSearchParams(root.location.search).get('date');
  const st = {date: parseDate(initial) ? initial : today, campus:'', cat:'', q:'', view:''};
  const nowMin = () => { const [h,m] = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).split(':'); return (+h%24)*60 + +m; };
  // 今日を表示しているときだけ、公表時間と現在時刻から「いま開いている／このあと開く／終了」を判定する
  const hours = text => { const m=/(\d{1,2}):(\d{2})[–-](\d{1,2}):(\d{2})/.exec(text||''); return m ? {from:+m[1]*60+ +m[2], to:+m[3]*60+ +m[4], end:m[3]+':'+m[4]} : null; };
  const phase = s => {
    if (s.status!=='scheduled') return 'closed';
    const h = st.date===today && hours(s.text);
    if (!h) return 'open';
    const n = nowMin();
    return n<h.from ? 'before' : n>=h.to ? 'after' : 'open';
  };
  const liveNote = (s,p) => {
    const h = st.date===today && s.status==='scheduled' && hours(s.text);
    if (!h) return '';
    if (p==='before') return '<span class="ccp-live off">開館・開店前</span>';
    if (p==='after') return '<span class="ccp-live off">本日は終了</span>';
    return h.to-nowMin()<=60 ? '<span class="ccp-live soon">まもなく終了（'+esc(h.end)+'まで）</span>' : '<span class="ccp-live">いま開いています</span>';
  };
  function strip() {
    const start = shift(today,-1); let h='';
    for (let i=0;i<15;i++) {
      const d=shift(start,i), x=parseDate(d), w=x.getUTCDay();
      h += '<button type="button" class="ccp-day'+(w===0?' sun':w===6?' sat':'')+'" data-d="'+d+'" aria-pressed="'+(d===st.date)+'" aria-label="'+jp(d)+(d===today?'（今日）':'')+'を表示"><small>'+(d===today?'今日':(x.getUTCMonth()+1)+'月')+'</small><b>'+x.getUTCDate()+'</b><small>'+WD[w]+'</small></button>';
    }
    $('cc-strip').innerHTML = h;
    const cur = $('cc-strip').querySelector('[aria-pressed="true"]');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({block:'nearest',inline:'center'});
  }
  const row = (x) => {
    const {f,s,p} = x;
    const detail = [s.detail, f.note].filter(Boolean).join(' / ');
    return '<article class="cc-service" data-facility="'+esc(f.id)+'"><h5>'+esc(f.name)+'</h5><p class="ccp-meta">'+esc(f.campus)+'キャンパス・'+esc(CATS[f.category])+'　<a href="'+esc(s.source)+'">公式の日程</a></p>'
      +(detail?'<p class="ccp-detail">'+esc(detail)+'</p>':'')
      +'<div class="ccp-pill"><span class="cc-status cc-status-'+esc(s.status)+'">'+esc(s.text)+'</span>'+liveNote(s,p)+'</div></article>';
  };
  function render() {
    const d = st.date, isToday = d===today;
    $('cc-date').value = d;
    $('cc-selected').textContent = (isToday?'今日 ':'')+d.slice(0,4)+'年'+jp(d);
    if (isToday) { const n=nowMin(); $('cc-clock').textContent='日本時間 '+String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')+' 現在の判定'; }
    else $('cc-clock').textContent='公表された予定';
    const ac = academicOn(d);
    $('cc-academic-list').innerHTML = !includesDate(d,academic.from,academic.to)
      ? '<span class="ccp-chip none">この日の大学暦は未収録です</span>'
      : ac.length ? ac.map(([a,b,t,k])=>'<span class="ccp-chip cc-academic-item '+esc(k)+'">'+esc(t)+'<span>'+span(a,b)+'</span></span>').join('')
      : '<span class="ccp-chip none">大学暦の特別日程はありません（授業の有無は所属先で確認）</span>';
    const up = upcoming(d);
    $('cc-upcoming').innerHTML = up.length ? up.map(([a,b,t,k])=>'<div class="cc-agenda-item cc-'+esc(k)+'"><span>'+span(a,b)+'</span><strong>'+esc(t)+'</strong></div>').join('') : '<p class="ccp-note">収録年度の今後の日程はありません。</p>';
    // キャンパス・種類のボタンは、その日に予定がある施設があるものだけ出す（押しても何も出ないボタンを置かない）
    const known = all.map(f=>({f,s:statusOf(f,d)})).filter(x=>x.s.status!=='unknown');
    const cnt = (key,val) => known.filter(x=>(!val||x.f[key]===val) && (key!=='campus'||!st.cat||x.f.category===st.cat) && (key!=='category'||!st.campus||x.f.campus===st.campus)).length;
    const campusOpts = [['','すべて'],...CAMPUS.map(c=>[c,c])].filter(([v])=>!v||cnt('campus',v)||st.campus===v);
    const catOpts = [['','すべて'],...Object.entries(CATS)].filter(([v])=>!v||cnt('category',v)||st.cat===v);
    $('cc-campus').innerHTML = campusOpts.map(([v,l])=>'<button type="button" data-campus="'+v+'" aria-pressed="'+(st.campus===v)+'">'+l+'<span>'+cnt('campus',v)+'</span></button>').join('');
    $('cc-category').innerHTML = catOpts.map(([v,l])=>'<button type="button" data-category="'+v+'" aria-pressed="'+(st.cat===v)+'">'+l+'<span>'+cnt('category',v)+'</span></button>').join('');
    const q = st.q.trim().toLowerCase();
    const items = known.filter(x=>(!st.campus||x.f.campus===st.campus)&&(!st.cat||x.f.category===st.cat)&&(!q||x.f.name.toLowerCase().includes(q))).map(x=>({...x,p:phase(x.s)}));
    const by = p => items.filter(x=>x.p===p);
    const nOpen = by('open').length;
    $('cc-stat').innerHTML = '<button type="button" data-view="" aria-pressed="'+(st.view==='')+'"><b>'+items.length+'</b>すべて</button>'
      +'<button type="button" class="o" data-view="open" aria-pressed="'+(st.view==='open')+'"><b>'+nOpen+'</b>'+(isToday?'いま開いている':'開館・営業')+'</button>'
      +'<button type="button" class="c" data-view="rest" aria-pressed="'+(st.view==='rest')+'"><b>'+(items.length-nOpen)+'</b>'+(isToday?'休業・時間外':'休業・休館')+'</button>';
    const sorted = v => v.slice().sort((a,b)=>ORDER.indexOf(a.f.category)-ORDER.indexOf(b.f.category));
    const grouped = v => CAMPUS.map(c=>[c,sorted(v.filter(x=>x.f.campus===c))]).filter(([,w])=>w.length)
      .map(([c,w])=>'<section class="ccp-group"><h4><b>'+c+'キャンパス</b>'+w.length+'件</h4><div class="ccp-list">'+w.map(row).join('')+'</div></section>').join('');
    const flat = v => '<div class="ccp-list">'+sorted(v).map(row).join('')+'</div>';
    let h = '';
    if (!items.length) h = '<p class="ccp-empty">条件に合う施設の予定はありません。キャンパスや種類を「すべて」にするか、別の日付を選んでください。</p>';
    if (items.length && st.view!=='rest') {
      const o = by('open');
      h += o.length ? '<section class="ccp-sec"><h3><i></i>'+(isToday?'いま開いている':'開館・営業')+'<span>'+o.length+'件</span></h3>'+grouped(o)+'</section>'
        : '<p class="ccp-empty">'+(isToday?'いま開いている施設はありません。':'この条件で開いている施設はありません。')+'</p>';
    }
    if (items.length && st.view!=='open') {
      const bf=by('before'), af=by('after'), cl=by('closed'), open = st.view==='rest' ? ' open' : '';
      if (bf.length) h += '<section class="ccp-sec before"><h3><i></i>このあと開く<span>'+bf.length+'件</span></h3>'+flat(bf)+'</section>';
      if (af.length) h += '<details class="ccp-fold ccp-after"'+open+'><summary>今日の営業は終了<span>'+af.length+'件</span></summary>'+flat(af)+'</details>';
      if (cl.length) h += '<details class="ccp-fold"'+open+'><summary>休業・休館<span>'+cl.length+'件</span></summary>'+flat(cl)+'</details>';
    }
    $('cc-results').innerHTML = h;
    try { const url=new URL(root.location.href); url.searchParams.set('date',d); root.history.replaceState(null,'',url); } catch (e) {}
  }
  const go = d => { if (!parseDate(d)) return; st.date=d; strip(); render(); };
  $('cc-strip').addEventListener('click', e => { const b=e.target.closest('[data-d]'); if (b) go(b.dataset.d); });
  $('cc-date').addEventListener('change', e => go(e.target.value));
  $('cc-stat').addEventListener('click', e => { const b=e.target.closest('button'); if (!b) return; st.view=b.dataset.view; render(); });
  $('cc-campus').addEventListener('click', e => { const b=e.target.closest('button'); if (!b) return; st.campus=b.dataset.campus; render(); });
  $('cc-category').addEventListener('click', e => { const b=e.target.closest('button'); if (!b) return; st.cat=b.dataset.category; render(); });
  $('cc-q').addEventListener('input', e => { st.q=e.target.value; render(); });
  // 大学暦はPCでは開いた状態、スマホでは畳んだ状態から始める
  if (root.matchMedia && root.matchMedia('(min-width: 901px)').matches) $('cc-agenda-box').open = true;
  strip(); render();
  root.setInterval(() => { if (st.date===today) render(); }, 60000);
})(typeof window !== 'undefined' ? window : globalThis);
