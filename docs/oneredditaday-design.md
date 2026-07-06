# One Reddit A Day — Chrome Extension Design

**Date:** 2026-07-06  
**Status:** Approved

## Purpose

Limit the dopamine hit of fresh Reddit content by caching listing pages for the day. Users can visit Reddit as often as they want, but repeat visits to the front page or a subreddit show the same cached content until local midnight.

## Requirements

### Redirects

- Any `*.reddit.com` page (except already on `old.reddit.com`) redirects to the same path on `old.reddit.com`.
- Sort-tab URLs on old reddit (`/r/{sub}/new`, `/hot`, `/top`, `/rising`, `/controversial`, `/gilded`) redirect to the bare subreddit listing (`/r/{sub}`).
- Implemented via `declarativeNetRequest` for zero-flicker redirects before page load.

### Cacheable pages

| URL pattern | Behavior |
|---|---|
| `old.reddit.com/` | Cacheable — front page, own cache + visit count |
| `old.reddit.com/r/{sub}` or `/r/{sub}/` | Cacheable — per-subreddit cache + visit count |
| Sort tabs (`/r/{sub}/new`, etc.) | Redirect to bare listing (not separately cached) |
| Posts (`/comments/…`), user pages, `/r/{sub}/about`, `/wiki`, etc. | Live content only — no cache, no visit count |

### Caching behavior

- **First visit today:** Show live content, snapshot the listing container after load, save to IndexedDB with `visits = 1`. No toast.
- **Subsequent visits today:** Inject cached HTML, increment visit count, show toast with today's visit number.
- **Midnight (local):** Cache entries from previous days are cleared.

### Anti-flicker

- Content script runs at `document_start` on cacheable pages.
- Immediately hides the page (`visibility: hidden` on `body`).
- On cache hit: inject cached content, re-init Reddit JS, show toast, reveal page.
- On first visit: let page load, snapshot after DOM ready, reveal page.

### Toast notification

- Shown on visit 2+ to a cacheable page the same day.
- Style: Reddit-like — blue background, red border (`#ff4500`), rounded corners, fixed top-center.
- Message example: `"Cached view — visit #3 today"`
- Auto-dismiss after ~4 seconds.

### Post-injection init

After injecting cached HTML, re-run old reddit's listing init so voting, expandos, and click handlers work on cached posts.

#### What you remembered as "ondocumentready"

There is no function literally named `ondocumentready` on current old.reddit. Your memory maps to Reddit's **jQuery document-ready** init chain:

