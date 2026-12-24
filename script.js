/**
 * script.js - Waseda Calendar メインスクリプト
 *
 * 機能:
 * - 本日のイベント表示
 * - 今週開催のイベント一覧表示
 * - カレンダー表示（PC:グリッド / スマホ:リスト）
 * - 絞り込み機能（大枠タブ：全部・学事日程・サークルイベント／詳細：カテゴリ・対象者・場所・参加費・キーワード）
 * - イベント詳細モーダル
 * - 掲載依頼フォームの動的切替
 * - ハンバーガーメニュー
 */

/* ============================================================
   定数・初期値
   ============================================================ */
const WEEKDAY_JP  = ['日', '月', '火', '水', '木', '金', '土'];
const MONTH_NAMES = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
const HOLIDAYS = {
  '2026-01-01': '元日',
  '2026-01-12': '成人の日',
  '2026-02-11': '建国記念の日',
  '2026-02-23': '天皇誕生日',
  '2026-03-20': '春分の日',
  '2026-04-29': '昭和の日',
  '2026-05-03': '憲法記念日',
  '2026-05-04': 'みどりの日',
  '2026-05-05': 'こどもの日',
  '2026-05-06': '振替休日',
  '2026-07-20': '海の日',
  '2026-08-11': '山の日',
  '2026-09-21': '敬老の日',
  '2026-09-22': '国民の休日',
  '2026-09-23': '秋分の日',
  '2026-10-12': 'スポーツの日',
  '2026-11-03': '文化の日',
  '2026-11-23': '勤労感謝の日',
  '2027-01-01': '元日',
  '2027-01-11': '成人の日',
  '2027-02-11': '建国記念の日',
  '2027-02-23': '天皇誕生日',
  '2027-03-21': '春分の日',
  '2027-03-22': '振替休日',
  '2027-04-29': '昭和の日',
  '2027-05-03': '憲法記念日',
  '2027-05-04': 'みどりの日',
  '2027-05-05': 'こどもの日',
  '2027-07-19': '海の日',
  '2027-08-11': '山の日',
  '2027-09-20': '敬老の日',
  '2027-09-23': '秋分の日',
  '2027-10-11': 'スポーツの日',
  '2027-11-03': '文化の日',
  '2027-11-23': '勤労感謝の日'
};

function getHolidayName(dateStr) {
  return HOLIDAYS[dateStr] || '';
}

const REACTION_TYPES = {
  interested: { label: '気になる', icon: '☆' },
  wantToGo:   { label: '行きたい', icon: '↗' },
  going:      { label: '参加予定', icon: '✓' }
};

let calendarYear, calendarMonth;

/** 複数日イベントのうち、この日数以上を「長期開催イベント」として扱う閾値。
 *  長期開催イベント(展示等)は月間カレンダーの週バーには出さず、別枠の
 *  「長期開催イベント」ウィジェットに表示する（renderLongRunningEventsWidget参照）。
 *  この値を変えるだけで閾値を一箇所で調整できる。 */
const LONG_RUNNING_EVENT_THRESHOLD_DAYS = 14;

/** 週の複数日バーに同時表示するレーン数の上限。単日イベント側の「最大3件+他N件」と
 *  統一し、超過分は日単位の「他N件」に畳み込む（renderCalendarGrid参照）。 */
const MAX_VISIBLE_WEEK_BAR_LANES = 3;

/** モバイルでは「1行」だと1件しか見えないため、用途別に初期表示件数を固定する。 */
const MOBILE_INITIAL_EVENT_COUNTS = {
  'today-section': 3,
  'upcoming-section': 5
};

/** スマホ月間リストで1日あたり最初に見せる件数。残りは日別一覧モーダルへ送る。 */
const MOBILE_CALENDAR_DAY_VISIBLE_COUNT = 3;

let activeFilters = {
  scope:    '',
  category: '',
  target:   '',
  campus:   '',
  feeType:  '',
  keyword:  ''
};

/* ============================================================
   ユーティリティ
   ============================================================ */

/** 今日の日付文字列 YYYY-MM-DD。Asia/Tokyo(UTC+9、DSTなし)固定で判定する。
 *  閲覧者の端末やビルド実行環境（GitHub ActionsはUTC）のタイムゾーンに関わらず、
 *  常に日本時間での「今日」と一致させるため（generate-event-pages.js等の
 *  ビルド時「今日」判定と同じ計算式に揃えること）。 */
function getTodayStr() {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return `${jst.getUTCFullYear()}-${String(jst.getUTCMonth() + 1).padStart(2, '0')}-${String(jst.getUTCDate()).padStart(2, '0')}`;
}

/** JST基準の今日を年月日に分解する。端末タイムゾーンには依存しない。 */
function getTodayPartsJST() {
  const [year, month, day] = getTodayStr().split('-').map(Number);
  return { year, month, day };
}

