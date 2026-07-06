import { scheduleMidnightCleanup, runCleanup } from "./background/cleanup.js";

function reinitListingInPage() {
  if (typeof updateEventHandlers !== "function" || typeof $ !== "function") {
    return false;
  }

  const things = document.querySelectorAll("#siteTable .thing:not(.stub)");
  if (!things.length) {
    return false;
  }

  things.forEach((thing) => updateEventHandlers(thing));
  $(document).trigger("new_things_inserted");

  if (
    typeof r !== "undefined" &&
    r.ui &&
    typeof r.ui.initLiveTimestamps === "function"
  ) {
    r.ui.initLiveTimestamps();
  }

  return true;
}

chrome.runtime.onInstalled.addListener(() => {
  scheduleMidnightCleanup();
  runCleanup();
});

chrome.runtime.onStartup.addListener(() => {
  scheduleMidnightCleanup();
  runCleanup();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "midnight-cleanup") {
    runCleanup();
    scheduleMidnightCleanup();
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "reinit-listing" || !sender.tab?.id) {
    return false;
  }

  chrome.scripting
    .executeScript({
      target: { tabId: sender.tab.id },
      world: "MAIN",
      func: reinitListingInPage,
    })
    .then((results) => sendResponse(Boolean(results[0]?.result)))
    .catch((error) => {
      console.warn("[oneredditaday] reinit script failed", error);
      sendResponse(false);
    });

  return true;
});
