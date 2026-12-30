import { posterUrl } from "./tmdb.js";

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function truncate(text, max) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function formatDate(isoDate) {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${y}/${m}/${d}`;
}

export function buildCaption(movie) {
  const title = escapeHtml(movie.title || movie.original_title || "بدون عنوان");
  const original =
    movie.original_title && movie.original_title !== movie.title
      ? `\n<b>عنوان اصلی:</b> ${escapeHtml(movie.original_title)}`
      : "";

  const lines = [`🎬 <b>${title}</b>${original}`];

  const year = movie.release_date ? movie.release_date.slice(0, 4) : "";
  if (year) lines.push(`📅 <b>سال انتشار:</b> ${escapeHtml(year)} (${escapeHtml(formatDate(movie.release_date))})`);

  if (typeof movie.vote_average === "number" && movie.vote_average > 0) {
    lines.push(`⭐ <b>امتیاز:</b> ${movie.vote_average.toFixed(1)} از ۱۰`);
  }

  const overview = truncate(movie.overview, 700);
  if (overview) {
    lines.push("", `📝 ${escapeHtml(overview)}`);
  }

  if (movie.id != null) {
    const link = `https://www.themoviedb.org/movie/${movie.id}?language=${encodeURIComponent("fa-IR")}`;
    lines.push("", `🔗 <a href="${link}">اطلاعات بیشتر در TMDB</a>`);
  }

  lines.push("", "#فیلم #سینما");
  return lines.join("\n");
}

export function buildPost(movie) {
  return {
    movieId: movie.id,
    caption: buildCaption(movie),
    imageUrl: posterUrl(movie),
  };
}
