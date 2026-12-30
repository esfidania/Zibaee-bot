import { Svix } from "svix";

// هر پروژه در Svix یک application دارد؛ با uid ثابت ساخته یا پیدا می‌شود.
const APP_UID = "movie-channel-bot";
const APP_NAME = "Movie Channel Bot";

let client;
let appIdPromise;

export function webhooksEnabled(config) {
  return Boolean(config.svixApiKey);
}

function getClient(config) {
  if (!client) client = new Svix(config.svixApiKey);
  return client;
}

function getAppId(config) {
  if (!appIdPromise) {
    appIdPromise = getClient(config)
      .application.getOrCreate({ name: APP_NAME, uid: APP_UID })
      .then((app) => app.id)
      .catch((error) => {
        appIdPromise = undefined;
        throw error;
      });
  }
  return appIdPromise;
}

// رویداد را به Svix می‌فرستد تا با امضای Standard Webhooks و با تلاش دوباره به مقصدهای مشتری تحویل شود.
export async function sendWebhook(config, eventType, payload) {
  if (!webhooksEnabled(config)) return null;
  try {
    const appId = await getAppId(config);
    return await getClient(config).message.create(appId, { eventType, payload });
  } catch (error) {
    console.warn(`ارسال وب‌هوک ${eventType} به Svix ناموفق بود: ${error.message}`);
    return null;
  }
}