**1. jQuery `$(function() { ... })`** — standard document-ready callback. In [reddit-archive/reddit.js](https://github.com/reddit-archive/reddit/blob/master/r2/r2/public/static/js/reddit.js) this block is commented `/* The ready method */` and calls:

```javascript
$("body").set_thing_init(updateEventHandlers);
```

**2. `r.hooks.get('reddit-init').call()`** — fired on document ready from `reddit-init-hook.js`:

```javascript
$(function() {
  r.hooks.get('reddit-init').call();
});
```

Initializes analytics, events, access, etc.

**3. `r.hooks.get('reddit').call()`** — also fired on document ready from `reddit.js`:

```javascript
r.hooks.get('reddit').register(function() {
  r.setupBackbone();
  r.login.ui.init();
  r.TimeText.init();
  r.ui.init();          // ← UI init including live timestamps
  r.visited.init();
  // ... more modules
});
$(function() {
  r.hooks.get('reddit').call();
});
```

So the "simple call on `r`" you remember is likely **`r.hooks.get('reddit').call()`** (which runs `r.ui.init()` internally), not `r()` or `r.start()`. `r` itself is a global object.

#### Re-init after cache injection

Do **not** call the full `r.hooks.get('reddit').call()` on cache hits — it would re-run login popups, analytics, backbone setup, etc., and may double-bind handlers.

Instead, run the **listing-specific** subset that document-ready uses for post DOM:

1. Run `updateEventHandlers` on each `.thing:not(.stub)` in the injected listing.
2. Trigger `$(document).trigger("new_things_inserted")`.
3. Call `r.ui.initLiveTimestamps()` if present (re-attaches timestamp listeners to `.sitetable`).

Implementation wraps this in a `reinitListing()` helper that returns success/failure. If re-init cannot run, treat it as a hard failure (see Error handling).

## Architecture

```
manifest.json
├── declarativeNetRequest rules     → redirects (before page load)
├── background service worker       → midnight cache cleanup
└── content script (document_start) → hide → cache check → inject or capture
    └── db.js (IndexedDB wrapper)   → store HTML snapshots + visit counts
```

### Files

| File | Role |
|---|---|
| `manifest.json` | MV3 manifest, DNR rules, permissions, content script registration |
| `rules/redirect.json` | DNR rules: `*.reddit.com` → `old.reddit.com`; sort tabs → bare listing |
| `background.js` | Service worker; nightly cleanup of stale IndexedDB entries |
| `content.js` | URL classification, hide/show, cache read/write, toast |
| `db.js` | IndexedDB wrapper: `get`, `set`, `clearExpired` |
| `styles.css` | Injected hide rule + toast styling |

### Permissions

- `declarativeNetRequest`
- `storage` (lightweight metadata if needed)
- Host access: `*://*.reddit.com/*`

### Manifest version

Manifest V3 (current Chrome standard; no V4 as of 2026).

## Data model (IndexedDB)

Database: `oneredditaday`  
Object store: `pageCache`  
Key: cache key string

| Field | Type | Description |
|---|---|---|
| `key` | string | `"/"` for front page, `"/r/{sub}"` for subreddits |
| `date` | string | Local date `YYYY-MM-DD` — invalidates at midnight |
| `html` | string | Snapshot of listing container `innerHTML` |
| `visits` | number | Visit count for today (1 = first visit, no toast) |

### Visit logic

1. No entry or `date !== today` → first visit: show live, snapshot, `visits = 1`, no toast.
2. Entry exists for today → increment `visits`, inject cache, show toast on visit 2+.

### Cleanup

Background service worker clears entries where `date !== today` on browser startup and via `chrome.alarms` at local midnight.

## Content script flow

```
document_start
  ├─ Cacheable URL? ──no──→ exit (normal page load)
  └─ yes → inject CSS: body { visibility: hidden }
           ├─ Cache hit for today?
           │    yes → replace listing DOM with cached HTML
           │         → reinitListing() — fail? → live fallback
           │         → show toast (visit #N today)
           │         → reveal body
           └─ no (first visit today)
                → let page load
                → DOM ready: snapshot listing container
                → save to IndexedDB (visits = 1)
                → reveal body (no toast)
```

**Snapshot target:** Main post listing on old reddit — `#siteTable` or parent `#content .content`. Confirmed against live page during implementation.

## Error handling

**Principle:** If caching or re-init cannot complete reliably, show the live page. A working fresh page beats a broken cached one.

| Scenario | Behavior |
|---|---|
| IndexedDB unavailable (blocked, private mode, open error) | Skip cache entirely for this visit: reveal live page, no toast, do not attempt save |
| IndexedDB read fails on cache hit | Fall back to live page; no toast |
| IndexedDB write fails on first visit | Still show live page (already loaded); log warning; no toast |
| Cached HTML inject fails (missing target node, empty cache) | Fall back to live page; no toast |
| Re-init fails (`updateEventHandlers`, `$`, or `r.ui.initLiveTimestamps` missing; trigger errors) | **Discard cache for this visit:** remove injected HTML if partially applied, fall back to live page, no toast |
| Storage quota exceeded | Clear oldest entries by date; retry save once; if still failing, show live page without caching |

### Live fallback flow

When any cache-path error occurs after `body` was hidden:

1. Remove any injected/cached HTML changes.
2. Set `body` visibility back to visible.
3. If the live listing was never allowed to load (cache hit path), trigger `location.reload()` as last resort.
4. Do not increment visit count or show toast on a failed cache serve.

### Re-init probe

At cache-inject time, `reinitListing()` requires:

- `typeof updateEventHandlers === "function"`
- `typeof $ === "function"`
- Injected listing contains at least one `.thing` node

If the probe fails, skip cache injection and fall back to live content immediately rather than showing a dead listing.

## Approach

**Chosen:** DNR redirects + `document_start` content script + IndexedDB caching.

IndexedDB over `chrome.storage.local` for no practical size limit when visiting many subreddits per day.

## Out of scope

- Limiting number of visits per day (unlimited visits; stale content is the limiter)
- Caching individual post threads or user profiles
- Rendering Reddit from JSON API (HTML snapshot approach retained)
