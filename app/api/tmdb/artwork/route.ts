import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const revalidate = 86400;

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";
const CACHE_HEADERS = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" };

function normalizeTitle(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function imageResult(posterUrl: string | null, backdropUrl: string | null, source: string, title: string, extra: { logoUrl?: string | null; rating?: number | null } = {}) {
  return NextResponse.json({ found: !!(posterUrl || backdropUrl), title, posterUrl, backdropUrl, source, logoUrl: extra.logoUrl || null, rating: extra.rating ?? null }, { headers: CACHE_HEADERS });
}

async function fromTmdb(title: string, year: string, type: "movie" | "tv", apiKey: string) {
  const searchUrl = new URL(`https://api.themoviedb.org/3/search/${type}`);
  searchUrl.searchParams.set("api_key", apiKey);
  searchUrl.searchParams.set("query", title);
  searchUrl.searchParams.set("include_adult", "false");
  if (year && /^\d{4}$/.test(year)) searchUrl.searchParams.set(type === "movie" ? "year" : "first_air_date_year", year);
  const response = await fetch(searchUrl, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  const data = await response.json();
  const results = Array.isArray(data.results) ? data.results : [];
  const wanted = normalizeTitle(title);
  const ranked = results.map((item: any) => {
    const candidate = normalizeTitle(type === "movie" ? (item.title || item.original_title || "") : (item.name || item.original_name || ""));
    const exact = candidate === wanted;
    const close = candidate.includes(wanted) || wanted.includes(candidate);
    const candidateYear = String((type === "movie" ? item.release_date : item.first_air_date) || "").slice(0, 4);
    const yearMatch = !!year && candidateYear === year;
    return { item, score: (exact ? 100 : close ? 35 : 0) + (yearMatch ? 25 : 0) + (Number(item.popularity) || 0) / 1000 };
  }).sort((a: any, b: any) => b.score - a.score);
  const match = ranked[0]?.item;
  if (!match || ranked[0].score < 35 || (!match.poster_path && !match.backdrop_path)) return null;
  let logoUrl: string | null = null;
  try {
    const imagesUrl = new URL(`https://api.themoviedb.org/3/${type}/${match.id}/images`);
    imagesUrl.searchParams.set("api_key", apiKey);
    imagesUrl.searchParams.set("include_image_language", "en,null");
    const imagesResponse = await fetch(imagesUrl, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(6000) });
    if (imagesResponse.ok) {
      const images = await imagesResponse.json();
      const logos = Array.isArray(images.logos) ? images.logos : [];
      const logo = logos.find((item: any) => item.iso_639_1 === "en") || logos.find((item: any) => item.iso_639_1 === null) || logos[0];
      if (logo?.file_path) logoUrl = TMDB_IMAGE_BASE + "/w500" + logo.file_path;
    }
  } catch { /* logo is optional */ }
  return {
    posterUrl: match.poster_path ? TMDB_IMAGE_BASE + "/w500" + match.poster_path : null,
    backdropUrl: match.backdrop_path ? TMDB_IMAGE_BASE + "/w1280" + match.backdrop_path : null,
    logoUrl,
    rating: typeof match.vote_average === "number" && match.vote_average > 0 ? match.vote_average : null,
    title: type === "movie" ? match.title : match.name,
  };
}

async function fromTvmaze(title: string, year: string) {
  const url = new URL("https://api.tvmaze.com/search/shows");
  url.searchParams.set("q", title);
  const response = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(7000) });
  if (!response.ok) return null;
  const results = await response.json();
  const wanted = normalizeTitle(title);
  const ranked = (Array.isArray(results) ? results : []).map((entry: any) => {
    const show = entry?.show;
    const candidate = normalizeTitle(show?.name || "");
    const exact = candidate === wanted;
    const close = candidate.includes(wanted) || wanted.includes(candidate);
    const showYear = String(show?.premiered || "").slice(0, 4);
    return { show, score: (exact ? 100 : close ? 35 : 0) + (year && showYear === year ? 25 : 0) + (Number(entry?.score) || 0) };
  }).sort((a: any, b: any) => b.score - a.score);
  const match = ranked[0];
  const image = match?.show?.image;
  if (!match || match.score < 35 || !image) return null;
  return { posterUrl: image.original || image.medium || null, backdropUrl: null, title: match.show.name };
}

async function fromOmdb(title: string, year: string, type: "movie" | "series", apiKey: string) {
  const url = new URL("https://www.omdbapi.com/");
  url.searchParams.set("apikey", apiKey);
  url.searchParams.set("s", title);
  url.searchParams.set("type", type);
  if (year && /^\d{4}$/.test(year)) url.searchParams.set("y", year);
  const response = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(7000) });
  if (!response.ok) return null;
  const data = await response.json();
  const wanted = normalizeTitle(title);
  const results = Array.isArray(data.Search) ? data.Search : [];
  const match = results.find((item: any) => normalizeTitle(item.Title || "") === wanted) || results[0];
  if (!match || !match.Poster || match.Poster === "N/A") return null;
  return { posterUrl: match.Poster as string, backdropUrl: null, title: match.Title as string };
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const title = (params.get("title") || "").trim().slice(0, 180);
  const year = (params.get("year") || "").trim();
  const type = params.get("type") === "tv" ? "tv" : "movie";
  if (!title) return NextResponse.json({ error: "A title is required." }, { status: 400 });

  // Priority: TMDB -> TVmaze (series) -> OMDb (optional key) -> existing Plex artwork in the client.
  if (process.env.TMDB_API_KEY) {
    try {
      const result = await fromTmdb(title, year, type, process.env.TMDB_API_KEY);
      if (result) return imageResult(result.posterUrl, result.backdropUrl, "tmdb", result.title, { logoUrl: result.logoUrl, rating: result.rating });
    } catch { /* continue to the backup providers */ }
  }

  if (type === "tv") {
    try {
      const result = await fromTvmaze(title, year);
      if (result) return imageResult(result.posterUrl, result.backdropUrl, "tvmaze", result.title);
    } catch { /* continue to OMDb and Plex */ }
  }

  if (process.env.OMDB_API_KEY) {
    try {
      const result = await fromOmdb(title, year, type === "tv" ? "series" : "movie", process.env.OMDB_API_KEY);
      if (result) return imageResult(result.posterUrl, result.backdropUrl, "omdb", result.title);
    } catch { /* continue to the existing Plex artwork */ }
  }

  return imageResult(null, null, "plex", title);
}
