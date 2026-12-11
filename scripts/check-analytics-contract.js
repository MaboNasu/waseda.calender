#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const script = read('script.js'), mobile = read('mobile-home.js'), event = read('event-page.js');
assert.match(script,/event_search_apply/);
assert.match(script,/trackCalendarSearchApply\(\)/);
assert.match(script,/has_keyword: Boolean\(activeFilters\.keyword\)/);
assert.doesNotMatch(script,/search_term\s*:\s*activeFilters\.keyword/);
assert.match(mobile,/mh_ui_view/);
assert.match(mobile,/mh_result_click/);
assert.match(event,/event_registration_click/);
assert.match(event,/event_link_click/);
assert.match(read('auth-ui.js'),/const MOBILE_HOME_DEFAULT_ON = false;/);
console.log('GA4 event contract and privacy checks passed (mobile v2 remains opt-in).');
