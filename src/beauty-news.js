import { resolve } from "node:path";
import { assertTelegramConfig, loadConfig } from "./config.js";
import { escapeHtml } from "./format.js";
import { loadPosted, savePosted } from "./store.js";

const FEEDS = [
  { name: "Allure", url: "https://www.allure.com/feed/rss", topic: "beauty" },
  { name: "WWD Beauty", url: "https://wwd.com/beauty-industry-news/feed/", topic: "beauty" },
  { name: "Cosmetics Business", url: "https://cosmeticsbusiness.com/rss", topic: "beauty" },
  { name: "Refinery29 Beauty", url: "https://www.refinery29.com/en-us/beauty/rss.xml", topic: "beauty" },
  { name: "Glamour", url: "https://www.glamour.com/feed/rss", topic: "beauty" },
  { name: "Elle Beauty", url: "https://www.elle.com/rss/beauty.xml/", topic: "beauty" },
  { name: "Harper's Bazaar Beauty", url: "https://www.harpersbazaar.com/rss/beauty.xml/", topic: "beauty" },
  { name: "Prevention", url: "https://www.prevention.com/rss/all.xml", topic: "health" },
  { name: "Healthline", url: "https://www.healthline.com/rss/health-news", topic: "health" },
  { name: "سلامت نیوز", url: "https://www.salamatnews.com/rss", topic: "health", persian: true },
  { name: "سالمتی‌نیوز", url: "https://salamatinews.com/rss", topic: "health", persian: true, autoTopic: true },
  { name: "دیجی‌کالا مگ", url: "https://mag.digikala.com/feed", topic: "beauty", persian: true, autoTopic: true, titleOnly: true, general: true },
  { name: "نمناک", url: "https://namnak.com/rss", topic: "beauty", persian: true, autoTopic: true, titleOnly: true, general: true },
  { name: "ایرنا", url: "https://www.irna.ir/rss", topic: "health", persian: true, autoTopic: true, titleOnly: true, general: true },
  { name: "همشهری آنلاین", url: "https://www.hamshahrionline.ir/rss", topic: "health", persian: true, autoTopic: true, titleOnly: true, general: true },
  { name: "باشگاه خبرنگاران", url: "https://www.yjc.ir/fa/rss/allnews", topic: "health", persian: true, autoTopic: true, titleOnly: true, general: true },
  { name: "تابناک", url: "https://www.tabnak.ir/fa/rss/allnews", topic: "health", persian: true, autoTopic: true, titleOnly: true, general: true },
];

// مجلهٔ خانومی فید RSS ندارد؛ آخرین مقاله‌ها را از نقشهٔ سایت می‌خوانیم.
const KHANOUMI_SITEMAPS = [
  "https://www.khanoumi.com/blog/post-sitemap2.xml",
  "https://www.khanoumi.com/blog/post-sitemap.xml",
];
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

const DATA_FILE = "data/beauty-posted.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decodeEntities(text) {
  return String(text || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#039;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&hellip;", "…")
    .replaceAll("&mdash;", "—")
    .replaceAll("&ndash;", "–");
}

