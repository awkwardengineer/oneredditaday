# Chrome Web Store listing copy

Paste these into the Developer Dashboard. Adjust the name if you rename for trademark risk.

## Item name

```
One Reddit A Day
```

## Short description (manifest / store summary, ≤132 chars recommended)

```
Redirects Reddit to old.reddit and freezes front-page/subreddit listings until local midnight.
```

## Detailed description

```
One Reddit A Day reduces the dopamine loop of endlessly refreshing Reddit.

What it does
• Redirects Reddit hosts (www, new, amp, etc.) to the matching page on old.reddit.com
• On the first visit each day to the front page or a subreddit listing, saves a local snapshot
• On later visits the same day, shows that cached listing and a small “visit #N today” toast
• Clears yesterday’s cache automatically at local midnight
• Leaves posts, comments, wikis, and other non-listing pages live and uncached
• Also collapses sort-tab URLs (/new, /hot, /top, …) back to the bare subreddit listing

What it does not do
• It does not send your browsing data to a server
• It does not add ads, trackers, or remote code
• It is not affiliated with Reddit, Inc.

Privacy
Listing HTML and a local visit count are stored only in your browser (IndexedDB) so the extension can replay today’s snapshot. Nothing is uploaded.

Unofficial notice
This is an independent project. “Reddit” is a trademark of its respective owner; this extension is not endorsed by Reddit.
```

## Single-purpose statement (Privacy practices tab)

```
Help users reduce compulsive Reddit refreshing by forcing old.reddit and serving a same-day local cache of front-page and subreddit listings until midnight.
```

## Category

Primary: **Productivity**  
(Alternate if the dashboard taxonomy differs: **Lifestyle** or **Social & Communication** — Productivity is the best fit for a focus/dopamine-control tool.)

## Language

English (United States)

## Permission justification drafts (for Privacy tab)

Use/adapt these when the dashboard lists each permission:

- **declarativeNetRequest** — Redirect Reddit hosts to old.reddit and collapse sort-tab URLs before navigation paints, so users always see the classic listing surface.
- **alarms** — Schedule local-midnight cleanup of expired IndexedDB listing snapshots.
- **scripting** — Re-run old.reddit listing event handlers in the page main world after injecting a cached listing, so votes/expandos still work.
- **Host permission `*://*.reddit.com/*`** — Required to apply redirects and content-script caching only on Reddit pages (front page and subreddit listings).

## Remote code

```
No, I am not using remote code.
```

## Data use disclosure notes

- Collects / handles: website content (cached listing HTML) and a local visit counter — stored on-device only.
- Does not sell data, does not use data for unrelated advertising, does not transfer data off-device.
