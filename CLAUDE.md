# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Waseda Calendar (wasedacalendar.com) — a static site listing Waseda University-related events and officially recognized student circles. No framework, no bundler, no build step. Deployed as-is via GitHub Pages. `README.md` covers day-to-day content-editing instructions for the site's non-engineer owner; this file covers the architecture for making code changes.

## Commands

There is no `package.json`, no bundler, no lint config, and no test suite — this is intentional, not missing setup. Development is: edit the plain HTML/CSS/JS files directly, then verify in a browser.

- **Local server**: `.claude/launch.json` defines a `static-site` config (`.claude/static-server.ps1`, port 8743) — use the `run`/preview tooling rather than opening files via `file://`, since `events.js`/`organizations.js` fail to load over `file://`.
- **Regenerate derived static pages** after editing `events.js` or `organizations.js` (or their rendering templates):
  ```
  node scripts/generate-event-pages.js    # event/evt-XXX.html
  node scripts/generate-org-pages.js      # org/XXX.html
  node scripts/generate-sitemap.js        # sitemap.xml
  ```
  These also run automatically in CI (see Automation below) but running them locally is the only way to see the result before pushing.
- **Source-change detection**: `node scripts/check-sources.js` (mechanical hash-diff only; see Content pipeline below).

## Architecture

### Data model: two arrays are the source of truth

