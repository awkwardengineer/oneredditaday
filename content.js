(function () {
  "use strict";

  const LOG = "[oneredditaday]";
  const SAFETY_REVEAL_MS = 30000;
  const TOAST_VISIBLE_MS = 8000;

  let pageHidden = false;
  let safetyTimer = null;

  function todayLocal() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getCacheKey(pathname) {
    if (pathname === "/" || pathname === "") {
      return "/";
    }
    const match = pathname.match(/^\/r\/([^/]+)\/?$/i);
    if (!match) {
      return null;
    }
    return `/r/${match[1].toLowerCase()}`;
  }

  function isCacheablePage() {
    return getCacheKey(location.pathname) !== null;
  }

  function hidePage() {
    pageHidden = true;
    document.documentElement.classList.add("oneredditaday-loading");
    if (document.body) {
      document.body.classList.add("oneredditaday-hidden");
    } else {
      document.addEventListener(
        "DOMContentLoaded",
        () => document.body.classList.add("oneredditaday-hidden"),
        { once: true }
      );
    }
  }

  function revealPage() {
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    pageHidden = false;
    document.documentElement.classList.remove("oneredditaday-loading");
    if (document.body) {
      document.body.classList.remove("oneredditaday-hidden");
    }
  }

  function armSafetyReveal() {
    if (safetyTimer) {
      clearTimeout(safetyTimer);
    }
    safetyTimer = setTimeout(() => {
      console.warn(LOG, "safety reveal after timeout");
      revealPage();
    }, SAFETY_REVEAL_MS);
  }

  function getListingElement() {
    return document.getElementById("siteTable");
  }

  function snapshotListing() {
    const listing = getListingElement();
    return listing ? listing.innerHTML : null;
  }

  function injectListing(html) {
    const listing = getListingElement();
    if (!listing || !html) {
      return false;
    }
    listing.innerHTML = html;
    return listing.querySelectorAll(".thing:not(.stub)").length > 0;
  }

  function waitFor(predicate, timeoutMs = 20000, intervalMs = 50) {
    return new Promise((resolve, reject) => {
      const start = Date.now();

      const tick = () => {
        try {
          if (predicate()) {
            resolve();
            return;
          }
        } catch (error) {
          // Keep polling until timeout.
        }

        if (Date.now() - start > timeoutMs) {
          reject(new Error("timeout"));
          return;
        }

        setTimeout(tick, intervalMs);
      };

      tick();
    });
  }

  function listingPopulated() {
    const listing = getListingElement();
    return !!listing && listing.querySelector(".thing") !== null;
  }

  function listingReadyForInject() {
    return listingPopulated();
  }

  function reinitListing() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "reinit-listing" }, (response) => {
        if (chrome.runtime.lastError) {
          console.warn(LOG, "reinit message failed", chrome.runtime.lastError);
          resolve(false);
          return;
        }
        resolve(Boolean(response));
      });
    });
  }

  function dismissToast(toast, timerId) {
    if (timerId) {
      clearTimeout(timerId);
    }
    toast.remove();
  }

  function showToast(visits) {
    const existing = document.getElementById("oneredditaday-toast");
    if (existing) {
      existing.remove();
    }

    const toast = document.createElement("div");
    toast.id = "oneredditaday-toast";

    const message = document.createElement("span");
    message.className = "oneredditaday-toast-message";
    message.textContent = `Cached view — visit #${visits} today`;

    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "oneredditaday-toast-dismiss";
    dismiss.setAttribute("aria-label", "Dismiss notification");
    dismiss.textContent = "×";

    toast.append(message, dismiss);
    document.body.appendChild(toast);

    const timerId = setTimeout(() => dismissToast(toast, null), TOAST_VISIBLE_MS);
    dismiss.addEventListener("click", () => dismissToast(toast, timerId));
  }

  async function saveEntry(entry) {
    try {
      await OneRedditDB.set(entry);
      return true;
    } catch (error) {
      console.warn(LOG, "save failed, clearing oldest entries", error);
      try {
        await OneRedditDB.clearOldest(5);
        await OneRedditDB.set(entry);
        return true;
      } catch (retryError) {
        console.warn(LOG, "save failed after cleanup", retryError);
        return false;
      }
    }
  }

  function fallbackLive() {
    revealPage();
  }

  async function handleCacheHit(entry, cacheKey) {
    hidePage();
    armSafetyReveal();

    try {
      await waitFor(listingReadyForInject);
    } catch (error) {
      console.warn(LOG, "listing not ready for cache inject", error);
      return fallbackLive();
    }

    const listing = getListingElement();
    const backupHtml = listing ? listing.innerHTML : null;

    if (!injectListing(entry.html)) {
      console.warn(LOG, "cache inject failed");
      if (listing && backupHtml !== null) {
        listing.innerHTML = backupHtml;
      }
      return fallbackLive();
    }

    const reinitialized = await reinitListing();
    if (!reinitialized) {
      console.warn(LOG, "reinit failed, using live page");
      if (listing && backupHtml !== null) {
        listing.innerHTML = backupHtml;
      }
      return fallbackLive();
    }

    const visits = entry.visits + 1;
    try {
      await OneRedditDB.set({
        key: cacheKey,
        date: entry.date,
        html: entry.html,
        visits,
      });
    } catch (error) {
      console.warn(LOG, "visit count update failed", error);
    }

    if (visits >= 2) {
      showToast(visits);
    }

    revealPage();
  }

  async function handleFirstVisit(cacheKey) {
    try {
      await waitFor(listingPopulated);
    } catch (error) {
      console.warn(LOG, "listing never populated", error);
      return;
    }

    const html = snapshotListing();
    if (!html) {
      return;
    }

    await saveEntry({
      key: cacheKey,
      date: todayLocal(),
      html,
      visits: 1,
    });
  }

  async function main() {
    if (!isCacheablePage()) {
      return;
    }

    const cacheKey = getCacheKey(location.pathname);
    const today = todayLocal();

    let entry = null;
    try {
      entry = await OneRedditDB.get(cacheKey);
    } catch (error) {
      console.warn(LOG, "indexedDB read failed", error);
      return;
    }

    if (entry && entry.date === today && entry.html) {
      return handleCacheHit(entry, cacheKey);
    }

    return handleFirstVisit(cacheKey);
  }

  main().catch((error) => {
    console.error(LOG, "unexpected error", error);
    if (pageHidden) {
      revealPage();
    }
  });
})();
