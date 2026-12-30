const TMDB_BASE = "https://api.themoviedb.org/3";

function buildHeaders(config) {
  const headers = { Accept: "application/json" };
  if (config.tmdbAccessToken) {
    headers.Authorization = `Bearer ${config.tmdbAccessToken}`;
  }
  return headers;
}

function buildUrl(path, config, params = {}) {
  const url = new URL(`${TMDB_BASE}${path}`);
  url.searchParams.set("language", params.language ?? config.language);
  if (params.region) url.searchParams.set("region", params.region);
  if (params.page) url.searchParams.set("page", String(params.page));
  if (!config.tmdbAccessToken && config.tmdbApiKey) {
    url.searchParams.set("api_key", config.tmdbApiKey);
  }
  return url;
}

async function request(path, config, params) {
  const res = await fetch(buildUrl(path, config, params), {
    headers: buildHeaders(config),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`TMDB ${res.status} برای ${path}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function addEnglishFallback(movies, config) {
  const result = [];
  for (const movie of movies) {
    const needsFallback =
      !movie.overview ||
      !movie.title ||
      movie.title === movie.original_title;
    if (!needsFallback) {
      result.push(movie);
      continue;
    }
    try {
      const en = await request(`/movie/${movie.id}`, config, {
        language: "en-US",
      });
      result.push({
        ...movie,
        title:
          movie.title && movie.title !== movie.original_title
            ? movie.title
            : en.title || movie.title,
        overview: movie.overview || en.overview || "",
      });
    } catch {
      result.push(movie);
    }
  }
  return result;
}

async function fetchList(path, config, region) {
  const data = await request(path, config, { region });
  const movies = Array.isArray(data.results) ? data.results : [];
  return addEnglishFallback(movies, config);
}

/**
 * فیلم‌های در حال اکران و به‌زودی را برمی‌گرداند، بدون تکرار،
 * مرتب‌شده بر اساس تاریخ انتشار (تازه‌ترین اول).
 */
export async function fetchLatestMovies(config) {
  const [nowPlaying, upcoming] = await Promise.all([
    fetchList("/movie/now_playing", config, config.region),
    fetchList("/movie/upcoming", config, config.region),
  ]);

  const byId = new Map();
  for (const movie of [...nowPlaying, ...upcoming]) {
    if (!movie || movie.id == null) continue;
    if (!byId.has(movie.id)) byId.set(movie.id, movie);
  }

  const today = new Date().toISOString().slice(0, 10);
  return [...byId.values()]
    .filter((m) => m.release_date && m.release_date <= addDays(today, 60))
    .sort((a, b) => (b.release_date || "").localeCompare(a.release_date || ""));
}

function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function posterUrl(movie) {
  if (movie.poster_path) {
    return `https://image.tmdb.org/t/p/w780${movie.poster_path}`;
  }
  return movie.poster_url || null;
}