/** YYYY-MM-DD に日数を加算する。UTCで日付だけを計算しDST/端末TZの影響を受けない。 */
function addDaysToDateStr(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/** Dateオブジェクト → YYYY-MM-DD */
function formatDateStr(d) {
  const y   = d.getFullYear();
  const m   = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** YYYY-MM-DD → 表示用（例: 2026年6月15日（日）） */
function formatDateDisplay(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return `${y}年${m}月${d}日（${WEEKDAY_JP[date.getDay()]}）`;
}

/** イベントの日付表示。endDateがあれば範囲表示にする（例: 2026年7月2日（木）〜7月8日（水）） */
function formatEventDateDisplay(ev) {
  if (!isMultiDay(ev)) return formatDateDisplay(ev.date);
  const [ey, em, ed] = ev.endDate.split('-').map(Number);
  const endDate = new Date(ey, em - 1, ed);
  return `${formatDateDisplay(ev.date)}〜${em}月${ed}日（${WEEKDAY_JP[endDate.getDay()]}）`;
}

/** 複数日イベントの終了日（endDate未指定ならdateと同日） */
function getEventEnd(ev) {
  return ev.endDate || ev.date;
}

/** weeklyClassOnly:true が付いた学事日程（授業週・授業予備週など）は、
 *  日曜日は授業日ではないため、日曜日には表示しない（オープンキャンパス・早稲田祭など
 *  授業の有無と関係ない学事日程にはこのフラグを付けないので対象外になる） */
function isHiddenOnSunday(ev, dateStr) {
  if (!ev.weeklyClassOnly) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 0;
}

/** dateStrがイベントの開催期間内（date〜endDate）かどうか */
function isEventOnDate(ev, dateStr) {
  if (isHiddenOnSunday(ev, dateStr)) return false;
  return ev.date <= dateStr && dateStr <= getEventEnd(ev);
}

/** 複数日（endDateがdateと異なる）イベントかどうか */
function isMultiDay(ev) {
  return getEventEnd(ev) !== ev.date;
}

/** イベントの開催日数（date〜endDateの日数。単日なら1）。UTC基準のミリ秒差分で
 *  計算するため、実行環境のタイムゾーンによらず日数がずれない。 */
function eventDurationDays(ev) {
  const [sy, sm, sd] = ev.date.split('-').map(Number);
  const [ey, em, ed] = getEventEnd(ev).split('-').map(Number);
  const start = Date.UTC(sy, sm - 1, sd);
  const end   = Date.UTC(ey, em - 1, ed);
  return Math.round((end - start) / 86400000) + 1;
}

/** 開催日数がLONG_RUNNING_EVENT_THRESHOLD_DAYS以上の「長期開催イベント」かどうか。
 *  月間カレンダーの週バーからは除外し、renderLongRunningEventsWidgetで別途表示する
 *  （showDayEventsの日別一覧には isEventOnDate 経由で引き続き含まれる）。 */
function isLongRunningEvent(ev) {
  return isMultiDay(ev) && (ev.longRunning === true || eventDurationDays(ev) >= LONG_RUNNING_EVENT_THRESHOLD_DAYS);
}

/** 月間カレンダーの日セル/日別一覧に表示するイベント。
 *  長期開催は専用ウィジェットに分離しているため、日セル件数と日別モーダルの件数を
 *  同じ集合に揃える（長期企画が増えても「7件→開くと15件」のようなズレを起こさない）。 */
function getCalendarDayEvents(dateStr, sourceEvents) {
  const source = sourceEvents || getFilteredEvents();
  return source.filter(ev => isEventOnDate(ev, dateStr) && !isLongRunningEvent(ev));
}

/** 開催終了済みかどうか（終了日が今日より前）。UI上の「終了しました」表示にのみ使う。
 *  JSON-LDのeventStatusは架空の完了状態を作らないため、ここの判定とは別に既存のScheduledのまま維持している。 */
function isEventEnded(ev) {
  return getEventEnd(ev) < getTodayStr();
}

/** 「終了しました」タグのHTML（終了していない場合は空文字） */
function endedTagHTML(ev) {
  return isEventEnded(ev) ? '<span class="tag tag-ended">終了しました</span>' : '';
}

/** YYYY-MM-DD → M/D（年を省いた簡易表示。期間バッジ等に使用） */
function formatShortDate(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${m}/${d}`;
}

/** 時間表示（HH:MM〜HH:MM） */
function formatTime(start, end) {
  if (!start) return '';
  if (!end)   return `${start}〜`;
  return `${start}〜${end}`;
}

/** 時刻未登録を「終日」と決めつけないための共通表示。
 *  学事日程または allDay:true のみ終日、それ以外は時刻未定として扱う。 */
function getEventTimeLabel(ev, compact = false) {
  if (ev.startTime) {
    if (ev.endTime) return formatTime(ev.startTime, ev.endTime);
    return compact ? `${ev.startTime}〜` : `${ev.startTime}〜（終了時刻未定）`;
  }
  if (ev.allDay === true || getEventScope(ev) === 'schedule') return '終日';
  return '時刻未定';
}

/** 場所未登録時の表示をカード・モーダル・カレンダーで統一する。 */
function getEventLocationLabel(ev) {
  if (ev.location) return ev.location;
  if (ev.campus === 'online') return 'オンライン';
  const campus = campusLabel(ev.campus);
  if (campus && campus !== '—' && ev.campus !== 'outside') return `${campus}（会場未定）`;
  return '会場未定';
}

/** 日別一覧向け。開始時刻ありを時刻順、時刻未定を後ろに置き、同時刻は公平順で決める。 */
function compareEventsChronologically(a, b, seedDateStr) {
  const aTime = a.startTime || '99:99';
  const bTime = b.startTime || '99:99';
  return aTime.localeCompare(bTime)
    || sameDayOrderCompare(a, b, seedDateStr || getTodayStr());
}

/** カテゴリキー → 日本語 */
function categoryLabel(key) {
  return (typeof CATEGORY_LABELS !== 'undefined' && CATEGORY_LABELS[key]) || key || '—';
}

/** イベントの大枠区分（scope）を取得。未指定の場合は「サークルイベント」扱い */
function getEventScope(ev) {
  return ev.scope === 'schedule' ? 'schedule' : 'circle';
}

/** 対象者（配列 or 文字列）→ 日本語 */
function targetLabel(val) {
  if (!val || val.length === 0) return '—';
  const arr = Array.isArray(val) ? val : [val];
  return arr.map(t => (typeof TARGET_LABELS !== 'undefined' && TARGET_LABELS[t]) || t).join('・');
}

/** キャンパスキー → 日本語 */
function campusLabel(key) {
  return (typeof CAMPUS_LABELS !== 'undefined' && CAMPUS_LABELS[key]) || key || '—';
}

/** 主催団体の表示。orgIdが設定されている場合は団体ページへのリンクにする */
function organizerHTML(ev) {
  const text = escapeHtml(ev.organizer || '—');
  if (!ev.orgId) return text;
  return `<a href="/org/${encodeURIComponent(ev.orgId)}.html" class="organizer-link">${text}</a>`;
}

/** Render performer links for a program shared by multiple student organizations. */
function performersHTML(ev, maxCount = Infinity) {
  if (!Array.isArray(ev.performers) || !ev.performers.length) return '';
  const items = ev.performers.slice(0, maxCount).map(group => {
    const text = escapeHtml(group.name || '出演団体');
    return group.orgId ? `<a class="organizer-link" href="/org/${encodeURIComponent(group.orgId)}.html">${text}</a>` : text;
  });
  const extra = ev.performers.length - items.length;
  return items.join('、') + (extra ? ` ほか${extra}団体` : '');
}

/** 参加費キー → 日本語 */
function feeLabel(key) {
  return (typeof FEE_LABELS !== 'undefined' && FEE_LABELS[key]) || key || '—';
}

/** カテゴリキー → CSSクラス */
function categoryClass(key) {
  const map = {
    sports: 'tag-sports', culture: 'tag-culture', music: 'tag-music',
    theater: 'tag-theater', lecture: 'tag-lecture', community: 'tag-community',
    other: 'tag-other'
  };
  return map[key] || 'tag-other';
}

/** 参加費キー → CSSクラス */
function feeClass(key) {
  if (key === 'free') return 'tag-free';
  if (key === 'paid') return 'tag-paid';
  return 'tag-unknown';
}

/** イベント詳細ページの「参加について」で使う参加条件チップ。target/feeTypeという既存データだけから
 *  確定できる範囲に限定する（予約要否・チケット要否・初参加歓迎などはデータが無いため作らない）。
 *  最大3〜4個程度に収まるよう、対象者チップは重複しない組み合わせのみ出す。 */
function participationChipsHTML(ev) {
  const targets = Array.isArray(ev.target) ? ev.target : (ev.target ? [ev.target] : []);
  const chips = [];
  if (targets.includes('public')) {
    chips.push('<span class="tag tag-audience">👤 一般参加OK</span>');
  } else if (targets.length > 0 && targets.every(t => t === 'student')) {
    chips.push('<span class="tag tag-audience">👤 在学生限定</span>');
  }
  if (targets.includes('obog')) {
    chips.push('<span class="tag tag-audience">🎓 OBOG参加可</span>');
  }
  if (targets.includes('applicant')) {
    chips.push('<span class="tag tag-audience">📝 受験生向け</span>');
  }
  return chips.join('');
}

/** 場所文字列からGoogleマップ検索へのリンクURLを組み立てる。緯度経度等の正確な位置データは
 *  持っていないため文字列検索(Maps Search API)に頼る簡易実装。オンラインイベント・場所未入力の
 *  場合はnullを返し、呼び出し側でリンクごと出さない。学内の建物名など単体では曖昧な表記は、
 *  キャンパスが判明していれば「早稲田大学」を前置して検索精度を上げる（学外の会場名はそのまま）。 */
function buildMapsSearchUrl(ev) {
  if (!ev.location || ev.campus === 'online') return null;
  const onCampus = ev.campus && ev.campus !== 'outside' && ev.campus !== 'online';
  const query = onCampus ? `早稲田大学 ${ev.location}` : ev.location;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** 公開イベントのみ取得（終了済み = 本日がendDateより後のイベントは通常表示から除外し、団体実績ページにのみ表示する） */
function getPublishedEvents() {
  return (typeof EVENTS !== 'undefined' ? EVENTS : []).filter(ev => ev.isPublished);
}

/** reactions未定義でも0件として扱う */
function getEventReactions(ev) {
  const source = ev && ev.reactions ? ev.reactions : {};
  return {
    interested: Number(source.interested) || 0,
    wantToGo:   Number(source.wantToGo) || 0,
    going:      Number(source.going) || 0
  };
}

function reactionCount(ev, type) {
  const reactions = getEventReactions(ev);
  return reactions[type] || 0;
}

function reactionLabel(type) {
  return REACTION_TYPES[type] ? REACTION_TYPES[type].label : type;
}

function createReactionButtonsHTML(ev) {
  const id = escapeHtml(String(ev.id));
  return `
    <div class="reaction-panel" aria-label="リアクション">
      <p class="reaction-panel-label">リアクション</p>
      <div class="reaction-buttons">
        ${Object.keys(REACTION_TYPES).map(type => {
          const meta = REACTION_TYPES[type];
          return `
            <button class="reaction-btn" type="button" onclick="handleReactionClick('${type}', '${id}', this)">
              <span class="reaction-icon">${meta.icon}</span>
              <span>${meta.label}</span>
              <strong class="reaction-count" data-count-for="${id}:${type}">${reactionCount(ev, type)}</strong>
            </button>`;
        }).join('')}
      </div>
      <p class="reaction-note">ボタンを押すとマイページのお気に入りに保存されます（Googleログインが必要です）。1イベントにつき選べるリアクションは1つです。</p>
    </div>`;
}

function createReactionSummaryHTML(ev, activeType = '') {
  const id = escapeHtml(String(ev.id));
  return `
    <div class="reaction-summary" aria-label="リアクション件数">
      ${Object.keys(REACTION_TYPES).map(type => {
        const meta = REACTION_TYPES[type];
        const activeClass = activeType === type ? ' active' : '';
        return `<span class="reaction-chip${activeClass}">${meta.label} <span class="reaction-count" data-count-for="${id}:${type}">${reactionCount(ev, type)}</span></span>`;
      }).join('')}
    </div>`;
}

/**
 * 画面上に表示中の[data-count-for]要素を、Firestoreの公開カウンター（実数）で上書きする。
 * events.js由来の静的な数値はページ描画直後にすぐ出せる初期表示用、こちらは非同期の実数値。
 * 取得に失敗しても静的な表示のまま残るだけなので、エラーは握りつぶしてよい。
 */
const liveReactionCounterCache = new Map();
const LIVE_REACTION_CACHE_TTL_MS = 60 * 1000;

function applyLiveReactionCounts(counters) {
  Object.entries(counters || {}).forEach(([id, counts]) => {
    Object.keys(counts || {}).forEach(type => {
      document.querySelectorAll(`[data-count-for="${id}:${type}"]`).forEach(el => {
        el.textContent = counts[type];
      });
    });
  });
}

async function refreshLiveReactionCounts(eventIds) {
  if (!window.WC || !window.WC.auth || !window.WC.auth.getEventCounters) return;
  const ids = Array.from(new Set((eventIds || []).map(String)));
  if (ids.length === 0) return;

  const now = Date.now();
  const cached = {};
  const missing = [];
  ids.forEach(id => {
    const entry = liveReactionCounterCache.get(id);
    if (entry && now - entry.fetchedAt < LIVE_REACTION_CACHE_TTL_MS) cached[id] = entry.counts;
    else missing.push(id);
  });
  applyLiveReactionCounts(cached);
  if (!missing.length) return;

  try {
    const counters = await window.WC.auth.getEventCounters(missing);
    Object.entries(counters || {}).forEach(([id, counts]) => {
      liveReactionCounterCache.set(id, { counts, fetchedAt: Date.now() });
    });
    applyLiveReactionCounts(counters);
  } catch (err) {
    // ライブ取得に失敗しても静的な表示が残るだけなので無視する
  }
}

/** クリック直後、書き込みが成功した差分をその場で反映する（再取得を待たず即座に見た目を更新するため） */
function applyReactionCountDeltas(eventId, deltas) {
  Object.keys(deltas).forEach(type => {
    document.querySelectorAll(`[data-count-for="${eventId}:${type}"]`).forEach(el => {
      const current = Number(el.textContent) || 0;
      el.textContent = Math.max(0, current + deltas[type]);
    });
  });
}

async function handleReactionClick(type, eventId, btnEl) {
  if (!window.WC || !window.WC.auth) {
    alert('準備中です。少し待ってから再度お試しください。');
    return;
  }
  if (!window.WC.currentUser) {
    if (confirm('お気に入り登録にはログインが必要です。Googleでログインしますか？')) {
      window.WC.auth.signInWithGoogle().catch((err) => {
        const message = typeof translateAuthError === 'function' ? translateAuthError(err) : 'ログインに失敗しました。時間をおいて再度お試しください。';
        if (message && typeof renderHeaderAuthError === 'function') renderHeaderAuthError(message);
      });
    }
    return;
  }

  // クリックしたボタンだけでなく同じイベントの3ボタン全てをロックする。1つだけロックすると、
  // 「気になる」の処理中に「行きたい」も押せてしまい、両方のgetFavorite()が更新前の状態を
  // 読んでから並行してsetFavorite()するという競合が起きて件数表示が一時的にズレるため。
  const panel = btnEl ? btnEl.closest('.reaction-buttons') : null;
  const panelButtons = panel ? [...panel.querySelectorAll('.reaction-btn')] : (btnEl ? [btnEl] : []);
  panelButtons.forEach(b => { b.disabled = true; });
  try {
    const existing = await window.WC.auth.getFavorite(eventId);
    const prevType = existing ? existing.reactionType : null;
    const isFavorited = prevType === type;
    await window.WC.auth.setFavorite(eventId, type, isFavorited);
    if (btnEl) {
      if (panel) panel.querySelectorAll('.reaction-btn').forEach(b => b.classList.remove('active'));
      btnEl.classList.toggle('active', !isFavorited);
    }

    const deltas = isFavorited ? { [type]: -1 } : { [type]: 1 };
    if (!isFavorited && prevType && prevType !== type) deltas[prevType] = -1;
    applyReactionCountDeltas(eventId, deltas);
    refreshLiveReactionCounts([eventId]);
  } catch (err) {
    alert('お気に入りの更新に失敗しました。時間をおいて再度お試しください。');
  } finally {
    panelButtons.forEach(b => { b.disabled = false; });
  }
}

/** GA4送信の薄いラッパー。GA4未設定（gtag未定義）でもエラーにならない。
 *  event_view/event_link_click という既存の命名規則（event_接頭辞）に合わせて命名すること。
 *  個人情報・メールアドレス・認証トークン・イベント説明全文などは絶対に渡さないこと。 */
function trackEvent(eventName, params) {
  if (typeof gtag === 'function') {
    gtag('event', eventName, params || {});
  }
}

/** Do not send free-text queries to GA4: they may include personal information.
 * Track only coarse filter usage; visit outcomes use existing event_* events. */
function trackCalendarSearchApply() {
  const active = ['scope','category','target','campus','feeType','keyword']
    .filter(key => Boolean(activeFilters[key])).length;
  trackEvent('event_search_apply', {
    search_surface: 'calendar',
    has_keyword: Boolean(activeFilters.keyword),
    active_filter_count: active
  });
}

/** XSS防止エスケープ */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* ============================================================
   同日イベントの表示順（登録順・発見順に依存しない公平化）
   ============================================================ */
/** 文字列から32bit符号なし整数の決定的ハッシュ値を得る(FNV-1a)。Math.random()は使わない。
 *  同じ入力文字列からは、実行環境・利用者を問わず常に同じ値が返る。 */
function fnv1aHash(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** 32bit整数を拡散させる最終ミックス(Murmur3のfmix32相当)。
 *  fnv1aHashは末尾1文字だけが違う入力（例: "...2026-09-14" と "...2026-09-15"）に対して
 *  ほぼ一定の差分しか生まない性質があり、そのままだと日付が変わっても同じ並びが何日も
 *  固定されてしまう（実際に検証スクリプトで確認済み）。この後処理を挟むことで、
 *  1文字違うだけの入力同士でも出力が大きく散らばるようにする。 */
function avalanche32(x) {
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return x >>> 0;
}

/** イベントIDと「今日」の日付(JST)から決定的な並び替えキーを得る。
 *  イベント自身のdateではなく当日の日付をシードにすることで、未来のイベントの順位が
 *  開催前から固定されてしまうのを防ぐ（日付が変わるとシードも変わり、翌日には並びが変わる）。 */
function fairnessKey(ev, seedDateStr) {
  return avalanche32(fnv1aHash(`${ev.id}|${seedDateStr}`));
}

/** 掲載申請・掲載依頼・情報提供経由で追加されたイベント(sourceType:"submission")が、
 *  サイトに新規公開された当日(JST、publishedAtと一致する日)にだけ一時的に優先グループに入るための判定。
 *  どちらかのフィールドが無い・一致しない既存イベントは常にfalseになり通常表示にフォールバックする
 *  （events.js冒頭のsourceType/publishedAtの説明を参照）。 */
function isPriorityToday(ev, todayStr) {
  return ev.sourceType === 'submission' && !!ev.publishedAt && ev.publishedAt === todayStr;
}

/** 同じ日に複数のイベントがある場合の並び順比較関数。日付でグルーピングした後の
 *  最終的なタイブレークとして使う（呼び出し側で `a.date.localeCompare(b.date) || sameDayOrderCompare(...)`
 *  のように、日付や他の並び基準の後段に置くこと）。
 *  1) 当日(JST)新規公開された掲載申請イベントを一時的に最優先グループにし、
 *  2) それ以外は event.id + 当日の日付 から決定的に計算したfairnessKeyの順で並べる
 *     （登録・発見した順序には一切依存しない。翌日にはfairnessKeyの値自体が変わるため並びも変わる）。 */
function sameDayOrderCompare(a, b, todayStr) {
  const aPriority = isPriorityToday(a, todayStr) ? 0 : 1;
  const bPriority = isPriorityToday(b, todayStr) ? 0 : 1;
  if (aPriority !== bPriority) return aPriority - bPriority;
  return fairnessKey(a, todayStr) - fairnessKey(b, todayStr);
}

/* ============================================================
   フィルタリング
   ============================================================ */

/** EVENTSにフィルタを適用（isPublished:true のみ） */
function getFilteredEvents() {
  return getPublishedEvents().filter(ev => {
    if (activeFilters.scope    && getEventScope(ev) !== activeFilters.scope) return false;
    if (activeFilters.category && ev.category !== activeFilters.category) return false;
    if (activeFilters.campus   && ev.campus   !== activeFilters.campus)   return false;
    if (activeFilters.feeType  && ev.feeType  !== activeFilters.feeType)  return false;
    if (activeFilters.target) {
      const targets = Array.isArray(ev.target) ? ev.target : [ev.target];
      if (!targets.includes(activeFilters.target)) return false;
    }
    if (activeFilters.keyword) {
      const kw       = activeFilters.keyword.toLowerCase();
      const haystack = `${ev.title || ''} ${ev.organizer || ''} ${ev.description || ''} ${ev.location || ''} ${campusLabel(ev.campus)}`.toLowerCase();
      if (!haystack.includes(kw)) return false;
    }
    return true;
  });
}

/** フィルターUIの値を読み取り activeFilters に反映 */
function readFilters() {
  activeFilters.category = document.getElementById('filter-category')?.value || '';
  activeFilters.target   = document.getElementById('filter-target')?.value   || '';
  activeFilters.campus   = document.getElementById('filter-campus')?.value   || '';
  activeFilters.feeType  = document.getElementById('filter-fee')?.value      || '';
  activeFilters.keyword  = document.getElementById('filter-keyword')?.value.trim() || '';
  updateFilterActiveBadge();
}

/** フィルターをリセット */
function resetFilters() {
  activeFilters = { scope: activeFilters.scope, category: '', target: '', campus: '', feeType: '', keyword: '' };
  ['filter-category','filter-target','filter-campus','filter-fee'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const kw = document.getElementById('filter-keyword');
  if (kw) kw.value = '';
  updateFilterActiveBadge();
  renderAll();
}

/** 絞り込みパネルを折りたたんでいても条件が有効なことが分かるよう、タイトル横にバッジを出す
 *  (scopeは別枠の学事日程/サークルイベントタブなのでここではカウントしない) */
function updateFilterActiveBadge() {
  const badge = document.getElementById('filter-active-badge');
  if (!badge) return;
  const count = ['category','target','campus','feeType','keyword'].filter((k) => activeFilters[k]).length;
  if (count > 0) {
    badge.textContent = count;
    badge.hidden = false;
  } else {
    badge.hidden = true;
  }
}

/** 大枠フィルタ（全部・学事日程・サークルイベント）のタブ切替 */
function setupScopeToggle() {
  const buttons = document.querySelectorAll('.scope-btn');
  if (!buttons.length) return;

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      buttons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilters.scope = btn.dataset.scope || '';
      renderAll();
    });
  });
}

/* ============================================================
   イベントカードのHTML生成
   ============================================================ */
function createEventCardHTML(ev, showDate = true) {
  const isSchedule = getEventScope(ev) === 'schedule';
  const dateRow = (showDate || isMultiDay(ev)) ? `
    <div class="event-info-row event-info-row-datetime">
      <span class="event-info-icon">📅</span>
      <span>${formatEventDateDisplay(ev)}</span>
    </div>` : '';

  const timeRow = `
    <div class="event-info-row event-info-row-datetime">
      <span class="event-info-icon">🕐</span>
      <span>${escapeHtml(getEventTimeLabel(ev, true))}</span>
    </div>`;

  const extLink = ev.externalUrl
    ? `<a href="${escapeHtml(ev.externalUrl)}" target="_blank" rel="noopener noreferrer" class="event-external-link">公式サイト ↗</a>`
    : '<span></span>';

  const id = escapeHtml(String(ev.id));
  const checked = selectedEventIds.has(String(ev.id)) ? 'checked' : '';

  return `
    <div class="event-card" data-id="${id}">
      <div class="event-card-accent"></div>
      <label class="event-card-select" title="カレンダー一括追加に選択">
        <input type="checkbox" ${checked} onclick="event.stopPropagation()" onchange="toggleEventSelection('${id}', this.checked)">
      </label>
      <div class="event-card-body">
        <div class="event-card-meta">
          ${endedTagHTML(ev)}
          <span class="tag ${categoryClass(ev.category)}">${categoryLabel(ev.category)}</span>
          ${isSchedule ? '' : `<span class="tag ${feeClass(ev.feeType)}">${escapeHtml(ev.feeText || feeLabel(ev.feeType))}</span>`}
        </div>
        <h3 class="event-card-title">${escapeHtml(ev.title)}</h3>
        <div class="event-card-info">
          ${dateRow}
          ${timeRow}
          ${isSchedule && !ev.location ? '' : `<div class="event-info-row event-info-row-location">
            <span class="event-info-icon">📍</span>
            <span>${escapeHtml(getEventLocationLabel(ev))}</span>
          </div>`}
          <div class="event-info-row event-info-row-organizer">
            <span class="event-info-icon">🏫</span>
            <span>${organizerHTML(ev)}</span>
          </div>
          ${ev.performers?.length ? `<div class="event-info-row event-info-row-performers"><span class="event-info-icon">🎭</span><span>出演：${performersHTML(ev, 2)}</span></div>` : ''}
        </div>
        ${isSchedule ? '' : createReactionSummaryHTML(ev)}
        ${ev.description ? `<p class="event-card-desc">${escapeHtml(ev.description)}</p>` : ''}
      </div>
      <div class="event-card-footer">
        ${extLink}
        <a class="btn-detail" href="${escapeHtml(buildEventPageUrl(ev))}" onclick="return handleDetailLinkClick(event, '${escapeHtml(String(ev.id))}')">詳細を見る</a>
      </div>
    </div>`;
}

/** 空状態のHTML */
function emptyStateHTML(message) {
  return `
    <div class="empty-state">
      <div class="empty-state-icon">📭</div>
      <p>${escapeHtml(message)}</p>
    </div>`;
}

/** イベントグリッドの後ろに「さらに表示」ボタンの入れ物を付けたHTMLを組み立てる */
function eventsGridWithShowMoreHTML(cardsHtml, sectionId) {
  return `<div class="events-grid">${cardsHtml}</div>
    <div class="show-more-wrap"><button type="button" class="show-more-btn" style="display:none;" onclick="toggleShowMore('${sectionId}')"></button></div>`;
}

/**
 * カレンダーまでの導線を近くするため、本日/今週開催のグリッドはデフォルトで1行分だけ表示し、
 * 2行目以降がある場合だけ「さらに表示」ボタンを出す。密度切替・ウィンドウ幅変更のたびに
 * 呼び直して1行の高さを再計算する。ユーザーが展開した後は、明示的に「閉じる」を押すまで
 * 展開状態を保つ（再描画や密度切替が起きるとリセットされる＝毎回デフォルトの折りたたみに戻る）。
 */
function collapseGridToOneRow(sectionEl) {
  if (!sectionEl) return;
  const grid = sectionEl.querySelector('.events-grid');
  const btn = sectionEl.querySelector('.show-more-btn');
  if (!grid || !btn) return;

  if (grid.dataset.expanded === 'true') return;

  grid.style.maxHeight = '';
  grid.style.overflow = '';
  const cards = Array.from(grid.children);
  if (cards.length === 0) { btn.style.display = 'none'; return; }

  const section = sectionEl.closest('section');
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const mobileLimit = section ? MOBILE_INITIAL_EVENT_COUNTS[section.id] : null;

  if (isMobile && mobileLimit) {
    const visibleCount = Math.min(mobileLimit, cards.length);
    if (visibleCount >= cards.length) {
      btn.style.display = 'none';
      return;
    }
    const firstTop = cards[0].offsetTop;
    const lastVisible = cards[visibleCount - 1];
    const visibleHeight = (lastVisible.offsetTop - firstTop) + lastVisible.offsetHeight;
    grid.style.maxHeight = `${visibleHeight}px`;
    grid.style.overflow = 'hidden';
    btn.textContent = `さらに表示（他${cards.length - visibleCount}件）`;
    btn.dataset.action = 'expand';
    btn.style.display = '';
    return;
  }

  const firstTop = cards[0].offsetTop;
  const firstRowCount = cards.filter(c => c.offsetTop === firstTop).length;

  if (firstRowCount >= cards.length) {
    btn.style.display = 'none';
    return;
  }

  grid.style.maxHeight = `${cards[0].offsetHeight}px`;
  grid.style.overflow = 'hidden';
  btn.textContent = `さらに表示（他${cards.length - firstRowCount}件）`;
  btn.dataset.action = 'expand';
  btn.style.display = '';
}

/** 「さらに表示」/「閉じる」ボタンの切り替え */
function toggleShowMore(sectionId) {
  const sectionEl = document.getElementById(sectionId);
  if (!sectionEl) return;
  const grid = sectionEl.querySelector('.events-grid');
  const btn = sectionEl.querySelector('.show-more-btn');
  if (!grid || !btn) return;

  if (btn.dataset.action === 'expand') {
    grid.style.maxHeight = '';
    grid.style.overflow = '';
    grid.dataset.expanded = 'true';
    btn.textContent = '閉じる';
    btn.dataset.action = 'collapse';
    const ids = Array.from(grid.querySelectorAll('.event-card[data-id]')).map(card => card.dataset.id);
    refreshLiveReactionCounts(ids);
  } else {
    grid.dataset.expanded = 'false';
    collapseGridToOneRow(sectionEl);
    sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/* ============================================================
   本日のイベント
   ============================================================ */
/** @param {Array} [allFiltered] renderAll()から絞り込み済みイベントを受け取れば、
 *  getFilteredEvents()の再計算を省ける（省略時は自前で計算するので単独呼び出しも可能）。
 *  戻り値はこの区画に表示したイベントのid配列（呼び出し元がリアクション数取得をまとめるため）。 */
function renderTodayEvents(allFiltered) {
  const el = document.getElementById('today-events');
  if (!el) return [];

  const today    = getTodayStr();
  const filtered = (allFiltered || getFilteredEvents()).filter(ev => isEventOnDate(ev, today))
    .sort((a, b) => sameDayOrderCompare(a, b, today));

  const countEl = document.getElementById('today-count');
  if (countEl) countEl.textContent = `${filtered.length}件`;

  el.innerHTML = filtered.length === 0
    ? emptyStateHTML('本日のイベントは0件です。')
    : eventsGridWithShowMoreHTML(filtered.map(ev => createEventCardHTML(ev, false)).join(''), 'today-events');
  return filtered.map(ev => ev.id);
}

/* ============================================================
   今週開催のイベント
   ============================================================ */
/** 今日から7日後（今日を含めて1週間分）の日付文字列（今週開催に表示する範囲の上限に使う）
 *  月曜始まりの暦週ではなく「今日からの7日間」にしているのは、週の後半(木〜土)に見たときに
 *  残り日数が減って寂しく見えるのを避けるため。 */
function getWeekAheadStr() {
  return addDaysToDateStr(getTodayStr(), 6);
}

/** @param {Array} [allFiltered] renderTodayEventsと同じく、renderAll()から受け取れば再計算を省ける。 */
function renderUpcomingEvents(allFiltered) {
  const el = document.getElementById('upcoming-events');
  if (!el) return [];

  const today      = getTodayStr();
  const weekAhead  = getWeekAheadStr();
  const filtered = (allFiltered || getFilteredEvents())
    .filter(ev => (ev.date > today || isEventOnDate(ev, today)) && ev.date <= weekAhead)
    .sort((a, b) => a.date.localeCompare(b.date) || sameDayOrderCompare(a, b, today));

  const countEl = document.getElementById('upcoming-count');
  if (countEl) countEl.textContent = `${filtered.length}件`;

  el.innerHTML = filtered.length === 0
    ? emptyStateHTML('この先7日間のイベントは0件です。')
    : eventsGridWithShowMoreHTML(filtered.map(ev => createEventCardHTML(ev, true)).join(''), 'upcoming-events');
  return filtered.map(ev => ev.id);
}

/* ============================================================
   長期開催イベント(展示等)のウィジェット
   ============================================================ */
/** 表示中の月にかかる長期開催イベント(LONG_RUNNING_EVENT_THRESHOLD_DAYS日以上)を
 *  コンパクトに一覧表示する。「今日」ではなく calendarYear/calendarMonth（表示中の月）
 *  基準で絞り込むため、前月・翌月に移動すると表示内容もその月基準に切り替わる。
 *  週バーからは除外されるが、showDayEvents（日別一覧）には isEventOnDate 経由で
 *  引き続き含まれる（renderCalendarGrid/renderCalendarList参照）。 */
function renderLongRunningEventsWidget(longRunningEvents) {
  const wrap = document.getElementById('long-running-events');
  if (!wrap) return;

  const monthStart = formatDateStr(new Date(calendarYear, calendarMonth, 1));
  const monthEnd   = formatDateStr(new Date(calendarYear, calendarMonth + 1, 0));

  const inMonth = longRunningEvents
    .filter(ev => ev.date <= monthEnd && getEventEnd(ev) >= monthStart)
    .sort((a, b) => getEventEnd(a).localeCompare(getEventEnd(b)) || a.date.localeCompare(b.date));

  if (inMonth.length === 0) {
    wrap.innerHTML = '';
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;

  const VISIBLE_COUNT = 4;
  const items = inMonth.map((ev, i) => {
    // 開催期間はいつ見ても「開始日〜終了日」を省略せず明記する（表示中の月より前に
    // 始まっている場合でも、いつからいつまでの開催かが一目で分かるようにするため）。
    const rangeLabel = `${formatShortDate(ev.date)}〜${formatShortDate(getEventEnd(ev))}`;
    const extraClass = i >= VISIBLE_COUNT ? ' long-running-item-extra' : '';
    return `<li class="long-running-item${extraClass}" onclick="openModal('${escapeHtml(String(ev.id))}')">
      <span class="long-running-item-title">${escapeHtml(ev.title)}</span>
      <span class="long-running-item-range">${escapeHtml(rangeLabel)}</span>
    </li>`;
  }).join('');

  const moreBtn = inMonth.length > VISIBLE_COUNT
    ? `<button type="button" class="long-running-more-btn" onclick="toggleLongRunningWidget()">すべて見る（他${inMonth.length - VISIBLE_COUNT}件）</button>`
    : '';

  wrap.innerHTML = `
    <div class="long-running-widget">
      <h3 class="long-running-widget-title">長期開催イベント</h3>
      <ul class="long-running-list">${items}</ul>
      ${moreBtn}
    </div>`;
}

/** 「すべて見る」クリック時：隠れていた項目を表示してボタン自体は消す。
 *  月移動・絞り込み変更で再描画されると折りたたみ状態に戻る（本日/今週の
 *  「さらに表示」と同じ挙動。collapseGridToOneRowのコメント参照）。 */
function toggleLongRunningWidget() {
  const widget = document.querySelector('#long-running-events .long-running-widget');
  if (!widget) return;
  widget.classList.add('expanded');
  const btn = widget.querySelector('.long-running-more-btn');
  if (btn) btn.hidden = true;
}

/* ============================================================
   カレンダー（PC: グリッド表示）
   ============================================================ */
/** @param {Array} [allFiltered] renderAll()から受け取れば再計算を省ける。 */
function renderCalendarGrid(allFiltered) {
  const wrap = document.getElementById('calendar-grid');
  if (!wrap) return;

  const filtered = allFiltered || getFilteredEvents();
  const today    = getTodayStr();
  const firstDay = new Date(calendarYear, calendarMonth, 1);
  const lastDay  = new Date(calendarYear, calendarMonth + 1, 0);
  const startCol = (firstDay.getDay() + 6) % 7;
  const total    = lastDay.getDate();
  const remaining = (7 - ((startCol + total) % 7)) % 7;

  // 1. 前月末〜当月〜次月頭の全セルを作る（週ごとのバー計算のため、jsDowも事前に持たせる）
  const cells = [];
  for (let i = startCol; i > 0; i--) {
    const d = new Date(calendarYear, calendarMonth, 1 - i);
    cells.push({ dateStr: formatDateStr(d), dayNum: d.getDate(), otherMonth: true, jsDow: d.getDay() });
  }
  for (let d = 1; d <= total; d++) {
    const dateObj = new Date(calendarYear, calendarMonth, d);
    cells.push({ dateStr: formatDateStr(dateObj), dayNum: d, otherMonth: false, jsDow: dateObj.getDay() });
  }
  for (let d = 1; d <= remaining; d++) {
    const dateObj = new Date(calendarYear, calendarMonth + 1, d);
    cells.push({ dateStr: formatDateStr(dateObj), dayNum: d, otherMonth: true, jsDow: dateObj.getDay() });
  }

  // 2. 単日イベント・複数日イベント(短期)・長期開催イベントの3種に分ける。
  //    長期開催イベントは週バーの対象から外し、renderLongRunningEventsWidgetで別枠表示する
  //    （日別一覧も通常イベントに揃え、長期開催は上の専用ウィジェットから開く）。
  const shortMultiDayEvents = filtered.filter(ev => isMultiDay(ev) && !isLongRunningEvent(ev));
  const longRunningEvents   = filtered.filter(isLongRunningEvent);
  const singleDayByDate = {};
  filtered.filter(ev => !isMultiDay(ev)).forEach(ev => {
    if (isHiddenOnSunday(ev, ev.date)) return;
    if (!singleDayByDate[ev.date]) singleDayByDate[ev.date] = [];
    singleDayByDate[ev.date].push(ev);
  });
  // 同日内の並びは登録順に依存させず、sameDayOrderCompareで公平化する
  // （どれがチップ表示され、どれが「他N件」に畳まれるかにも影響する）。
  Object.keys(singleDayByDate).forEach(dateStr => {
    singleDayByDate[dateStr].sort((a, b) => sameDayOrderCompare(a, b, today));
  });

  renderLongRunningEventsWidget(longRunningEvents);

  const BAR_HEIGHT = 18; // px（1レーンあたりの高さ。style.cssの.event-barと合わせること）
  let html = '';

  // 3. 週（7日）ごとに描画
  for (let w = 0; w < cells.length; w += 7) {
    const week      = cells.slice(w, w + 7);
    const weekStart = week[0].dateStr;
    const weekEnd   = week[6].dateStr;

    // この週にかかる複数日イベント(短期)のバー区間を計算
    const bars = [];
    shortMultiDayEvents.forEach(ev => {
      const evEnd = getEventEnd(ev);
      if (ev.date > weekEnd || evEnd < weekStart) return;
      const segStart = ev.date > weekStart ? ev.date : weekStart;
      const segEnd   = evEnd < weekEnd ? evEnd : weekEnd;
      let startCol2 = week.findIndex(c => c.dateStr === segStart);
      let endCol2   = week.findIndex(c => c.dateStr === segEnd);
      if (startCol2 === -1 || endCol2 === -1) return;

      // 学事日程（授業週等）は日曜日（列インデックス6）を非表示にする。日曜日だけの区間になった場合はバー自体を出さない
      if (endCol2 === 6 && isHiddenOnSunday(ev, week[6].dateStr)) endCol2 = 5;
      if (startCol2 > endCol2) return;

      bars.push({
        ev, startCol: startCol2, span: endCol2 - startCol2 + 1,
        continuesBefore: ev.date < weekStart,
        continuesAfter: evEnd > weekEnd
      });
    });

    // レーン割り当て（貪欲法。開始列が早い順に、重ならない最小のレーンへ）
    bars.sort((a, b) => a.startCol - b.startCol);
    const laneEndCols = [];
    bars.forEach(bar => {
      let lane = 0;
      while (lane < laneEndCols.length && laneEndCols[lane] >= bar.startCol) lane++;
      laneEndCols[lane] = bar.startCol + bar.span - 1;
      bar.lane = lane;
    });

    // レーン数はMAX_VISIBLE_WEEK_BAR_LANESで打ち切り、週の高さを安定させる。
    // 超過分(hiddenBars)は個別の週ポップアップを作らず、日単位の「他N件」に畳み込む（後述）。
    const visibleBars = bars.filter(bar => bar.lane < MAX_VISIBLE_WEEK_BAR_LANES);
    const hiddenBars   = bars.filter(bar => bar.lane >= MAX_VISIBLE_WEEK_BAR_LANES);

    // 列インデックス(0〜6)ごとに、レーン超過で非表示になった複数日イベントの件数を集計
    const hiddenMultiDayCountByCol = {};
    hiddenBars.forEach(bar => {
      for (let c = bar.startCol; c < bar.startCol + bar.span; c++) {
        hiddenMultiDayCountByCol[c] = (hiddenMultiDayCountByCol[c] || 0) + 1;
      }
    });

    // 列インデックス(0〜6)ごとに、その列に実際にかかっている複数日バー(表示上限内)の
    // 最大レーン数を集計。週全体で揃えると、バーが1本もかかっていない日まで
    // 一律に空いてしまうため、単日イベントの開始位置(margin-top)は列ごとの
    // 実使用レーン数だけを空けるようにする（グリッド自体の行の高さは、CSS Gridの
    // 既定挙動でその週内の一番背の高いセルに揃うため変わらない＝表示件数は増えない）。
    const maxLaneByCol = {};
    visibleBars.forEach(bar => {
      for (let c = bar.startCol; c < bar.startCol + bar.span; c++) {
        maxLaneByCol[c] = Math.max(maxLaneByCol[c] || 0, bar.lane + 1);
      }
    });

    // 日セルのHTML
    const dayCellsHtml = week.map((cell, colIdx) => {
      if (cell.otherMonth) {
        return `<div class="calendar-day other-month"><span class="day-num">${cell.dayNum}</span></div>`;
      }
      const holiday  = getHolidayName(cell.dateStr);
      const isToday  = cell.dateStr === today;
      const dayEvs   = singleDayByDate[cell.dateStr] || [];
      const classes  = ['calendar-day', isToday ? 'today' : '', holiday ? 'holiday' : '', cell.jsDow === 0 ? 'sunday' : '', cell.jsDow === 6 ? 'saturday' : ''].filter(Boolean).join(' ');
      const holidayTitle = holiday ? ` title="${escapeHtml(holiday)}"` : '';
      const holidayMark  = holiday ? `<span class="holiday-mark" title="${escapeHtml(holiday)}">(祝)</span>` : '';

      const maxShow = 3;
      const chips   = dayEvs.slice(0, maxShow).map(ev =>
        `<div class="day-event-chip ${categoryClass(ev.category)}" onclick="event.stopPropagation();openModal('${escapeHtml(String(ev.id))}')" title="${escapeHtml(ev.title)}">${escapeHtml(ev.title)}</div>`
      ).join('');
      // その日に存在するが画面上には表示されない件数（単日の超過分＋複数日バーのレーン超過分）を
      // 1つの「他N件」にまとめる。同じ日に「+N」が複数出ないようにするための統合カウント。
      const hiddenSingle = Math.max(0, dayEvs.length - maxShow);
      const hiddenMultiDay = hiddenMultiDayCountByCol[colIdx] || 0;
      const totalHidden = hiddenSingle + hiddenMultiDay;
      const moreBtn = totalHidden > 0
        ? `<div class="day-more" onclick="event.stopPropagation();showDayEvents('${cell.dateStr}')">他${totalHidden}件</div>`
        : '';
      const laneCountForCol = maxLaneByCol[colIdx] || 0;
      const dayEventsOffset = laneCountForCol > 0 ? `${laneCountForCol * BAR_HEIGHT + 6}px` : '';
      const dayEventsStyle = dayEventsOffset ? ` style="margin-top:${dayEventsOffset}"` : '';
      const hasAnyEvents = getCalendarDayEvents(cell.dateStr, filtered).length > 0;
      const dayNumClass = hasAnyEvents ? 'day-num day-num-clickable' : 'day-num';
      const dayNumClick = hasAnyEvents ? ` onclick="event.stopPropagation();showDayEvents('${cell.dateStr}')"` : '';
      const cellClickableClass = hasAnyEvents ? ' calendar-day-clickable' : '';
      const cellClick = hasAnyEvents ? ` onclick="handleCalendarDayCellClick(event, '${cell.dateStr}')"` : '';

      return `<div class="${classes}${cellClickableClass}" data-date="${cell.dateStr}"${holidayTitle}${cellClick}>${holidayMark}<span class="${dayNumClass}"${dayNumClick}>${cell.dayNum}</span><div class="day-events"${dayEventsStyle}>${chips}${moreBtn}</div></div>`;
    }).join('');

    // 複数日イベントのバーHTML（週の7列に対する絶対配置オーバーレイ。表示上限内のレーンのみ）
    // 開催期間(M/D〜M/D)は、バーの見た目の長さだけでは伝わりにくいため常にツールチップに、
    // かつ開始週のセグメント(continuesBeforeでない=前週から続いていない)にはタイトルの後ろに
    // 直接表示する。他の週にまたがるセグメントは同じ範囲の繰り返しになるためタイトルのみ。
    const barsHtml = visibleBars.map(bar => {
      const leftPct  = (bar.startCol / 7) * 100;
      const widthPct = (bar.span / 7) * 100;
      const topPx    = bar.lane * BAR_HEIGHT;
      const edgeClasses = [
        bar.continuesBefore ? 'bar-continues-before' : '',
        bar.continuesAfter ? 'bar-continues-after' : ''
      ].filter(Boolean).join(' ');
      const rangeText = `${formatShortDate(bar.ev.date)}〜${formatShortDate(getEventEnd(bar.ev))}`;
      const label = bar.continuesBefore ? escapeHtml(bar.ev.title) : `${escapeHtml(bar.ev.title)}（${rangeText}）`;
      return `<div class="event-bar ${categoryClass(bar.ev.category)} ${edgeClasses}" style="left:${leftPct}%;width:${widthPct}%;top:${topPx}px;" onclick="event.stopPropagation();openModal('${escapeHtml(String(bar.ev.id))}')" title="${escapeHtml(bar.ev.title)}（${rangeText}）">${label}</div>`;
    }).join('');
    const weekBarsHtml = visibleBars.length > 0 ? `<div class="week-bars">${barsHtml}</div>` : '';

    html += `<div class="calendar-week">${dayCellsHtml}${weekBarsHtml}</div>`;
  }

  wrap.innerHTML = html;
}

/* ============================================================
   カレンダー（スマホ: リスト表示）
   ============================================================ */
/** @param {Array} [allFiltered] renderAll()から受け取れば再計算を省ける。 */
function renderCalendarList(allFiltered) {
  const wrap = document.getElementById('calendar-list');
  if (!wrap) return;

  const filtered = allFiltered || getFilteredEvents();
  const today    = getTodayStr();
  const evByDate = {};

  // 表示中が「今月」の場合のみ、今日より前の日付は一覧から省く
  // （スマホ横幅の都合でリスト表示になった時、過ぎた日付を延々スクロールしなくて済むように。
  //  前月以前に移動した時は、その月の内容をそのまま全部見られるようにする）
  const jstToday = getTodayPartsJST();
  const isCurrentMonth = calendarYear === jstToday.year && calendarMonth === jstToday.month - 1;

  // 長期開催イベント(展示等)は、PC版のカレンダーグリッドと同様にリストからも除外し、
  // 別枠のrenderLongRunningEventsWidgetにまとめる（毎日同じ展示が延々表示され続けるのを防ぐ）。
  // showDayEvents（日クリック時の一覧）も通常イベントだけに揃え、長期開催は上の専用枠に分離する。
  renderLongRunningEventsWidget(filtered.filter(isLongRunningEvent));

  // 複数日イベント(短期)も、その月にかかる日すべてに表示する（isEventOnDateで判定）
  const totalDays = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  for (let d = 1; d <= totalDays; d++) {
    const dateStr = formatDateStr(new Date(calendarYear, calendarMonth, d));
    if (isCurrentMonth && dateStr < today) continue;
    const dayEvs = getCalendarDayEvents(dateStr, filtered)
      .sort((a, b) => compareEventsChronologically(a, b, today));
    if (dayEvs.length > 0) evByDate[dateStr] = dayEvs;
  }

  const dates = Object.keys(evByDate).sort();

  if (dates.length === 0) {
    wrap.innerHTML = `<div class="cal-list-month-empty">この月のイベントは0件です。</div>`;
    return;
  }

  let html = '';
  dates.forEach(dateStr => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj   = new Date(y, m - 1, d);
    const dow       = WEEKDAY_JP[dateObj.getDay()];
    const isToday   = dateStr === today;
    const dayEvs    = evByDate[dateStr];

    const visibleDayEvs = dayEvs.slice(0, MOBILE_CALENDAR_DAY_VISIBLE_COUNT);
    const items = visibleDayEvs.map(ev => {
      const rangeBadge = isMultiDay(ev)
        ? `<span class="cal-event-range-badge">${formatShortDate(ev.date)}〜${formatShortDate(ev.endDate)}</span>`
        : '';
      return `
      <button type="button" class="cal-list-event-item" onclick="openModal('${escapeHtml(String(ev.id))}')">
        <span class="cal-event-time">${escapeHtml(getEventTimeLabel(ev, true))}</span>
        <span class="cal-list-event-main">
          <span class="cal-event-title">${escapeHtml(ev.title)} ${rangeBadge}</span>
          ${getEventScope(ev) === 'schedule' && !ev.location ? '' : `<span class="cal-event-loc">${escapeHtml(getEventLocationLabel(ev))}</span>`}
        </span>
      </button>`;
    }).join('');
    const hiddenCount = Math.max(0, dayEvs.length - visibleDayEvs.length);
    const more = hiddenCount
      ? `<button type="button" class="cal-list-more" onclick="showDayEvents('${dateStr}')">この日のイベントをすべて見る</button>`
      : '';

    html += `
      <div class="cal-list-day ${isToday ? 'today' : ''} has-events" data-date="${dateStr}">
        <div class="cal-list-day-header">
          <div class="cal-list-date-circle">
            <span class="cal-date-num">${d}</span>
            <span class="cal-date-dow">${dow}</span>
          </div>
          <span class="day-label">${m}月${d}日（${dow}）</span>
          <span class="cal-event-count">${dayEvs.length}件</span>
        </div>
        <div class="cal-list-events">${items}${more}</div>
      </div>`;
  });

  wrap.innerHTML = html;
}

/* ============================================================
   カレンダーナビゲーション
   ============================================================ */
function updateCalendarTitle() {
  const el = document.getElementById('calendar-title');
  if (el) el.textContent = `${calendarYear}年 ${MONTH_NAMES[calendarMonth]}`;
}
function prevMonth() {
  calendarMonth--;
  if (calendarMonth < 0) { calendarMonth = 11; calendarYear--; }
  renderCalendar();
}
function nextMonth() {
  calendarMonth++;
  if (calendarMonth > 11) { calendarMonth = 0; calendarYear++; }
  renderCalendar();
}
/** 画面幅768px以下ではCSS側がグリッド版を隠してリスト版だけ表示する(.calendar-grid-view/
 *  .calendar-list-view)。表示されない方まで毎回描画するのは無駄なので、実際に見える方だけ
 *  描画する。 */
function isMobileCalendarLayout() {
  return window.matchMedia('(max-width: 768px)').matches;
}

let lastCalendarLayoutWasMobile = null;

/** @param {Array} [allFiltered] renderAll()から受け取れば再計算を省ける。 */
function renderCalendar(allFiltered) {
  updateCalendarTitle();
  lastCalendarLayoutWasMobile = isMobileCalendarLayout();
  if (lastCalendarLayoutWasMobile) {
    renderCalendarList(allFiltered);
  } else {
    renderCalendarGrid(allFiltered);
  }
}

/* ============================================================
   特定日のイベント一覧（「他N件」クリック時）
   ============================================================ */
/** PCのカレンダーセル背景クリック。子のイベント/ボタン操作は二重発火させない。 */
function handleCalendarDayCellClick(event, dateStr) {
  if (window.matchMedia('(max-width: 768px)').matches) return;
  if (event.target.closest('.day-event-chip, .day-more, .day-num-clickable, a, button, input, label')) return;
  showDayEvents(dateStr);
}

function showDayEvents(dateStr) {
  const today = getTodayStr();
  const filtered = getCalendarDayEvents(dateStr)
    .sort((a, b) => compareEventsChronologically(a, b, today));
  const dateDisp = formatDateDisplay(dateStr);
  if (filtered.length === 0) return;

  if (filtered.length === 1) {
    openModal(filtered[0].id);
    return;
  }

  const listHTML = filtered.map(ev => {
    const time = getEventTimeLabel(ev, true);
    const location = getEventLocationLabel(ev);
    return `<button type="button" class="day-event-list-item" onclick="openModal('${escapeHtml(String(ev.id))}')">
      <span class="day-event-list-time">${escapeHtml(time)}</span>
      <span class="day-event-list-content">
        <span class="day-event-list-topline">
          <span class="tag ${categoryClass(ev.category)}">${escapeHtml(categoryLabel(ev.category))}</span>
          ${isMultiDay(ev) ? `<span class="day-event-list-range">${escapeHtml(formatShortDate(ev.date))}〜${escapeHtml(formatShortDate(getEventEnd(ev)))}</span>` : ''}
        </span>
        <strong class="day-event-list-title">${escapeHtml(ev.title)}</strong>
        ${getEventScope(ev) === 'schedule' && !ev.location ? '' : `<span class="day-event-list-location">📍 ${escapeHtml(location)}</span>`}
      </span>
    </button>`;
  }).join('');

  const modal = document.getElementById('event-modal');
  if (modal) {
    modal.classList.remove('is-schedule');
    modal.querySelector('.schedule-detail-note')?.remove();
    const primaryActions = modal.querySelector('.modal-primary-actions');
    if (primaryActions) primaryActions.hidden = true;
  }
  document.getElementById('modal-title').textContent = `${dateDisp} のイベント（${filtered.length}件）`;
  document.getElementById('modal-tags').innerHTML = '';
  document.getElementById('modal-detail-content').innerHTML = `<div class="day-event-list">${listHTML}</div>`;
  const dayResult = document.getElementById('modal-result');
  if (dayResult) dayResult.innerHTML = '';
  const reactions = document.getElementById('modal-reactions');
  if (reactions) reactions.innerHTML = '';
  const shareActions = document.getElementById('modal-share-actions');
  if (shareActions) shareActions.innerHTML = '';
  const descSection = document.getElementById('modal-desc-section');
  if (descSection) descSection.style.display = 'none';
  const descText = document.getElementById('modal-desc-text');
  if (descText) descText.textContent = '';
  const footerSection = document.getElementById('modal-footer-section');
  if (footerSection) footerSection.style.display = 'none';
  activateModal();
}

/* ============================================================
   モーダル（イベント詳細）
   ============================================================ */
/** モーダルを開いた時点のフォーカス位置を覚えておき（closeModalで復帰させるため）、
 *  モーダル内に一旦フォーカスを移す（キーボード操作でモーダルの中から始められるように）。 */
let modalTriggerElement = null;
function activateModal() {
  modalTriggerElement = document.activeElement;
  document.getElementById('event-modal').classList.add('active');
  document.body.style.overflow = 'hidden';
  // setTimeoutで1テック遅らせる。ボタンのクリック起因で開いた場合、ブラウザがクリック処理の
  // 一環として発火元のボタンへフォーカスを戻す挙動があり、同期的にfocus()するとそれに上書きされるため。
  setTimeout(() => {
    const closeBtn = document.querySelector('#event-modal .modal-close');
    if (closeBtn) closeBtn.focus();
  }, 0);
}

/**
 * イベントカードの「詳細を見る」はクロール可能な実リンク（href=個別ページURL）だが、
 * JS有効時はクリックを横取りしてモーダルを開く（ページ遷移せず素早く見られる既存UXを維持）。
 * JSが動かない・無効な環境やクローラーには、hrefの通常リンクとしてそのまま機能する。
 */
function handleDetailLinkClick(e, eventId) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return true; // 新規タブ等の意図的操作は妨げない
  // モーダルが存在しないページ（個別イベントページ自身。関連イベント欄はここでカードを再利用する）では
  // 通常のリンク遷移に任せる。そのイベント自身の個別ページへ実際に移動するのが正しい挙動のため。
  if (!document.getElementById('event-modal')) return true;
  e.preventDefault();
  openModal(eventId);
  return false;
}

function openModal(eventId) {
  const allEvents = typeof EVENTS !== 'undefined' ? EVENTS : [];
  // String() で統一比較（HTML onclick から渡ると常に文字列になるため）
  const ev = allEvents.find(e => String(e.id) === String(eventId));
  if (!ev) return;

  document.getElementById('modal-title').textContent = ev.title;

  // タグ
  document.getElementById('modal-tags').innerHTML = `
    ${endedTagHTML(ev)}
    <span class="tag ${categoryClass(ev.category)}">${categoryLabel(ev.category)}</span>
    <span class="tag ${feeClass(ev.feeType)}">${escapeHtml(ev.feeText || feeLabel(ev.feeType))}</span>`;

  // 詳細グリッド
  document.getElementById('modal-detail-content').innerHTML = `
    <div class="modal-detail-item">
      <span class="modal-detail-label">日付</span>
      <span class="modal-detail-value">${formatEventDateDisplay(ev)}</span>
    </div>
    <div class="modal-detail-item">
      <span class="modal-detail-label">時間</span>
      <span class="modal-detail-value">${escapeHtml(getEventTimeLabel(ev))}</span>
    </div>
    <div class="modal-detail-item">
      <span class="modal-detail-label">場所</span>
      <span class="modal-detail-value">${escapeHtml(getEventLocationLabel(ev))}</span>
    </div>
    <div class="modal-detail-item">
      <span class="modal-detail-label">キャンパス区分</span>
      <span class="modal-detail-value">${campusLabel(ev.campus)}</span>
    </div>
    <div class="modal-detail-item">
      <span class="modal-detail-label">主催団体</span>
      <span class="modal-detail-value">${organizerHTML(ev)}</span>
    </div>
    ${ev.performers?.length ? `<div class="modal-detail-item">
      <span class="modal-detail-label">出演団体</span>
      <span class="modal-detail-value">${performersHTML(ev)}</span>
    </div>` : ''}
    <div class="modal-detail-item">
      <span class="modal-detail-label">対象者</span>
      <span class="modal-detail-value">${targetLabel(ev.target)}</span>
    </div>
    <div class="modal-detail-item">
      <span class="modal-detail-label">参加費</span>
      <span class="modal-detail-value">${escapeHtml(ev.feeText || feeLabel(ev.feeType))}</span>
    </div>`;

  const modalResult = document.getElementById('modal-result');
  if (modalResult) modalResult.innerHTML = typeof wcResultCardHTML === 'function' ? wcResultCardHTML(ev) : '';

  const reactions = document.getElementById('modal-reactions');
  if (reactions) reactions.innerHTML = createReactionButtonsHTML(ev);
  refreshLiveReactionCounts([ev.id]);

  // カレンダー追加・シェア
  const shareActions = document.getElementById('modal-share-actions');
  if (shareActions) shareActions.innerHTML = createModalShareActionsHTML(ev);

  // 説明
  const descSection = document.getElementById('modal-desc-section');
  descSection.style.display = ev.description ? '' : 'none';
  document.getElementById('modal-desc-text').textContent = ev.description || '';

  // フッター（外部リンク・最終更新）
  const footerSection = document.getElementById('modal-footer-section');
  footerSection.style.display = '';
  document.getElementById('modal-updated').textContent = ev.lastUpdated ? `最終更新: ${ev.lastUpdated}` : '';
  const extLink = document.getElementById('modal-ext-link');
  if (ev.externalUrl) {
    extLink.href           = ev.externalUrl;
    extLink.style.display  = '';
    extLink.textContent    = '公式サイトを見る ↗';
  } else {
    extLink.style.display  = 'none';
  }
  const regLink = document.getElementById('modal-reg-link');
  if (ev.registrationUrl) {
    regLink.href           = ev.registrationUrl;
    regLink.style.display  = '';
  } else {
    regLink.style.display  = 'none';
  }

  activateModal();
}

/** モーダルを閉じる。開く前にフォーカスがあった要素に戻す（キーボード・スクリーンリーダー利用者向け）。 */
function closeModal() {
  document.getElementById('event-modal').classList.remove('active');
  document.body.style.overflow = '';
  document.getElementById('modal-desc-section').style.display    = '';
  document.getElementById('modal-footer-section').style.display  = '';
  if (modalTriggerElement && typeof modalTriggerElement.focus === 'function') {
    modalTriggerElement.focus();
  }
  modalTriggerElement = null;
}

/* ============================================================
   イベントの複数選択（一括カレンダー追加）
   ============================================================ */
const selectedEventIds = new Set();

function toggleEventSelection(eventId, checked) {
  const id = String(eventId);
  if (checked) selectedEventIds.add(id);
  else selectedEventIds.delete(id);
  renderSelectionBar();
}

function clearEventSelection() {
  selectedEventIds.clear();
  document.querySelectorAll('.event-card-select input[type="checkbox"]').forEach(cb => { cb.checked = false; });
  renderSelectionBar();
}

function renderSelectionBar() {
  const bar = document.getElementById('selection-bar');
  if (!bar) return;
  const count = selectedEventIds.size;
  if (count === 0) {
    bar.classList.remove('active');
    bar.innerHTML = '';
    return;
  }
  bar.classList.add('active');
  bar.innerHTML = `
    <span class="selection-bar-count">${count}件選択中</span>
    <button type="button" class="btn btn-enjy btn-sm" onclick="downloadIcsForSelectedEvents()">📅 選択したイベントをカレンダーに追加</button>
    <button type="button" class="btn btn-ghost btn-sm" onclick="clearEventSelection()">選択を解除</button>`;
}

/* ============================================================
   カレンダー追加（.ics ダウンロード）・SNSシェア
   ============================================================ */
function pad2(n) { return String(n).padStart(2, '0'); }

function addOneDay(dateStr) {
  return addDaysToDateStr(dateStr, 1);
}

function icsDateTime(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!timeStr) return `${y}${pad2(m)}${pad2(d)}`;
  const [hh, mm] = timeStr.split(':').map(Number);
  return `${y}${pad2(m)}${pad2(d)}T${pad2(hh)}${pad2(mm)}00`;
}

/** 日付+時刻に分単位を加算し、日をまたぐ場合はdateStrも繰り上げる。 */
function addMinutesToDateTime(dateStr, timeStr, minutes) {
  const [hh, mm] = timeStr.split(':').map(Number);
  const total = hh * 60 + mm + minutes;
  const dayOffset = Math.floor(total / (24 * 60));
  const minuteOfDay = ((total % (24 * 60)) + (24 * 60)) % (24 * 60);
  return {
    date: addDaysToDateStr(dateStr, dayOffset),
    time: `${pad2(Math.floor(minuteOfDay / 60))}:${pad2(minuteOfDay % 60)}`
  };
}

/** カレンダーサービスには終了時刻が必要なため、未定の場合のみ開始2時間後を技術上の仮値にする。
 *  画面・説明文には必ず「終了時刻未定」と明記し、確定情報のようには見せない。 */
function assumedEndDateTime(ev, endDate) {
  if (ev.endTime) return { date: endDate, time: ev.endTime, assumed: false };
  const fallback = addMinutesToDateTime(endDate, ev.startTime, 120);
  return { ...fallback, assumed: true };
}

function calendarDescription(ev) {
  const base = ev.description || '';
  const note = ev.startTime && !ev.endTime
    ? '※終了時刻は未定です。カレンダー上の終了時刻は開始2時間後を仮設定しています。'
    : '';
  return [base, note].filter(Boolean).join('\n\n');
}

function icsTimestampUTC() {
  const d = new Date();
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`;
}

function escapeIcsText(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** イベント1件分のVEVENTブロックの行配列を作る */
function buildIcsVeventLines(ev) {
  const endDate = getEventEnd(ev);
  let dtStartLine, dtEndLine;
  if (ev.startTime) {
    dtStartLine = `DTSTART;TZID=Asia/Tokyo:${icsDateTime(ev.date, ev.startTime)}`;
    const end = assumedEndDateTime(ev, endDate);
    dtEndLine   = `DTEND;TZID=Asia/Tokyo:${icsDateTime(end.date, end.time)}`;
  } else {
    dtStartLine = `DTSTART;VALUE=DATE:${icsDateTime(ev.date)}`;
    dtEndLine   = `DTEND;VALUE=DATE:${icsDateTime(addOneDay(endDate))}`;
  }

  return [
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(ev.id)}@wasedacalendar.com`,
    `DTSTAMP:${icsTimestampUTC()}`,
    dtStartLine,
    dtEndLine,
    `SUMMARY:${escapeIcsText(ev.title)}`,
    `DESCRIPTION:${escapeIcsText(calendarDescription(ev))}`,
    `LOCATION:${escapeIcsText(ev.location || campusLabel(ev.campus))}`,
    'END:VEVENT'
  ];
}

/** イベント配列を1つの.icsファイルとしてダウンロード（Google/Apple/Outlookカレンダーに追加用） */
function downloadIcsForEvents(events, filename) {
  if (!events.length) return;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Waseda Calendar//JP',
    'CALSCALE:GREGORIAN',
    ...events.flatMap(buildIcsVeventLines),
    'END:VCALENDAR'
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** イベントを.icsファイルとしてダウンロード（Google/Apple/Outlookカレンダーに追加用） */
function downloadIcsForEvent(eventId) {
  const allEvents = typeof EVENTS !== 'undefined' ? EVENTS : [];
  const ev = allEvents.find(e => String(e.id) === String(eventId));
  if (!ev) return;
  downloadIcsForEvents([ev], `${ev.id}.ics`);
  trackEvent('event_ics_download', { event_id: eventId });
}

/** 選択中の複数イベントを1つの.icsファイルとしてダウンロード */
function downloadIcsForSelectedEvents() {
  const allEvents = typeof EVENTS !== 'undefined' ? EVENTS : [];
  const events = allEvents.filter(e => selectedEventIds.has(String(e.id)));
  if (!events.length) return;
  downloadIcsForEvents(events, `wasedacalendar-events-${events.length}.ics`);
}

/** Googleカレンダーの「予定作成」テンプレートURLを組み立てる（1クリック追加用） */
function buildGoogleCalendarUrl(ev) {
  const endDate = getEventEnd(ev);
  let datesParam;
  if (ev.startTime) {
    const end = assumedEndDateTime(ev, endDate);
    datesParam = `${icsDateTime(ev.date, ev.startTime)}/${icsDateTime(end.date, end.time)}`;
  } else {
    datesParam = `${icsDateTime(ev.date)}/${icsDateTime(addOneDay(endDate))}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title || '',
    dates: datesParam,
    details: calendarDescription(ev),
    location: ev.location || campusLabel(ev.campus),
    ctz: 'Asia/Tokyo'
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** イベント個別ページの絶対URL（SNSシェア・パーマリンクに使用）。
 *  静的プリレンダリング済みの個別ページ（scripts/generate-event-pages.js が生成）を指す。
 *  URL形式を変える場合は、あちらのスクリプトと event-page.js のURL生成箇所も合わせて変更すること。 */
function buildEventPageUrl(ev) {
  return `https://wasedacalendar.com/event/${encodeURIComponent(ev.id)}.html`;
}

function shareEventOnLine(eventId) {
  const allEvents = typeof EVENTS !== 'undefined' ? EVENTS : [];
  const ev = allEvents.find(e => String(e.id) === String(eventId));
  if (!ev) return;
  const text = `${ev.title} | Waseda Calendar`;
  const url  = buildEventPageUrl(ev);
  window.open(`https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  trackEvent('event_share_line', { event_id: eventId });
}

function shareEventOnX(eventId) {
  const allEvents = typeof EVENTS !== 'undefined' ? EVENTS : [];
  const ev = allEvents.find(e => String(e.id) === String(eventId));
  if (!ev) return;
  const text = `${ev.title} | Waseda Calendar`;
  const url  = buildEventPageUrl(ev);
  window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank', 'noopener,noreferrer');
  trackEvent('event_share_x', { event_id: eventId });
}

function createModalShareActionsHTML(ev) {
  const id = escapeHtml(String(ev.id));
  const webShareBtn = (typeof navigator !== 'undefined' && navigator.share)
    ? `<button type="button" class="btn btn-ghost btn-sm" onclick="shareEventViaWebShare('${id}')">📤 共有</button>`
    : '';
  return `
    <a class="btn btn-ghost btn-sm" href="${escapeHtml(buildGoogleCalendarUrl(ev))}" target="_blank" rel="noopener noreferrer" onclick="trackEvent('event_calendar_add', {event_id: '${id}'})">📅 Googleカレンダーに追加</a>
    <button type="button" class="btn btn-ghost btn-sm" onclick="downloadIcsForEvent('${id}')">⬇️ カレンダーファイル(.ics)を保存</button>
    <a class="btn btn-ghost btn-sm" href="${escapeHtml(buildEventPageUrl(ev))}">🔗 個別ページを開く</a>
    <button type="button" class="btn btn-ghost btn-sm" onclick="copyEventUrl('${id}', this)">📋 URLをコピー</button>
    ${webShareBtn}
    <button type="button" class="btn btn-ghost btn-sm" onclick="generatePostImageForEvent('${id}')">🖼️ 投稿用画像を生成</button>
    <button type="button" class="btn btn-ghost btn-sm" onclick="shareEventOnLine('${id}')">LINEで共有</button>
    <button type="button" class="btn btn-ghost btn-sm" onclick="shareEventOnX('${id}')">Xで共有</button>`;
}

/** スクリーンリーダー向けの一時的な通知用領域を必要時に作って使い回す（視覚的には非表示）。 */
function announceShareStatus(message) {
  let region = document.getElementById('sr-announce-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'sr-announce-region';
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('role', 'status');
    Object.assign(region.style, {
      position: 'absolute', width: '1px', height: '1px', overflow: 'hidden',
      clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap'
    });
    document.body.appendChild(region);
  }
  region.textContent = '';
  // 同じ文言が連続すると読み上げられないブラウザがあるため、一旦空にしてから少し遅らせて設定する
  setTimeout(() => { region.textContent = message; }, 50);
}

/** イベント個別ページのURLをクリップボードにコピーする。Clipboard API未対応環境向けのフォールバックも用意。 */
async function copyEventUrl(eventId, btnEl) {
  const allEvents = typeof EVENTS !== 'undefined' ? EVENTS : [];
  const ev = allEvents.find(e => String(e.id) === String(eventId));
  if (!ev) return;
  const url = buildEventPageUrl(ev);
  const originalText = btnEl ? btnEl.textContent : '';
  if (btnEl) btnEl.disabled = true;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (!ok) throw new Error('execCommand copy failed');
    }
    announceShareStatus('URLをコピーしました');
    if (btnEl) btnEl.textContent = '✅ コピーしました';
    trackEvent('event_url_copy', { event_id: eventId });
  } catch (err) {
    announceShareStatus('URLをコピーできませんでした。アドレスバーからコピーしてください。');
    if (btnEl) btnEl.textContent = '⚠️ コピー失敗';
  } finally {
    if (btnEl) {
      setTimeout(() => {
        btnEl.textContent = originalText;
        btnEl.disabled = false;
      }, 1800);
    }
  }
}

/** 対応端末ではOSネイティブの共有シートを開く（ボタン自体、非対応環境では描画されない）。 */
async function shareEventViaWebShare(eventId) {
  if (!navigator.share) return;
  const allEvents = typeof EVENTS !== 'undefined' ? EVENTS : [];
  const ev = allEvents.find(e => String(e.id) === String(eventId));
  if (!ev) return;
  try {
    await navigator.share({
      title: `${ev.title} | Waseda Calendar`,
      text: ev.title,
      url: buildEventPageUrl(ev)
    });
    trackEvent('event_web_share', { event_id: eventId });
  } catch (err) {
    if (err && err.name !== 'AbortError') {
      announceShareStatus('共有に失敗しました。');
    }
  }
}

/* ============================================================
   構造化データ（schema.org/Event） SEO用
   ============================================================ */
/** キャンパスごとの所在地（早稲田大学公式サイト記載の住所。場所が定まらない区分は含めない） */
const CAMPUS_ADDRESS = {
  waseda:      { addressRegion: '東京都', addressLocality: '新宿区', streetAddress: '西早稲田1-6-1' },
  toyama:      { addressRegion: '東京都', addressLocality: '新宿区', streetAddress: '戸山1-24-1' },
  nishiwaseda: { addressRegion: '東京都', addressLocality: '新宿区', streetAddress: '大久保3-4-1' },
  tokorozawa:  { addressRegion: '埼玉県', addressLocality: '所沢市', streetAddress: '三ヶ島2-579-15' }
};

/**
 * schema.org/Event のJSON-LDを組み立てる。ホームページの一覧用と、イベント個別ページ用の
 * 両方から呼ばれる共有関数（pageUrlを省略するとホームページURLになる）。
 * 画面に表示していない・確認できない情報（不明な参加費を無料扱いにする等）は入れない。
 */
function buildEventJsonLd(ev, pageUrl) {
  const url = pageUrl || 'https://wasedacalendar.com/';
  const isOnline = ev.campus === 'online';
  const campusAddress = CAMPUS_ADDRESS[ev.campus];
  const isPerformance = ev.category === 'music' || ev.category === 'theater';

  const data = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: ev.title,
    url,
    startDate: ev.startTime ? `${ev.date}T${ev.startTime}:00+09:00` : ev.date,
    endDate: ev.endTime ? `${getEventEnd(ev)}T${ev.endTime}:00+09:00` : (ev.endDate || undefined),
    eventAttendanceMode: isOnline
      ? 'https://schema.org/OnlineEventAttendanceMode'
      : 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: isOnline
      ? { '@type': 'VirtualLocation', url: ev.externalUrl || url }
      : {
          '@type': 'Place',
          name: ev.location || campusLabel(ev.campus),
          address: campusAddress ? { '@type': 'PostalAddress', addressCountry: 'JP', ...campusAddress } : { '@type': 'PostalAddress', addressCountry: 'JP' }
        },
    image: ev.imageUrl || 'https://wasedacalendar.com/assets/og-image.png',
    description: ev.description || ev.title,
    organizer: {
      '@type': 'Organization',
      name: ev.organizer || 'Waseda Calendar',
      url: ev.externalUrl || url
    },
    performer: isPerformance
      ? { '@type': 'PerformingGroup', name: ev.organizer || 'Waseda Calendar' }
      : undefined
  };

  // 参加費が「無料」と明確に分かっている場合のみofferを載せる。有料・不明な場合は金額を推測しない
  // （offersを付けた上でpriceだけ空にすると、Search Consoleで「price」欠落として警告される）
  if (ev.feeType === 'free') {
    data.offers = {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'JPY',
      availability: 'https://schema.org/InStock',
      validFrom: ev.lastUpdated ? `${ev.lastUpdated}T00:00:00+09:00` : undefined,
      url
    };
  }

  return data;
}

/** 公開済み・本日以降のイベントをJSON-LDとして<head>に埋め込む（検索エンジン向け） */
function injectEventsJsonLd() {
  const upcoming = getPublishedEvents()
    .filter(ev => getEventEnd(ev) >= getTodayStr())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 20);

  let script = document.getElementById('events-jsonld');
  if (!script) {
    script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'events-jsonld';
    document.head.appendChild(script);
  }
  // map(buildEventJsonLd) だと map が渡す第2引数(index)がpageUrlに紛れ込むため、明示的に1引数で呼ぶ
  script.textContent = JSON.stringify(upcoming.map(ev => buildEventJsonLd(ev, buildEventPageUrl(ev))));
}

/* ============================================================
   まとめて再描画
   ============================================================ */
/**
 * Home cards use CSS Grid auto-layout instead of saved "large/medium/small" preferences.
 * Recompute initial row height when the content is rendered. Window resize and user
 * "show more" still use the existing collapseGridToOneRow implementation.
 */
function refreshHomeCardLayout() {
  document.querySelectorAll('#today-events, #upcoming-events').forEach(container => {
    const grid = container.querySelector('.events-grid');
    if (!grid) return;
    // Old grid density classes or persisted user preferences must not constrain widths.
    grid.classList.remove('density-small', 'density-medium');
    grid.dataset.expanded = 'false';
    collapseGridToOneRow(container);
  });
}

function getInitiallyVisibleCardIds(containerId) {
  const container = document.getElementById(containerId);
  const section = container?.closest('section');
  const body = section?.querySelector('[id$="-body"]');
  if (body?.hidden) return [];
  const grid = container?.querySelector('.events-grid');
  if (!grid) return [];
  const cards = Array.from(grid.querySelectorAll('.event-card[data-id]')).filter(card => !card.hidden);
  if (grid.dataset.expanded === 'true' || !grid.style.maxHeight) return cards.map(card => card.dataset.id);
  const maxHeight = parseFloat(grid.style.maxHeight) || 0;
  const firstTop = cards[0]?.offsetTop || 0;
  return cards
    .filter(card => (card.offsetTop - firstTop) < maxHeight)
    .map(card => card.dataset.id);
}

function renderAll() {
  // 絞り込みは1回だけ計算して各区画に使い回す。リアクション実数は初期表示で実際に
  // 見えているカードだけ取得し、「さらに表示」を開いた時に残りを取得する。
  const filteredEvents = getFilteredEvents();
  renderTodayEvents(filteredEvents);
  renderUpcomingEvents(filteredEvents);
  renderCalendar(filteredEvents);
  injectEventsJsonLd();
  refreshHomeCardLayout();
  renderSelectionBar();
  requestAnimationFrame(() => {
    const ids = [...new Set([
      ...getInitiallyVisibleCardIds('today-events'),
      ...getInitiallyVisibleCardIds('upcoming-events')
    ])];
    refreshLiveReactionCounts(ids);
  });
  // スマホ版v2（mobile-home.js）への描画完了の通知。受け手は renderAll を呼ばない（ループしない）。
  document.dispatchEvent(new Event('wc:rendered'));
}

/* ============================================================
   スムーズスクロール
   ============================================================ */
function scrollToSection(id) {
  const el = document.getElementById(id);
  if (el) {
    // 「本日のイベントを見る」等、このセクションを名指しする導線は中身を見せるのが目的
    // なので、折りたたまれていれば先に展開してからスクロールする。
    const toggle = el.querySelector('.section-title-toggle[aria-expanded="false"]');
    if (toggle) toggle.click();
    el.scrollIntoView({ behavior: 'smooth' });
  }
  document.getElementById('mobile-nav')?.classList.remove('open');
}

/* ============================================================
   ハンバーガーメニュー
   ============================================================ */
function setupHamburger() {
  const btn = document.getElementById('hamburger-btn');
  const nav = document.getElementById('mobile-nav');
  if (!btn || !nav) return;

  btn.addEventListener('click', () => { nav.classList.toggle('open'); });

  document.addEventListener('click', (e) => {
    if (!btn.contains(e.target) && !nav.contains(e.target)) {
      nav.classList.remove('open');
    }
  });
}

/* ============================================================
   絞り込みイベントリスナー
   ============================================================ */
function setupFilters() {
  const applyBtn    = document.getElementById('filter-apply');
  const resetBtn    = document.getElementById('filter-reset');
  const keywordInput = document.getElementById('filter-keyword');

  if (applyBtn)     applyBtn.addEventListener('click', () => { readFilters(); trackCalendarSearchApply(); renderAll(); });
  if (resetBtn)     resetBtn.addEventListener('click', resetFilters);
  if (keywordInput) keywordInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { readFilters(); trackCalendarSearchApply(); renderAll(); }
  });
}

/** 絞り込みパネルの開閉（CSSは filter-toggle の aria-expanded 属性を見て折りたたむため
 *  （PC/モバイル共通、style.css参照）、ここではその属性を反転させるだけでよい） */
function setupFilterToggle() {
  const toggleBtn = document.getElementById('filter-toggle');
  if (!toggleBtn) return;
  toggleBtn.addEventListener('click', () => {
    const expanded = toggleBtn.getAttribute('aria-expanded') === 'true';
    toggleBtn.setAttribute('aria-expanded', String(!expanded));
  });
}

/** 本日/今週開催セクションの開閉。ボタンが見出し(h2)の中にあり隣にbody divが
 *  並んでいない構造のため、filter-toggleと違いCSSの隣接セレクタだけでは開閉できず、
 *  hidden属性をJS側で直接付け外しする。初期状態は（HTML側で最初からhidden属性が
 *  付いているため）折りたたみ＝非表示で、JS実行前からその見た目になりチラつかない。
 *  展開時は、折りたたみ中に絞り込み変更等で中身が再描画されていた場合に備えて
 *  collapseGridToOneRowを呼び直す（非表示(display:none)の間はoffsetHeightが常に0に
 *  なり、「さらに表示」の1行判定を正しく測れないため）。 */
function setupSectionToggle(toggleId, bodyId) {
  const toggleBtn = document.getElementById(toggleId);
  const body = document.getElementById(bodyId);
  if (!toggleBtn || !body) return;
  const sectionEl = toggleBtn.closest('section');
  toggleBtn.addEventListener('click', () => {
    const expanded = toggleBtn.getAttribute('aria-expanded') === 'true';
    const willExpand = !expanded;
    toggleBtn.setAttribute('aria-expanded', String(willExpand));
    body.hidden = !willExpand;
    if (willExpand && sectionEl) {
      requestAnimationFrame(() => {
        collapseGridToOneRow(sectionEl);
        const eventContainer = sectionEl.querySelector('#today-events, #upcoming-events');
        if (eventContainer?.id) refreshLiveReactionCounts(getInitiallyVisibleCardIds(eventContainer.id));
      });
    }
  });
}

/* ============================================================
   モーダル: オーバーレイクリック / Escで閉じる
   ============================================================ */
function setupModal() {
  const overlay = document.getElementById('event-modal');
  if (!overlay) return;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (!overlay.classList.contains('active')) return;
    if (e.key === 'Escape') { closeModal(); return; }
    // Tabキーでのフォーカスをモーダル内に閉じ込める（モーダル表示中に背後のページへフォーカスが漏れないように）
    if (e.key !== 'Tab') return;
    const focusable = overlay.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last  = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

/* ============================================================
   初期化
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  const todayJst = getTodayPartsJST();
  calendarYear   = todayJst.year;
  calendarMonth  = todayJst.month - 1;

  setupHamburger();
  setupScopeToggle();
  setupFilters();
  setupFilterToggle();
  setupSectionToggle('today-toggle', 'today-body');
  setupSectionToggle('upcoming-toggle', 'upcoming-body');
  setupModal();
  renderAll();

  // 画面幅が変わると1行に入るカード枚数（＝1行の高さ）も変わるため、折りたたみ中の
  // セクションだけ高さを測り直す（展開済みのセクションはそのまま維持する）
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      document.querySelectorAll('#today-events, #upcoming-events').forEach(collapseGridToOneRow);
      // グリッド版⇔リスト版の表示切替の閾値をまたいだ時だけ、まだ描画していない方を描画する
      if (isMobileCalendarLayout() !== lastCalendarLayoutWasMobile) renderCalendar();
    }, 200);
  });
});
