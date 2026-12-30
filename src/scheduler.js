import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const STATE_FILE = resolve(process.cwd(), process.env.SCHEDULE_STATE_FILE?.trim() || "data/schedule-state.json");
const INTERVAL_MINUTES = Number.parseFloat(process.env.SCHEDULE_INTERVAL_MINUTES || "120");
const INTERVAL_MS = Math.max(1000, INTERVAL_MINUTES * 60 * 1000);
const PRODUCT_EVERY = 3;

function loadState() {
  if (!existsSync(STATE_FILE)) return { newsSinceProduct: 0, totalNews: 0, totalProducts: 0 };
  try {
    return { newsSinceProduct: 0, totalNews: 0, totalProducts: 0, ...JSON.parse(readFileSync(STATE_FILE, "utf8")) };
  } catch {
    return { newsSinceProduct: 0, totalNews: 0, totalProducts: 0 };
  }
}

function saveState(state) {
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2) + "\n");
}

function runNode(script, args = []) {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [script, ...args], { cwd: process.cwd() });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (code) => resolvePromise({ code, stdout, stderr }));
  });
}

function log(message) {
  console.log(`[${new Date().toISOString()}] ${message}`);
}

let running = false;

async function cycle() {
  if (running) {
    log("دوره قبلی هنوز تمام نشده است؛ این نوبت رد شد.");
    return;
  }
  running = true;
  try {
    const state = loadState();
    log("شروع پست خبر جدید...");
    const news = await runNode("src/beauty-news.js", ["--days", "3", "--limit", "1"]);
    const newsPosted = news.code === 0 && news.stdout.includes("پست شد:");
    state.lastCycleAt = new Date().toISOString();
    if (newsPosted) {
      state.newsSinceProduct += 1;
      state.totalNews += 1;
      saveState(state);
      log(`خبر پست شد (${state.newsSinceProduct} از ${PRODUCT_EVERY} تا محصول بعدی).`);
    } else {
      saveState(state);
      log(`خبر تازه‌ای پست نشد. ${(news.stderr || news.stdout).trim().slice(0, 200)}`);
    }

    if (state.newsSinceProduct >= PRODUCT_EVERY) {
      log("نوبت پست محصول است...");
      const product = await runNode("src/product-posts.js", []);
      if (product.code === 0 && product.stdout.includes("محصول پست شد")) {
        state.newsSinceProduct = 0;
        state.totalProducts += 1;
        saveState(state);
        log("محصول پست شد.");
      } else {
        log(`پست محصول ناموفق بود؛ در نوبت بعدی دوباره تلاش می‌شود. ${(product.stderr || product.stdout).trim().slice(0, 200)}`);
      }
    }
  } catch (error) {
    log(`خطای غیرمنتظره: ${error.message}`);
  } finally {
    running = false;
  }
}

if (process.argv.includes("--once")) {
  await cycle();
} else {
  log(`زمان‌بند شروع شد. هر ${INTERVAL_MINUTES} دقیقه یک خبر و بعد از هر ${PRODUCT_EVERY} خبر یک محصول.`);
  await cycle();
  setInterval(cycle, INTERVAL_MS);
}