- `events.js` — `const EVENTS = [...]`. Full field reference lives in the file's own header comment (keep that comment current when adding fields — it is more authoritative than anything below or in README.md, which lags behind it). Notable fields beyond the obvious: `scope` (`"schedule"` vs `"circle"`, drives the top-page 学事日程/サークルイベント toggle), `weeklyClassOnly` (suppresses Sunday display for recurring class-period entries), `endDate` (multi-day bar rendering), `orgId` (links to `organizations.js` for the org's 開催実績 list once the event is past).
- `organizations.js` — `const ORGANIZATIONS = [...]`, 528 entries (482 circles, id prefixes like `A-`/`C-`/`EN-`/`ET-`, plus 46 athletic clubs under `T-`; T-023 = women's basketball, split from T-006 on 2026-12-11; T-024〜T-046 added 2026-12-21 from the university's athletic-club pages, see `scripts/athletic-clubs.js`). Own header comment documents provenance (bulk-imported from the university's official circle list) and known data gaps (`nameKana` is machine-transliterated and sometimes wrong; `genre` is keyword-guessed; many `websiteUrl`/description fields are genuinely blank because most circles never submitted a listing request). The "掲載中" badge is never a manual flag — it's derived at render time from whether any event has a matching `orgId`/`relatedEventIds`.

### Every page is duplicated in two rendering paths — keep them in sync by hand

There's no shared templating, so each page type is rendered twice, independently:

1. **Client-side, at request time**: `script.js` (home page / calendar / modal), `organizations-page.js` (shared by both the org grid and org detail views), `event-page.js` / `org-page.js` (thin shells behind `event.html?id=X` / `org.html?id=X`). These read `EVENTS`/`ORGANIZATIONS` directly in the browser.
2. **Node, at build time**: `scripts/generate-event-pages.js` / `scripts/generate-org-pages.js` produce pre-rendered static files (`event/evt-XXX.html`, `org/XXX.html`) — these are the *canonical* URLs (used in sitemap, OGP, JSON-LD, share links) so that crawlers and link-preview bots that don't execute JS still see real per-item content. `script.js`'s `buildEventPageUrl()` is the single place that constructs this URL — other code should call it rather than building the path itself.

When you change how something renders (e.g. what an event card shows, how a description falls back when empty), you almost always need to change it in both the client file and the matching generator script — grep for the function name in both places before assuming one edit is enough. The generator scripts fully wipe and rebuild their output directory each run (so deleted/unpublished items don't leave stale pages behind) — always re-run them after an `events.js`/`organizations.js` edit, not just after template edits.

### Asset versioning

Every `<script src>`/`<link rel=stylesheet>` across the whole site carries a `?v=N` cache-busting query param, repeated identically on every one of the ~700 HTML files (root pages + all `event/*.html` + all `org/*.html`) plus the two generator scripts' inline templates. When you edit a shared asset (`style.css`, `organizations-page.js`, etc.), bump its version everywhere in one pass (a repo-wide find/replace on the exact `file.ext?v=N` string is the practical way — there is no single place that defines it), then regenerate the static pages so they pick up the new number too.

### Auth, reactions, and the org self-service flow

- `firebase-init.js` + `auth-ui.js`: Google sign-in (Firebase Auth) against a separate Firebase project (`wasedacalendar-login` — not the same GCP project as the org's Gmail account, see project history if that distinction matters). Firestore backs *live* per-user favorites/reactions and org-follow state via `toggleFavorite`/`getEventCounters`/etc. in `firebase-init.js`.
- This is layered on top of, not a replacement for, the legacy static `reactions` field documented in `events.js`'s header — that field is only a seed/fallback count for events with no live Firestore data yet.
- `contact.html`/`contact.js` is a self-built form (not an embedded Google Form) that POSTs to a Google Apps Script Web App (`gas/contactForm.gs`, URL in `contact.js`'s `CONTACT_GAS_URL`). Beyond new listing requests, it also implements a token-based re-auth flow for orgs that already have a listing (`lookupOrg(orgId, token)` — rate-limited GAS-side) so an org can edit their own entry without a full account system.

### Content pipeline (source-check)

`scripts/sources.json` is a registry of tracked source URLs (139 as of 2026-09-10 — the original ~64 institutional/athletic sources plus 75 circle sites found via a full web-search pass over `organizations.js`) (club/circle sites, some flagged `jsRendered: true` for sites WebFetch can't read reliably). `scripts/check-sources.js` fetches each one and does *purely mechanical* hash-diff change detection — it does not interpret content. `.github/workflows/check-sources.yml` runs this nightly (03:00 JST), commits the refreshed `sources.json` straight to `main`, and opens/updates a GitHub Issue when something changed. The actual judgment work (reading the change, deciding whether/how to update `events.js`) is deliberately *not* automated further — it's done by running the `.claude/skills/source-check/SKILL.md` skill in an interactive local session, specifically to avoid paying for a separate LLM API call. Don't build automation that calls an external paid LLM API for this project — that tradeoff has already been considered and rejected on cost grounds.

Each source also carries `priority` (`"A"`/`"B"`/`"C"`, editorial value as an event source), `cloudAccessible` (whether *this* environment's outbound-network policy — see Network/environment constraint above — can actually reach the URL; most club sites can, a minority can't), and `preferredReader` (`"cloud"`/`"local"`/`"gpt"` — who should read a flagged change: a cloud Claude Code session, a local Claude Code + Chrome session, or ChatGPT). `check-sources.js`'s summary output includes a "Review Queue" section pre-grouped by `preferredReader` so a human doesn't have to decide per-source which AI to hand a flagged change to — just copy the matching section to whichever one you're using. See `EVENT_REVIEW_RULES.md` for the shared EVENT/NOT_EVENT/REVIEW judgment rules and output format all three should use when interpreting a flagged change.

Because both this nightly workflow and local edits touch `scripts/sources.json`, expect merge conflicts there periodically — every conflict block so far has been purely "which check timestamp is newer," and the remote/newer side is always correct to keep (see `.claude/skills/source-check` and this repo's git history for the resolution pattern).

### Multi-organization event deduplication (owner-approved decisions)

Before merging similarly named event records, check `EVENT_REVIEW_RULES.md` and `scripts/event-merge-decisions.json`. Matching titles do not imply matching programs. Compare the official schedule (date/time/venue) and whether different circles are participants in one program. When uncertain, ask the site owner to decide; never auto-merge questionable candidates. For confirmed merges, keep one canonical event, list multiple groups under `performers`, attach their `relatedEventIds`, and retain the old ID with `mergedInto` and an event-page redirect. Nov 4 Countdown Event `evt-469` is confirmed to be the same program as `evt-452`; Nov 3 remains separate.

### Mobile home v2 (`mobile-home.js` / `mobile-home.css`)

The phone-width (≤768px) homepage redesign — sticky week bar + continuous agenda, month/search/day overlays, URL history (`?date=&view=`). It is loaded by `auth-ui.js` (`loadMobileHome`) only on `index.html`, only at ≤768px (watched via matchMedia, not just at first load), and during the preview only with `?m=v2` (kept for the tab via sessionStorage; `?m=v1` clears it). Flip `MOBILE_HOME_DEFAULT_ON` in `auth-ui.js` to make it the default. Design rules: it never overrides existing global functions (CI checks this), it draws into its own `#mh-root` and hides the old sections only under `body.mh-active`, it re-renders on the `wc:rendered` event that `renderAll()` dispatches (and never calls `renderAll` except for the shared scope switch), and its date/count logic lives in the DOM-free `MH_CORE` part of the file, which `scripts/check-home-sections.js` `require`s and tests. Note that `activeFilters` / `selectedEventIds` / `CATEGORY_LABELS` are top-level `let`/`const`, so they are *not* `window` properties — reference them by bare identifier. The full spec is the project doc `mobile-v2-final-spec.md`.

### Results (`results.js` / `results-page.js`)

Finished events can carry an owner-confirmed result in `results.js` (`const RESULTS = { "evt-xxx": {kind, team, outcome, score, detail, opponent, matches, award, summary, sources, confirmedAt} }` — schema in its header). Only confirmed results go there, never drafts; every result needs a source URL (`wcGetResult` ignores ones without), and `node scripts/check-results.js` (CI) validates ids/ended/published/sources/score-vs-outcome and unit-tests the display helpers. Unlike the rest of the site, the display helpers (`wcResultCardHTML`, `wcResultMarkHTML`, `wcOrgRecordHTML`, …) live once in `results.js` and are shared by the browser and both generators (loaded via `vm`), so there is no second copy to keep in sync — keep them DOM-free. They render a card under date/venue on event pages and the home modal (`#modal-result`), a fiscal-year (April-start) record plus per-row marks in the org 開催実績 list, and the `/results.html` list. Collection of candidates/drafts is `scripts/results-collection-queue.js` + `scripts/check-result-drafts.js` (`docs/results-collection-ops.md`).

### Other generated/automated files

- `sitemap.xml`, `event/*.html`, `org/*.html` also regenerate automatically via `.github/workflows/generate-static-pages.yml` whenever `events.js` or `organizations.js` is pushed to `main` — but that only fires *after* a push, so regenerate locally too before you push if you want to see/verify the result first.
- `service-worker.js` / `pwa-install.js` / `assets/manifest.json` implement PWA install support.
- `image-generator.js` renders a shareable social-post image client-side (canvas) for a given event — this is the public-facing "🖼️ 投稿用画像を生成" button in the event modal, square (1080×1080, Instagram-shaped), used by any visitor, and unrelated to the OGP images below.

### Per-event OGP images (`x-post-images/`)

`x-post-images/{id}.png` holds a landscape (1200×630) card image per event, reusing `image-generator.js`'s design language. `generate-event-pages.js`'s `ogImageFor()` uses it as `og:image`/`twitter:image` when present, falling back to the generic `assets/og-image.png` when absent — so a missing image never breaks a build, it just means that one event shows the generic image until one is generated. This is deliberately *not* a build-time step (unlike `generate-event-pages.js` itself) because rasterizing Canvas output requires either a browser or a Node canvas library, and this project stays dependency-free — so generation is a manual/semi-automated pass you run after adding events, not something CI does.

To (re)generate images (e.g. after adding new events to `events.js`):
1. `node scripts/og-image-receiver.js` — starts a tiny local HTTP receiver (Node builtins only) that writes whatever PNG it's POSTed straight into `x-post-images/{id}.png`.
2. Open `scripts/generate-og-images.html` through the `static-site` preview server (not `file://`) — it loads `events.js`, draws a 1200×630 canvas per *published* event, and POSTs each one to the receiver. Safe to re-run over all events any time (existing files just get overwritten); for only the newly-added ones, filter `EVENTS` in that file's `main()` before running.
3. Stop the receiver, then re-run `node scripts/generate-event-pages.js` so the new files get picked up in `event/*.html`.

Don't add `node-canvas`/Puppeteer/etc. to make this a one-command build step — that tradeoff (an actual npm dependency, the project's first) was considered and deferred; ask the site owner before revisiting it.

## Conventions worth knowing before editing

- **Legal guardrails**: read `LEGAL_GUARDRAILS.md` before adding events, collecting information, using images, or writing description text. The two rules that matter most: don't transcribe an external site's text or images just because they're publicly visible, and check `LEGAL_GUARDRAILS.md` before adding an event. Legal judgment calls are risk-rated (🟢/🟡/🟠/🔴/expert-review-recommended), never asserted as definitively legal/illegal — when in doubt, hold off and flag it to the site owner rather than deciding alone.
- **Editorial quality gate (2026-11-14)**: `docs/EDITORIAL_RULES.md` is the shared rulebook for every collector (cloud Claude Code, the Chrome-driven scheduled runs, ChatGPT): copy titles/venues/organizers verbatim from the source — never translate, never expand abbreviations, never "correct" a name from memory. New or changed events go through `node scripts/verify-event-sources.js --changed-from <base> --apply`, which string-matches each field against the cited source and sorts it into A (publish), B (only time/venue missing → unpublished `reviewStatus:"partial"` during the trial), or C (anything not found in the source → unpublished `reviewStatus:"pending"` for the owner, max 10/day via `scripts/review-queue.js`). `scripts/check-event-data.js` (CI) blocks hard errors and fixes dictionary-approved spellings with `--fix`; `scripts/naming-dictionary.json` is owner-approved only. The daily procedure the morning scheduled run asks for is `docs/DAILY_CYCLE.md`.
- **Event review rules**: read `EVENT_REVIEW_RULES.md` when interpreting a `scripts/check-sources.js`-flagged change (or any newly-found source) to decide whether it's an EVENT worth adding, NOT_EVENT, or REVIEW (ambiguous — flag to the site owner rather than deciding alone). This is the editorial-judgment counterpart to `LEGAL_GUARDRAILS.md`'s legal/copyright rules; use both together, regardless of whether the read is done by this cloud session, a local Claude Code + Chrome session, or ChatGPT — same rules, same output format, for consistency across whichever one does the reading.
- Commit/push/merge-to-main without asking each time is allowed **only** for `events.js`/`organizations.js` additions or edits made through an information-gathering pass (e.g. running `scripts/check-sources.js` and then reading the actual source pages) where every field written was directly verified against a primary source — not inferred, not guessed, not carried over from an aggregator summary alone. Regenerate the derived static pages (`generate-event-pages.js`/`generate-org-pages.js`/`generate-sitemap.js`) as part of the same commit. For anything else — code/script changes, refactors, config, or data you couldn't fully verify — never commit, push, or merge without being explicitly asked to in that turn; this remains a firm standing instruction from the site owner (2026-09-06, reaffirmed and scoped 2026-09-07).
- Multiple sessions/people can be editing `events.js`/`organizations.js` concurrently (this has actually happened — see next point), so re-fetch and merge `origin/main` immediately before finalizing any commit that touches these files, not just at the start of a task.
- New `id` values (`evt-XXX`, org ids) are a global counter independent of where in the file the entry lives (entries are grouped by team/organizer in section blocks, not by id or date order — see the file's many `// ---- 団体名 ----` header comments). Because of concurrent edits, a locally-computed "max id + 1" can collide with an id someone else just committed to `main`; this caused a real incident (2026-09-06, evt-252 collision between a manually-added tennis event and an in-progress branch). `generate-event-pages.js`/`generate-org-pages.js` now call `validateUniqueIds()` and exit non-zero on any duplicate id — always run these locally before pushing so a collision is caught immediately rather than silently overwriting a page.
- Mobile is the primary usage mode; verify layout changes at ~320/375/390px width in addition to desktop, not just desktop.
- When event/org data fields are missing or unverifiable, prefer an honest "不明"/blank over guessing — several past incidents involved misread source tables (e.g. mixing up two similarly-named universities, or misconverting 令和 era years to 西暦) that would have shipped wrong public-facing data if not caught.
- **Match verification effort to actual risk, and always state deployment stage**: a purely cosmetic/low-risk change (an icon, a color) only needs a quick visual/code-level sanity check — running a full multi-scenario Playwright suite for it is disproportionate ("手段の目的化", flagged by the site owner 2026-09-14). Save heavier automated verification for changes that touch data, shared rendering logic, or user-facing behavior across many pages. When reporting a fix, always say which stage it's actually reached — local only, pushed to the branch/PR, or merged to main and live — rather than leaving the site owner to discover a stale deployment on their own. Retrospecting on process (like this bullet) is worth doing when something actually surprised you or the site owner corrected you, not as a fixed per-task ritual — manufacturing a "lesson" after every routine task would be the same disproportion in a different shape.
