import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const revalidate = 86400;

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

function normalizeTitle(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export async function GET(request: NextRequest) {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "TMDB_API_KEY is not configured." }, { status: 503 });
  }

  const params = request.nextUrl.searchParams;
  const title = (params.get("title") || "").trim().slice(0, 180);
  const year = (params.get("year") || "").trim();
  const type = params.get("type") === "tv" ? "tv" : "movie";
  if (!title) return NextResponse.json({ error: "A title is required." }, { status: 400 });

  try {
    const searchUrl = new URL(`https://api.themoviedb.org/3/search/${type}`);
    searchUrl.searchParams.set("api_key", apiKey);
    searchUrl.searchParams.set("query", title);
    searchUrl.searchParams.set("include_adult", "false");
    if (year && /^\\d{4}$/.test(year)) {
      searchUrl.searchParams.set(type === "movie" ? "year" : "first_air_date_year", year);
    }

    const searchResponse = await fetch(searchUrl, { next: { revalidate: 86400 } });
    if (!searchResponse.ok) {
      return NextResponse.json({ error: "TMDB search failed." }, { status: 502 });
    }

    const searchData = await searchResponse.json();
    const results = Array.isArray(searchData.results) ? searchData.results : [];
    const wanted = normalizeTitle(title);
    const ranked = results.map((item: any) => {
      const candidate = normalizeTitle(type === "movie"
        ? (item.title || item.original_title || "")
        : (item.name || item.original_name || ""));
      const exact = candidate === wanted;
      const close = candidate.includes(wanted) || wanted.includes(candidate);
      const candidateYear = String((type === "movie" ? item.release_date : item.first_air_date) || "").slice(0, 4);
      const yearMatch = !!year && candidateYear === year;
      return { item, score: (exact ? 100 : close ? 35 : 0) + (yearMatch ? 25 : 0) + (Number(item.popularity) || 0) / 1000 };
    }).sort((a: any, b: any) => b.score - a.score);

    const match = ranked[0]?.item;
    if (!match || ranked[0].score < 35 || (!match.poster_path && !match.backdrop_path)) {
      return NextResponse.json({ found: false }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
    }

    return NextResponse.json({
      found: true,
      id: match.id,
      title: type === "movie" ? match.title : match.name,
      posterUrl: match.poster_path ? TMDB_IMAGE_BASE + "/w500" + match.poster_path : null,
      backdropUrl: match.backdrop_path ? TMDB_IMAGE_BASE + "/w1280" + match.backdrop_path : null,
    }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch {
    return NextResponse.json({ error: "Unable to retrieve artwork from TMDB." }, { status: 502 });
  }
}
