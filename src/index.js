import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertTelegramConfig,
  assertTmdbConfig,
  loadConfig,
} from "./config.js";
import { fetchLatestMovies } from "./tmdb.js";
import { buildPost } from "./format.js";
import { loadPosted, savePosted } from "./store.js";
import { sendMoviePost, verifyBot, verifyChannel } from "./telegram.js";
import { sendWebhook } from "./webhooks.js";

const args = new Set(process.argv.slice(2));
const once = args.has("--once");
const dryRun = args.has("--dry-run");
const demo = args.has("--demo");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadMovies(config) {
  if (demo) {
    const file = resolve(process.cwd(), "src/demo-movies.json");
    return JSON.parse(readFileSync(file, "utf8"));
  }
  assertTmdbConfig(config);
  return fetchLatestMovies(config);
}

async function runOnce(config) {
  const posted = loadPosted(config.dataFile);
  const movies = await loadMovies(config);
  const fresh = movies.filter((m) => !posted.has(m.id)).slice(0, config.maxPostsPerRun);

  if (!fresh.length) {
    console.log("فیلم جدیدی برای پست کردن نیست.");
    return 0;
  }

  if (!dryRun && !demo) {
    assertTelegramConfig(config);
    await verifyBot(config);
    await verifyChannel(config);
  }

  let sent = 0;
  for (const movie of fresh) {
    const post = buildPost(movie);
    if (dryRun || demo) {
      console.log("──────── پیش‌نمایش پست ────────");
      console.log(`عکس: ${post.imageUrl ?? "ندارد (متن ارسال می‌شود)"}`);
      console.log(post.caption);
      console.log("");
      sent += 1;
      continue;
    }
    await sendMoviePost(config, post);
    posted.add(movie.id);
    savePosted(config.dataFile, posted);
    sent += 1;
    console.log(`پست شد: ${movie.title} (${movie.id})`);
    await sendWebhook(config, "movie.posted", {
      movieId: movie.id,
      title: movie.title,
      postedAt: new Date().toISOString(),
    });
    await sleep(1200);
  }

  if (dryRun && !demo) {
    console.log(`حالت آزمایشی: ${sent} پست ساخته شد و چیزی ارسال یا ذخیره نشد.`);
  } else if (!dryRun) {
    console.log(`تمام شد. ${sent} پست ارسال شد.`);
  }
  return sent;
}

function msUntilNextHour(hour) {
  const now = new Date();
  const next = new Date(now);
  next.setHours(hour, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
}

async function runForever(config) {
  assertTelegramConfig(config);
  assertTmdbConfig(config);
  await verifyBot(config);
  const chat = await verifyChannel(config);
  console.log(`ربات آماده است. کانال: ${chat.title || config.channelId}`);
  console.log(`هر روز ساعت ${config.postHour}:00 اجرا می‌شود.`);

  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runOnce(config);
    } catch (error) {
      console.error(`خطا در اجرای زمان‌بندی‌شده: ${error.message}`);
    } finally {
      running = false;
    }
  };

  const scheduleNext = () => {
    const delay = msUntilNextHour(config.postHour);
    console.log(`اجرای بعدی: ${new Date(Date.now() + delay).toLocaleString("fa-IR")}`);
    setTimeout(async () => {
      await tick();
      scheduleNext();
    }, delay);
  };

  // یک بار در شروع اجرا کن تا پست‌های عقب‌افتاده ارسال شوند.
  await tick();
  scheduleNext();
}

const config = loadConfig();

try {
  if (once || dryRun || demo) {
    await runOnce(config);
    process.exit(0);
  } else {
    await runForever(config);
  }
} catch (error) {
  console.error(`خطا: ${error.message}`);
  process.exit(1);
}
