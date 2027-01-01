import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertTelegramConfig, loadConfig } from "./config.js";
import { escapeHtml } from "./format.js";
import { loadPosted, savePosted } from "./store.js";
import { sendMoviePost, verifyBot, verifyChannel } from "./telegram.js";

const PRODUCTS_FILE = resolve(process.cwd(), "src/products.json");
const STATE_FILE = "data/product-state.json";
const faNum = (n) => Number(n).toLocaleString("fa-IR");
const DIGIKALA_ADDRESS = "تهران، خیابان گاندی جنوبی، نبش خیابان ۲۱، پلاک ۲۸";
const DIGIKALA_PHONE = "۰۲۱-۶۱۹۳۰۰۰۰ (۲۴ ساعته، ۷ روز هفته)";

export function loadProducts() {
  return JSON.parse(readFileSync(PRODUCTS_FILE, "utf8"));
}

export function buildProductCaption(product) {
  const lines = [
    "🛍 <b>پیشنهاد باکلاس زیبایی</b>",
    "",
    `<b>${escapeHtml(product.name)}</b>`,
    "",
    `🏷 <b>دسته:</b> ${escapeHtml(product.category)}`,
    `💰 <b>قیمت:</b> ${faNum(product.priceToman)} تومان`,
    `🏪 <b>فروشنده:</b> ${escapeHtml(product.seller)} (${escapeHtml(product.shipping || "داخل ایران")})`,
    `📍 <b>آدرس:</b> ${escapeHtml(product.sellerAddress || DIGIKALA_ADDRESS)}`,
    `📞 <b>تماس:</b> ${escapeHtml(product.sellerPhone || DIGIKALA_PHONE)}`,
  ];
  if (product.note) lines.push("", `📝 ${escapeHtml(product.note)}`);
  lines.push("", "⚠️ قیمت ممکن است تغییر کند.", "", "#پیشنهاد_خرید #زیبایی");
  return lines.join("\n");
}

export async function postNextProduct(config, { dryRun = false } = {}) {
  const products = loadProducts();
  if (!products.length) throw new Error("فهرست محصولات خالی است.");
  const posted = loadPosted(config.dataFile);
  const postedNames = posted.size ? [...posted] : [];
  let product = products.find((p) => !postedNames.includes(`product:${p.name}`));
  if (!product) {
    posted.clear();
    savePosted(config.dataFile, posted);
    product = products[0];
  }
  const caption = buildProductCaption(product);
  if (dryRun) {
    console.log(caption);
    console.log("IMAGE:", product.image);
    return product;
  }
  assertTelegramConfig(config);
  await verifyBot(config);
  await verifyChannel(config);
  await sendMoviePost(config, { caption, imageUrl: product.image });
  posted.add(`product:${product.name}`);
  savePosted(config.dataFile, posted);
  console.log(`محصول پست شد: ${product.name}`);
  return product;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const config = loadConfig();
  config.dataFile = process.env.PRODUCT_DATA_FILE?.trim() || STATE_FILE;
  try {
    await postNextProduct(config, { dryRun: process.argv.includes("--dry-run") });
  } catch (error) {
    console.error(`خطا: ${error.message}`);
    process.exit(1);
  }
}
