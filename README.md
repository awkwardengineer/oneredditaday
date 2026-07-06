# One Reddit A Day

Chrome extension that redirects Reddit to old.reddit and caches front-page / subreddit listings for the day.

## Load in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this directory (`oneredditaday`)

## How to test

1. Visit `https://www.reddit.com` — should redirect to `https://old.reddit.com`
2. First visit to `/` or `/r/some_sub` shows live content and caches it
3. Reload the same page — should show cached content and a toast (`visit #2`)
4. Visit `/r/some_sub/new` — should redirect to `/r/some_sub`
5. Visit a post (`/r/.../comments/...`) — live content, no cache

Cache resets at local midnight.
