'use strict';
// GitHub Actions installs Playwright into a temporary directory; no site dependency.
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
      await page.goto(origin+'/campus-calendar.html?date=2026-12-24');
      assert.equal(await page.locator('.cc-library').count(),6);
      assert.equal(await page.getByText('9:00–17:00',{exact:true}).count(),1);
      assert.equal(await page.locator('.cc-academic-item').getByText('冬季休業',{exact:true}).count(),1);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px overflow');
      const overflow = await page.locator('.cc-controls, .cc-panel, .cc-library, .cc-header-inner').evaluateAll(els=>els.filter(e=>e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left < -1).map(e=>e.className));
      assert.deepEqual(overflow,[]);
      await page.locator('#cc-campus').selectOption('戸山');
      assert.equal(await page.locator('.cc-library').count(),1);
      await page.locator('#cc-next').click();
      assert.equal(await page.locator('#cc-date').inputValue(),'2026-12-25');
      assert.equal(await page.locator('.cc-status').innerText(),'休館・休室');
      await page.locator('#cc-prev').click();
      assert.equal(await page.locator('.cc-status').innerText(),'9:00–17:00');
      await page.locator('#cc-date').fill('2027-01-06');
      await page.locator('#cc-date').dispatchEvent('change');
      assert.equal(await page.locator('.cc-status').innerText(),'9:00–22:00');
      await page.locator('#cc-campus').selectOption('西早稲田');
      assert.equal(await page.locator('.cc-status-unknown').count(),2);
      await page.locator('#cc-today').click();
      assert(await page.locator('#cc-date').inputValue());
      assert.deepEqual(errors,[]);
      await page.goto(origin+'/');
      const link=page.locator('#campus-calendar-entry');
      assert(await link.isVisible());
      assert(await link.evaluate(e=>e.getBoundingClientRect().right<=innerWidth+1));
      await link.click();
      assert(page.url().includes('/campus-calendar.html'));
      console.log(width+'px: date picker, filters, winter hours, bounds and homepage link OK');
      if(width<=390) {
        await page.goto(origin+'/?m=v2');
        // v2 uses the existing hamburger navigation; verify its link is present.
        assert.equal(await page.locator('#mobile-nav a[href="campus-calendar.html"]').count(),1);
        assert(await page.locator('#campus-calendar-entry').isVisible());
      }
      await page.close();
    }
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
