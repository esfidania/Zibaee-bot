import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadDotEnv() {
  const file = resolve(process.cwd(), ".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function toInt(value, fallback) {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? n : fallback;
}

export function loadConfig() {
  loadDotEnv();
  const env = process.env;
  return {
    botToken: env.TELEGRAM_BOT_TOKEN?.trim() || "",
    channelId: env.TELEGRAM_CHANNEL_ID?.trim() || "",
    tmdbApiKey: env.TMDB_API_KEY?.trim() || "",
    tmdbAccessToken: env.TMDB_ACCESS_TOKEN?.trim() || "",
    language: env.TMDB_LANGUAGE?.trim() || "fa-IR",
    region: env.TMDB_REGION?.trim() || "US",
    postHour: toInt(env.POST_HOUR, 10),
    maxPostsPerRun: toInt(env.MAX_POSTS_PER_RUN, 5),
    dataFile: env.DATA_FILE?.trim() || "data/posted.json",
    svixApiKey: env.SVIX_API_KEY?.trim() || "",
  };
}

export function assertTelegramConfig(config) {
  const missing = [];
  if (!config.botToken) missing.push("TELEGRAM_BOT_TOKEN");
  if (!config.channelId) missing.push("TELEGRAM_CHANNEL_ID");
  if (missing.length) {
    throw new Error(
      `متغیرهای محیطی لازم تنظیم نشده‌اند: ${missing.join(", ")}. فایل .env.example را به .env کپی کنید و مقدارها را پر کنید.`
    );
  }
}

export function assertTmdbConfig(config) {
  if (!config.tmdbApiKey && !config.tmdbAccessToken) {
    throw new Error(
      "هیچ کلید TMDB تنظیم نشده است. TMDB_API_KEY یا TMDB_ACCESS_TOKEN را در .env بگذارید."
    );
  }
}
