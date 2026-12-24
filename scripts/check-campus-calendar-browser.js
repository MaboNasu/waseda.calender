'use strict';
// GitHub Actions installs Playwright into a temporary directory; no site dependency.
// 2026-12-23 画面の作り直し（日付ボタン・開館状況のタブ・キャンパス／種類のボタン・検索）に合わせて書き直し。
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:8765';
(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    for (const width of [320,375,390,768,1280]) {
      const page = await browser.newPage({viewport:{width,height:900},serviceWorkers:"block"});
      const errors = [];
      page.on('pageerror',err=>errors.push(err.message));
      // Tests use only repository resources; avoid requests to analytics, fonts and Firebase.
      await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      const setDate = async (d) => { await page.locator('#cc-date').fill(d); await page.locator('#cc-date').dispatchEvent('change'); };
      const rows = () => page.locator('#cc-results .cc-service');
      await page.goto(origin+'/campus-calendar.html?date=2026-12-24');
      // 図書館6館＋施設35件。予定のない施設は出さない
      assert.equal(await rows().count(),41);
      assert.equal(await page.locator('#cc-results .cc-status-unknown').count(),0);
      assert.equal(await page.locator('#cc-strip .ccp-day').count(),15);
      assert.equal(await page.locator('#cc-academic-list').getByText('冬季休業').count(),1);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px overflow');
      const overflow=await page.locator('.ccp-filters, .ccp-list, .ccp-status, .ccp-bar, .ccp-days-in').evaluateAll(els=>els.filter(e=>e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left < -1).map(e=>e.className));
      assert.deepEqual(overflow,[]);
      // 種類・キャンパスのボタン
      await page.locator('#cc-category [data-category="coop"]').click();
      assert.equal(await rows().count(),27);
      await page.locator('#cc-campus [data-campus="所沢"]').click();
      assert.equal(await rows().count(),3);
      assert.equal(await page.locator('[data-facility="coop-25"] .cc-status').textContent(),'休業');
      await page.locator('#cc-category [data-category="library"]').click();
      await page.locator('#cc-campus [data-campus="戸山"]').click();
      assert.equal(await rows().count(),1);
      // 日付を変える
      await setDate('2026-12-25');
      assert.equal(await page.locator('[data-facility="toyama"] .cc-status').textContent(),'休館・休室');
      await setDate('2027-01-06');
      assert.equal(await page.locator('[data-facility="toyama"] .cc-status').textContent(),'9:00–22:00');
      // その日に予定のない種類・キャンパスのボタンは出さない（2/1 は生協の予定なし）
      await page.locator('#cc-category [data-category=""]').click();
      await page.locator('#cc-campus [data-campus=""]').click();
      await setDate('2027-02-01');
      assert.equal(await rows().count(),6);
      assert.equal(await page.locator('#cc-category [data-category="coop"]').count(),0);
      assert.equal(await page.locator('#cc-campus [data-campus="西早稲田"]').count(),0);
      // PCルームの公式リンク
      await setDate('2026-12-26');
      await page.locator('#cc-category [data-category="pc"]').click();
      assert.equal(await page.locator('[data-facility="pc-west"] .cc-status').textContent(),'1〜7限 利用不可');
      assert((await page.locator('[data-facility="pc-west"] a').getAttribute('href')).endsWith('1798210800'));
      await page.locator('#cc-category [data-category=""]').click();
      // 開館状況のタブ：休業・休館だけにすると、開いている施設は出ない
      await setDate('2026-12-25');
      await page.locator('#cc-stat [data-view="rest"]').click();
      assert.equal(await page.locator('#cc-results .cc-status-scheduled').count(),0);
      assert.equal(await rows().count(),37);
      await page.locator('#cc-stat [data-view=""]').click();
      // 検索
      await page.locator('#cc-q').fill('中央図書館');
      assert.equal(await rows().count(),1);
      await page.locator('#cc-q').fill('');
      // 日付ボタン（今日の前後）
      await page.locator('#cc-strip .ccp-day').nth(1).click();
      assert.equal(await page.locator('#cc-strip [aria-pressed="true"]').count(),1);
      assert(await page.locator('#cc-date').inputValue());
      assert.deepEqual(errors,[]);
      // トップ：学事日程を選ぶと、選んだ日の学内施設の欄が出る（2026-12-23）
      await page.goto(origin+'/?date=2026-12-24');
      assert.equal(await page.locator('#cc-home-panel:not([hidden])').count(),0);
      await page.locator('.scope-btn[data-scope="schedule"]').click();
      const panel=page.locator('#cc-home-panel');
      await panel.waitFor({state:'visible'});
      assert((await panel.locator('h3').innerText()).includes('の学内施設'));
      assert(await panel.locator('a.cch-all').getAttribute('href'));
      assert(await panel.evaluate(e=>e.getBoundingClientRect().right<=innerWidth+1));
      const before=await panel.locator('h3').innerText();
      const day=width>768 ? page.locator('#calendar-grid .calendar-day[data-date] .day-num').first() : page.locator('#calendar-list .cal-list-day-header').first();
      await day.click();
      const picked=await (width>768 ? page.locator('#calendar-grid .calendar-day[data-date]').first() : page.locator('#calendar-list .cal-list-day[data-date]').first()).getAttribute('data-date');
      assert((await page.locator('.cch-selected').count())>=1);
      assert((await panel.locator('h3').innerText())!==before || picked===(await panel.locator('a.cch-all').getAttribute('href')).split('date=')[1]);
      assert.equal(await page.locator('#event-modal.active, #event-modal.open, #event-modal[open]').count(),0);
      const h1=await panel.locator('h3').innerText();
      await panel.locator('.cch-step[data-step="1"]').click();
      assert.notEqual(await panel.locator('h3').innerText(),h1);
      await page.locator('.scope-btn[data-scope=""]').click();
      assert.equal(await page.locator('#cc-home-panel:not([hidden])').count(),0);
      assert.equal(await page.locator('.cch-libmark').count(),0);
      assert.deepEqual(errors,[]);
      if(width>768) {
        const link=page.locator('.header-nav a[href="campus-calendar.html"]');
        assert(await link.isVisible());
        await link.click();
        assert(page.url().includes('/campus-calendar.html'));
      }
      console.log(width+'px: date strip, filters, status tabs, search, winter hours, bounds and homepage panel OK');
      if(width<=390) {
        await page.goto(origin+'/?m=v2');
        // v2 uses the existing hamburger navigation; verify its link is present.
        assert.equal(await page.locator('#mobile-nav a[href="campus-calendar.html"]').count(),1);
      }
      await page.close();
    }
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
