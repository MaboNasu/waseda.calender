/* トップページの「学事日程」に、選んだ日の学内施設（図書館・学食など）の欄を出す。2026-12-23 運営者承認。
 * - 判定は学内カレンダー（campus-calendar.js の WC_CAMPUS_CALENDAR）と同じ関数を使い、2つの画面で表示を食い違わせない。
 * - 既存の描画（renderAll）の完了は 'wc:rendered' で受け取る。既存のグローバル関数は上書きしない。
 * - 学事日程を選んでいるときだけ：欄を出す／カレンダーの日付（数字・マスの空き部分）を押すと欄をその日に切り替える
 *   （予定の帯や印を押したときは今までどおり予定の詳細を開く）／中央図書館が休館の日のマスに「図書館休館」と出す。
 * - activeFilters は script.js の最上位の let なので window のプロパティではない。名前で直接参照する。
 */
(function () {
  'use strict';
  const C = window.WC_CAMPUS_CALENDAR;
  const LIB = window.WC_FACILITIES, SV = window.WC_CAMPUS_SERVICES;
  if (!C || !LIB || !SV) return;
  const doc = document;
  const WD = ['日', '月', '火', '水', '木', '金', '土'];
  const CATS = { library: '図書館', hall: '学生会館', sport: 'トレーニングセンター', coop: '生協・学食', culture: '文化施設', pc: 'PCルーム' };
  const ORDER = Object.keys(CATS);
  const SHOW = 8; // 欄に並べる開いている施設の数（残りは「ほか○件」）
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const jp = (d) => { const x = C.parseDate(d); return (x.getUTCMonth() + 1) + '月' + x.getUTCDate() + '日(' + WD[x.getUTCDay()] + ')'; };
  const md = (d) => { const x = C.parseDate(d); return (x.getUTCMonth() + 1) + '/' + x.getUTCDate(); };
  const all = [...LIB.facilities.map((f) => ({ ...f, category: 'library' })), ...SV.facilities];
  const statusOf = (f, d) => (f.category === 'library' ? C.libraryOn(f, d) : C.serviceOn(f, d));
  const central = LIB.facilities.find((f) => f.id === 'central');
  const today = C.todayJST();
  let selected = today;

  const isSchedule = () => { try { return activeFilters.scope === 'schedule'; } catch (e) { return false; } };
  const nowMin = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':'); return (+h % 24) * 60 + +m; };
  const live = (s, d) => {
    if (d !== today || s.status !== 'scheduled') return '';
    const m = /(\d{1,2}):(\d{2})[–-](\d{1,2}):(\d{2})/.exec(s.text || ''); if (!m) return '';
    const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4], n = nowMin();
    return n < a ? '開館・開店前' : n >= b ? '本日は終了' : 'いま開いています';
  };

  function panel() {
    let el = doc.getElementById('cc-home-panel');
    if (el) return el;
    const wrap = doc.querySelector('#calendar-section .calendar-wrapper');
    if (!wrap) return null;
    el = doc.createElement('section');
    el.id = 'cc-home-panel';
    el.className = 'cch';
    el.setAttribute('aria-live', 'polite');
    el.hidden = true;
    wrap.insertAdjacentElement('afterend', el);
    return el;
  }

  function renderPanel() {
    const el = panel(); if (!el) return;
    if (!isSchedule()) { el.hidden = true; return; }
    const d = selected;
    const known = all.map((f) => ({ f, s: statusOf(f, d) })).filter((x) => x.s.status !== 'unknown');
    const open = known.filter((x) => x.s.status === 'scheduled').sort((a, b) => ORDER.indexOf(a.f.category) - ORDER.indexOf(b.f.category));
    const closed = known.length - open.length;
    const ac = C.academicOn(d).map(([a, b, t]) => '<span class="cch-term">' + esc(t) + '<span>' + (a === b ? md(a) : md(a) + '〜' + md(b)) + '</span></span>').join('');
    const rows = open.slice(0, SHOW).map((x) => {
      const n = live(x.s, d);
      return '<li><span class="cch-nm">' + esc(x.f.name) + '<small>' + esc(x.f.campus) + '・' + esc(CATS[x.f.category] || '') + '</small></span><span class="cch-t">' + esc(x.s.text) + (n ? '<small>' + esc(n) + '</small>' : '') + '</span></li>';
    }).join('');
    const more = open.length > SHOW ? '<p class="cch-more">ほか開館・営業 ' + (open.length - SHOW) + '件</p>' : '';
    el.innerHTML = '<div class="cch-head"><h3>' + (d === today ? '今日 ' : '') + esc(jp(d)) + 'の学内施設</h3>'
      + (known.length ? '<p class="cch-count"><b class="o">' + open.length + '</b> 開館・営業<b class="c">' + closed + '</b> 休業・休館</p>' : '') + '</div>'
      + (ac ? '<div class="cch-terms">' + ac + '</div>' : '')
      + (known.length
        ? (open.length ? '<ul class="cch-list">' + rows + '</ul>' + more : '<p class="cch-empty">この日に開館・営業する施設はありません。</p>')
        : '<p class="cch-empty">この日の施設の予定はまだ収録していません。</p>')
      + '<div class="cch-nav"><button type="button" class="cch-step" data-step="-1">‹ 前の日</button><button type="button" class="cch-step" data-step="1">次の日 ›</button></div>'
      + '<p class="cch-hint">カレンダーの日付を押しても、その日の施設に切り替わります。</p>'
      + '<a class="cch-all" href="campus-calendar.html?date=' + d + '">すべての施設を見る（学内カレンダー）<span aria-hidden="true">›</span></a>';
    el.hidden = false;
  }

  // 学事日程のときだけ、中央図書館が休館の日のマスに印を付ける。選んだ日のマスを強調する
  function decorate() {
    doc.querySelectorAll('.cch-libmark').forEach((n) => n.remove());
    doc.querySelectorAll('.cch-selected').forEach((n) => n.classList.remove('cch-selected'));
    if (!isSchedule()) return;
    doc.querySelectorAll('#calendar-grid .calendar-day[data-date], #calendar-list .cal-list-day[data-date]').forEach((cell) => {
      const d = cell.getAttribute('data-date');
      if (d === selected) cell.classList.add('cch-selected');
      if (central && C.libraryOn(central, d).status === 'closed') {
        const mark = doc.createElement('span');
        mark.className = 'cch-libmark';
        mark.textContent = '図書館休館';
        const num = cell.querySelector('.day-num');
        if (num) num.insertAdjacentElement('afterend', mark);
        else (cell.querySelector('.cal-list-day-header') || cell).appendChild(mark);
      }
    });
  }

  function update() { renderPanel(); decorate(); }

  // 日付の数字・マスの空き部分を押したとき（学事日程のときだけ）。予定の帯・ボタン・リンクはそのまま
  doc.addEventListener('click', (e) => {
    if (!isSchedule()) return;
    const cell = e.target.closest('#calendar-grid .calendar-day[data-date], #calendar-list .cal-list-day-header');
    if (!cell) return;
    if (e.target.closest('.day-event-chip, .day-more, .event-bar, .cal-list-event-item, .cal-list-more, a, input, label') && !e.target.closest('.day-num')) return;
    const host = cell.closest('[data-date]');
    if (!host) return;
    e.stopPropagation();
    e.preventDefault();
    selected = host.getAttribute('data-date');
    update();
    const el = doc.getElementById('cc-home-panel');
    if (el && el.getBoundingClientRect().top > window.innerHeight - 80 && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, true);

  doc.addEventListener('click', (e) => {
    const b = e.target.closest('#cc-home-panel .cch-step');
    if (!b) return;
    selected = C.shift(selected, Number(b.dataset.step));
    update();
  });
  doc.addEventListener('wc:rendered', update);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', update); else update();
  window.setInterval(() => { if (selected === today && isSchedule()) renderPanel(); }, 60000);
})();