function stripHtml(text) {
  return decodeEntities(String(text || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function tag(item, name) {
  const match = item.match(
    new RegExp(`<${name}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`, "i")
  );
  return match ? match[1].trim() : "";
}

const BEAUTY_WORDS = /beaut|skin|hair|makeup|make-up|nail|perfume|fragrance|cosmetic|serum|sunscreen|spf|lipstick|mascara|brow|lash|acne|retinol|dermatolog|salon|collagen|cleanser|moisturi|anti-aging|antiaging|wrinkle|pdrn|scalp|blush|foundation|concealer|facial|laser|botox|filler|glow|wellness|self-care/i;
const HEALTH_WORDS = /health|disease|symptom|doctor|cancer|diabetes|heart|blood pressure|sleep|diet|nutrition|weight loss|fitness|exercise|mental health|anxiety|depression|immune|vaccine|medicine|drug|pain|brain|pregnan|menopausal|vitamin|hormone|thyroid|cholesterol|stroke|allerg|infection|surgery|therapy|hospital|kidney|liver|lung|bone|dental/i;
const FA_BOUND = "(?<![\\u0600-\\u06FF\\u200c])";
const FA_END = "(?![\\u0600-\\u06FF\\u200c])";
const faRe = (words) => new RegExp(`${FA_BOUND}(?:${words})${FA_END}`);
const FA_BEAUTY_WORDS = faRe("زیبایی|زیبائی|پوست|پوستی|رنگ مو|کاشت مو|ریزش مو|موی|موها|موهای|آرایش|آرایشی|آرایشگاه|ناخن|عطر|ادکلن|کرم|ماسک|ضدآفتاب|بوتاکس|لیزر|ژل|کلاژن|مراقبت|پیلینگ|میکاپ|رژ لب|خط چشم|سرم|شامپو|موخوره|سفیدکننده|لک صورت|جوانسازی|فیلر|عمل بینی|کراتین|تتو");
const FA_HEALTH_WORDS = faRe("سلامت|سلامتی|درمان|درمانی|بیماری|پزشک|پزشکی|دارو|تغذیه|خواب|ورزش|قلب|دیابت|سرطان|کلیه|کبد|ریه|معده|روده|استخوان|دندان|دندانپزشکی|چشم|سردرد|میگرن|اضطراب|افسردگی|ویتامین|هورمون|تیروئید|بارداری|یائسگی|زایمان|جراحی|واکسن|عفونت|آلرژی|فشار خون|چربی خون|لاغری|رژیم غذایی|رژیم لاغری|کاهش وزن|سیستم ایمنی|مغز|اعصاب|روان|پیری|آلزایمر|ام‌اس|ام اس|ویروس|آنفلوآنزا|کرونا|مفصل|قرص|مکمل|پروتئین|کالری|یبوست|خستگی|استرس|آکنه|جوش");
// برای فیدهای خبری عمومی، فقط واژه‌های دقیق و مرتبط با سلامت یا زیبایی قبول می‌شود.
const GENERAL_BEAUTY_WORDS = faRe("زیبایی|زیبائی|آرایشی|آرایشگاه|آرایش صورت|آرایش عروس|لوازم آرایش|پوست|پوستی|موی|موها|موهای|ناخن|کاشت ناخن|ابرو|مژه|عطر|ادکلن|ضدآفتاب|بوتاکس|لیزر|میکاپ|شامپو|جوانسازی|کاشت مو|ریزش مو|رنگ مو|عمل بینی|محصولات بهداشتی|بهداشتی");
const GENERAL_HEALTH_WORDS = faRe("سلامت|سلامتی|بیماری|پزشک|پزشکی|پزشکان|بیمارستان|پرستار|دارو|درمان|درمانی|تغذیه|دیابت|سرطان|واکسن|ویروس|آنفلوآنزا|کرونا|قلب|فشار خون|چربی خون|کلسترول|کلیه|کبد|رژیم غذایی|رژیم لاغری|لاغری|کاهش وزن|ورزش|خواب|افسردگی|اضطراب|بارداری|زایمان|ویتامین|مکمل|هورمون|تیروئید|دندان|دندانپزشکی|چشم|شنوایی|مغز|اعصاب|آلرژی|عفونت|جراحی|سکته|آلزایمر|ام اس|بهداشت|ژنتیک");

// خبرهای سیاسی و غیرمرتبط هرگز نباید در کانال سلامت و زیبایی پست شوند.
const POLITICAL_WORDS = faRe("سیاسی|سیاست|وزیر خارجه|وزارت خارجه|وزیر امور خارجه|کابینه|رژیم صهیونیستی|رژیم اسرائیل|اسرائیل|تحریم|مذاکرات|برجام|انتخابات|رئیس جمهور|رهبر انقلاب|مجلس شورای اسلامی|نیروهای مسلح|جنگ");

function hasPersian(text) {
  return /[\u0600-\u06FF]/.test(String(text || ""));
}

function detectTopic(item, general = false) {
  const text = `${item.title} ${item.summary}`;
  if (general && POLITICAL_WORDS.test(text)) return null;
  if (hasPersian(text)) {
    const beautyRe = general ? GENERAL_BEAUTY_WORDS : FA_BEAUTY_WORDS;
    const healthRe = general ? GENERAL_HEALTH_WORDS : FA_HEALTH_WORDS;
    if (beautyRe.test(text)) return "beauty";
    if (healthRe.test(text)) return "health";
    return null;
  }
  if (BEAUTY_WORDS.test(text)) return "beauty";
  if (HEALTH_WORDS.test(text)) return "health";
  return null;
}

export function parseFeed(xml, feedName, feedTopic, opts = {}) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);
  return items
    .map((item) => ({
      title: stripHtml(tag(item, "title")),
      link: tag(item, "link") || tag(item, "guid"),
      summary: stripHtml(tag(item, "description")).slice(0, 400),
      date: new Date(tag(item, "pubDate") || tag(item, "dc:date")),
      source: feedName,
      feedTopic: feedTopic || "beauty",
      autoTopic: Boolean(opts.autoTopic),
      titleOnly: Boolean(opts.titleOnly),
      general: Boolean(opts.general),
    }))
    .filter((e) => e.title && e.link && !Number.isNaN(e.date.getTime()));
}

async function fetchKhanoumi(days) {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  let entries = [];
  for (const sitemap of KHANOUMI_SITEMAPS) {
    const res = await fetch(sitemap, {
      headers: { "User-Agent": BROWSER_UA },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) continue;
    const xml = await res.text();
    entries = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)]
      .map((m) => ({ link: m[1].trim(), date: new Date(m[2].trim()) }))
      .filter((e) => e.link && !Number.isNaN(e.date.getTime()) && e.date.getTime() >= cutoff);
    if (entries.length) break;
  }
  entries.sort((a, b) => b.date - a.date);
  const posts = await Promise.allSettled(
    entries.slice(0, 8).map(async (entry) => {
      const res = await fetch(entry.link, {
        headers: { "User-Agent": BROWSER_UA },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const meta = (name) => {
        const m = html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']+)["']`, "i"));
        return m ? decodeEntities(m[1]).trim() : "";
      };
      const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const title = stripHtml(meta("og:title") || (titleTag ? titleTag[1] : ""));
      const summary = stripHtml(meta("og:description") || meta("description")).slice(0, 400);
      if (!title) throw new Error("no title");
      return {
        title,
        link: entry.link,
        summary,
        date: entry.date,
        source: "خانومی",
        feedTopic: "beauty",
        autoTopic: true,
        titleOnly: false,
        general: false,
      };
    })
  );
  return posts.filter((p) => p.status === "fulfilled").map((p) => p.value);
}

export async function fetchBeautyNews({ days = 7, limit = 5 } = {}) {
  const results = await Promise.allSettled([
    ...FEEDS.map(async (feed) => {
      const res = await fetch(feed.url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; BeautyNewsBot/1.0)", Accept: "application/rss+xml, application/xml, text/xml" },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseFeed(await res.text(), feed.name, feed.topic, feed);
    }),
    fetchKhanoumi(days),
  ]);

  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const seen = new Set();
  const news = [];
  for (const r of results) {
    if (r.status === "rejected") {
      console.warn(`دریافت یک فید ناموفق بود: ${r.reason?.message || r.reason}`);
      continue;
    }
    for (const item of r.value) {
      if (item.date.getTime() < cutoff) continue;
      const topic = detectTopic(item.titleOnly ? { ...item, summary: "" } : item, item.general);
      if (!topic) continue;
      item.topic = item.feedTopic === "health" && !item.autoTopic ? "health" : topic;
      const key = item.link.split("?")[0];
      if (seen.has(key)) continue;
      seen.add(key);
      news.push(item);
    }
  }

  return news.sort((a, b) => b.date - a.date).slice(0, limit);
}

async function translateText(text) {
  if (!text) return "";
  const q = encodeURIComponent(text);
  try {
    const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=fa&dt=t&q=${q}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const data = await res.json();
      const out = (data?.[0] || []).map((part) => part?.[0] || "").join("").trim();
      if (out) return out;
    }
  } catch {}
  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${q}&langpair=en|fa`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const data = await res.json();
      const out = data?.responseData?.translatedText?.trim();
      if (out && !/^MYMEMORY WARNING/i.test(out)) return out;
    }
  } catch {}
  return "";
}

function shorten(text, max) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const stop = Math.max(cut.lastIndexOf("."), cut.lastIndexOf("؟"), cut.lastIndexOf("!"));
  return stop > max * 0.5 ? cut.slice(0, stop + 1) : `${cut.trimEnd()}…`;
}

async function localize(item) {
  const persian = hasPersian(`${item.title} ${item.summary}`);
  if (persian) {
    return { ...item, summary: shorten(item.summary, 200) };
  }
  const [title, summary] = await Promise.all([
    translateText(item.title),
    translateText(item.summary),
  ]);
  return { ...item, title: title || item.title, summary: shorten(summary, 200) };
}

function formatDate(date) {
  return new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function buildNewsPost(item) {
  const health = item.topic === "health";
  const lines = [
    health ? "🩺 <b>خبر سلامت</b>" : "💄 <b>خبر زیبایی</b>",
    "",
    `<b>${escapeHtml(item.title)}</b>`,
    "",
  ];
  if (item.summary) lines.push(escapeHtml(item.summary), "");
  lines.push(
    `📅 ${escapeHtml(formatDate(item.date))} | 🌐 منبع: ${escapeHtml(item.source)}`,
    "",
    health ? "#سلامت #تندرستی" : "#زیبایی #پوست_و_مو",
    "",
    "📣 کانال ما: @salamatiVA2zibaee"
  );
  return lines.join("\n");
}

async function postNews(config, news) {
  assertTelegramConfig(config);
  const { verifyBot, verifyChannel } = await import("./telegram.js");
  await verifyBot(config);
  await verifyChannel(config);

  for (const item of news) {
    const res = await fetch(
      `https://api.telegram.org/bot${config.botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: config.channelId,
          text: buildNewsPost(item),
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      throw new Error(`ارسال خبر ناموفق بود (${res.status}): ${data.description || "unknown error"}`);
    }
    posted.add(item.link.split("?")[0]);
    savePosted(config.dataFile, posted);
    console.log(`پست شد: ${item.title}`);
    await sleep(1200);
  }
}

const posted = new Set();
let dataFile = DATA_FILE;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const valueOf = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? Number.parseInt(args[i + 1], 10) : fallback;
};
const days = valueOf("--days", 7);
const limit = valueOf("--limit", 5);

const config = loadConfig();
dataFile = process.env.BEAUTY_DATA_FILE?.trim() || DATA_FILE;
config.dataFile = dataFile;

try {
  const all = await fetchBeautyNews({ days, limit: Math.max(limit, 30) });
  const already = loadPosted(dataFile);
  for (const link of already) posted.add(link);
  const fresh = all.filter((n) => !posted.has(n.link.split("?")[0])).slice(0, limit);

  if (!fresh.length) {
    console.log("خبر تازه‌ای در این بازه پیدا نشد.");
    process.exit(0);
  }

  const localized = [];
  for (const item of fresh) {
    localized.push(await localize(item));
  }

  if (dryRun) {
    console.log(`${localized.length} خبر تازه پیدا شد (حالت آزمایشی، چیزی ارسال نشد):\n`);
    for (const item of localized) {
      console.log("────────");
      console.log(buildNewsPost(item));
      console.log("");
    }
    process.exit(0);
  }

  await postNews(config, localized);
  console.log(`تمام شد. ${localized.length} خبر ارسال شد.`);
} catch (error) {
  console.error(`خطا: ${error.message}`);
  process.exit(1);
}
