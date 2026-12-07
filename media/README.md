# Store media (not packaged)

Assets for the Chrome Web Store listing. **Do not include this folder in the extension ZIP.**

`scripts/package-extension.sh` already excludes `media/`.

| Path | Purpose |
|---|---|
| `listing-copy.md` | Name, descriptions, category, single-purpose, permission blurbs |
| `privacy-policy.md` | Plain-English privacy policy draft (host somewhere public for CWS) |
| `screenshots/` | Store listing PNGs (e.g. 640×400) |

## Screenshots

Mockup HTML/CSS was removed on purpose. Real shots need the extension loaded in a **normal Chrome profile** that can use Reddit (logged in / past bot checks).

Automated capture from a fresh profile currently fails: `www.reddit.com` shows a CAPTCHA, and `old.reddit.com` forces login.

### Manual capture (recommended)

1. Chrome → `chrome://extensions` → Load unpacked → this repo (or the unzipped package).
2. Visit `https://www.reddit.com` → confirm you land on `old.reddit.com`.
3. Resize the window roughly to **1280×800** (or crop afterward).
4. Screenshot the listing → save as `screenshots/01-redirect-1280x800.png`.
5. Open a subreddit listing, wait a couple seconds, reload once → capture the toast → `screenshots/02-cached-toast-1280x800.png`.

### Semi-automated (optional)

`scripts/capture-store-screenshots.mjs` launches Chrome with the packaged extension. It only helps if Reddit isn’t blocking that browser. Prefer a persistent `--user-data-dir` you’re already logged into if you adapt the script.
