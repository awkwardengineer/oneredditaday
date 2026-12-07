import { createRequire } from "node:module";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/orad-shots/node_modules/puppeteer-core");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "media", "screenshots");
const extDir = "/tmp/orad-ext-clean";
const zipPath = path.join(root, "dist", "oneredditaday-1.0.0.zip");
const profileDir = "/tmp/orad-chrome-profile";
const debugPort = 9229;

fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(extDir, { recursive: true, force: true });
fs.mkdirSync(extDir, { recursive: true });
fs.rmSync(profileDir, { recursive: true, force: true });
fs.mkdirSync(profileDir, { recursive: true });

if (!fs.existsSync(zipPath)) {
  execFileSync(path.join(root, "scripts", "package-extension.sh"), {
    stdio: "inherit",
  });
}
execFileSync("unzip", ["-qo", zipPath, "-d", extDir]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function waitForDebugger(port, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get(
        { host: "127.0.0.1", port, path: "/json/version", timeout: 1000 },
        (res) => {
          let body = "";
          res.on("data", (c) => (body += c));
          res.on("end", () => {
            try {
              resolve(JSON.parse(body));
            } catch (err) {
              reject(err);
            }
          });
        },
      );
      req.on("error", () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error("Chrome debugger never became ready"));
          return;
        }
        setTimeout(tick, 250);
      });
    };
    tick();
  });
}

async function waitForOldReddit(page, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (page.url().includes("old.reddit.com")) return true;
    await sleep(250);
  }
  return page.url().includes("old.reddit.com");
}

async function dismissOverlays(page) {
  try {
    await page.evaluate(() => {
      const buttons = [...document.querySelectorAll("button")];
      const accept = buttons.find((b) =>
        /accept all|i agree|^accept$/i.test((b.textContent || "").trim()),
      );
      accept?.click();
    });
  } catch {
    // ignore
  }
}

const chromeLog = fs.openSync("/tmp/orad-chrome.log", "w");
const chrome = spawn(
  "/usr/bin/google-chrome-stable",
  [
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    `--disable-extensions-except=${extDir}`,
    `--load-extension=${extDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-default-apps",
    "--window-size=1280,900",
    "about:blank",
  ],
  { stdio: ["ignore", chromeLog, chromeLog] },
);

let browser;
try {
  const version = await waitForDebugger(debugPort);
  console.log("Chrome ready:", version.Browser || version);
  await sleep(2000);

  browser = await puppeteer.connect({
    browserURL: `http://127.0.0.1:${debugPort}`,
    defaultViewport: { width: 1280, height: 800 },
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  console.log("Capturing redirect → old.reddit…");
  await page
    .goto("https://www.reddit.com/", {
      waitUntil: "networkidle2",
      timeout: 90000,
    })
    .catch((err) => console.warn("goto warning:", err.message));

  const redirected = await waitForOldReddit(page);
  console.log("after redirect:", page.url(), "ok=", redirected);
  await sleep(3000);
  await dismissOverlays(page);
  await sleep(500);

  const redirectPath = path.join(outDir, "01-redirect-1280x800.png");
  await page.screenshot({ path: redirectPath, type: "png" });
  console.log("Wrote", redirectPath);

  console.log("Warming cache on /r/programming…");
  await page
    .goto("https://old.reddit.com/r/programming/", {
      waitUntil: "networkidle2",
      timeout: 90000,
    })
    .catch((err) => console.warn("subreddit goto warning:", err.message));
  await sleep(2000);
  await dismissOverlays(page);

  try {
    await page.waitForSelector("#siteTable .thing", { timeout: 30000 });
  } catch {
    console.warn("No #siteTable .thing on first visit; url=", page.url());
  }
  await sleep(3000);

  console.log("Reloading for cached toast…");
  await page
    .reload({ waitUntil: "networkidle2", timeout: 90000 })
    .catch((err) => console.warn("reload warning:", err.message));

  let toastSeen = false;
  try {
    await page.waitForSelector("#oneredditaday-toast", { timeout: 20000 });
    toastSeen = true;
  } catch {
    console.warn("Toast not found; capturing page anyway; url=", page.url());
  }
  await sleep(400);

  const toastPath = path.join(outDir, "02-cached-toast-1280x800.png");
  await page.screenshot({ path: toastPath, type: "png" });
  console.log("Wrote", toastPath, "toast=", toastSeen);
} finally {
  try {
    if (browser) browser.disconnect();
  } catch {
    // ignore
  }
  chrome.kill("SIGTERM");
  await sleep(500);
  try {
    chrome.kill("SIGKILL");
  } catch {
    // ignore
  }
  fs.closeSync(chromeLog);
}
