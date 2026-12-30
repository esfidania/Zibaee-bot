const API_BASE = "https://api.telegram.org";

async function call(config, method, payload) {
  const res = await fetch(`${API_BASE}/bot${config.botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(
      `Telegram ${method} failed (${res.status}): ${data.description || "unknown error"}`
    );
  }
  return data.result;
}

export async function verifyBot(config) {
  const me = await call(config, "getMe", {});
  if (!me?.is_bot) {
    throw new Error("توکن مربوط به یک ربات تلگرام نیست.");
  }
  return me;
}

export async function verifyChannel(config) {
  const chat = await call(config, "getChat", { chat_id: config.channelId });
  if (chat?.type !== "channel") {
    throw new Error(
      `مقصد ${config.channelId} یک کانال نیست (نوع: ${chat?.type || "نامشخص"}).`
    );
  }
  return chat;
}

export async function sendMoviePost(config, post) {
  if (post.imageUrl) {
    try {
      return await call(config, "sendPhoto", {
        chat_id: config.channelId,
        photo: post.imageUrl,
        caption: post.caption,
        parse_mode: "HTML",
      });
    } catch (error) {
      // اگر ارسال عکس شکست خورد، متن را بفرست تا پست از دست نرود.
      console.warn(`ارسال عکس ناموفق بود، متن ارسال می‌شود: ${error.message}`);
    }
  }
  return call(config, "sendMessage", {
    chat_id: config.channelId,
    text: post.caption,
    parse_mode: "HTML",
    disable_web_page_preview: false,
  });
}
