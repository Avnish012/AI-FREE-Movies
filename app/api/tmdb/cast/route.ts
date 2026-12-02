import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const revalidate = 86400;

const IMAGE_BASE = "https://image.tmdb.org/t/p";
const CACHE_HEADERS = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" };

function clean(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 180) : "";
}
function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
async function tmdb(path: string, key: string) {
  const url = new URL("https://api.themoviedb.org/3" + path);
  url.searchParams.set("api_key", key);
  const response = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error("TMDB indisponible (" + response.status + ").");
  return response.json();
}

export async function GET(request: NextRequest) {
  const key = process.env.TMDB_API_KEY;
  if (!key) return NextResponse.json({ error: "La clé TMDB n'est pas configurée sur le serveur." }, { status: 503, headers: CACHE_HEADERS });
  const params = request.nextUrl.searchParams;
  const personId = clean(params.get("personId"));
  try {
    if (personId && /^\d+$/.test(personId)) {
      const person = await tmdb("/person/" + personId + "?append_to_response=movie_credits,tv_credits", key);
      const movieCredits = Array.isArray(person.movie_credits?.cast) ? person.movie_credits.cast : [];
      const tvCredits = Array.isArray(person.tv_credits?.cast) ? person.tv_credits.cast : [];
      const filmography = [...movieCredits.map((item: any) => ({ id: item.id, title: item.title || item.original_title || "", year: String(item.release_date || "").slice(0, 4), type: "Film", role: item.character || "", posterUrl: item.poster_path ? IMAGE_BASE + "/w185" + item.poster_path : null, popularity: Number(item.popularity) || 0 })), ...tvCredits.map((item: any) => ({ id: item.id, title: item.name || item.original_name || "", year: String(item.first_air_date || "").slice(0, 4), type: "Série", role: item.character || "", posterUrl: item.poster_path ? IMAGE_BASE + "/w185" + item.poster_path : null, popularity: Number(item.popularity) || 0 }))].filter((item: any) => item.title).sort((a: any, b: any) => b.popularity - a.popularity).slice(0, 18);
      return NextResponse.json({
        person: {
          id: person.id,
          name: person.name || "",
          biography: person.biography || "",
          knownFor: person.known_for_department || "",
          birthday: person.birthday || "",
          placeOfBirth: person.place_of_birth || "",
          profileUrl: person.profile_path ? IMAGE_BASE + "/w500" + person.profile_path : null,
          filmography,
        },
      }, { headers: CACHE_HEADERS });
    }

    const title = clean(params.get("title"));
    const year = clean(params.get("year"));
    if (!title) return NextResponse.json({ error: "Titre manquant." }, { status: 400 });
    const search = await tmdb("/search/movie?query=" + encodeURIComponent(title) + "&include_adult=false" + (year && /^\d{4}$/.test(year) ? "&year=" + year : ""), key);
    const results = Array.isArray(search.results) ? search.results : [];
    const wanted = normalize(title);
    const ranked = results.map((item: any) => {
      const candidate = normalize(item.title || item.original_title || "");
      const exact = candidate === wanted;
      const close = candidate.includes(wanted) || wanted.includes(candidate);
      const candidateYear = String(item.release_date || "").slice(0, 4);
      return { item, score: (exact ? 100 : close ? 35 : 0) + (year && candidateYear === year ? 25 : 0) + (Number(item.popularity) || 0) / 1000 };
    }).sort((a: any, b: any) => b.score - a.score);
    const match = ranked[0];
    if (!match || match.score < 35) return NextResponse.json({ cast: [] }, { headers: CACHE_HEADERS });
    const credits = await tmdb("/movie/" + match.item.id + "/credits", key);
    const cast = (Array.isArray(credits.cast) ? credits.cast : []).slice(0, 16).map((person: any) => ({
      id: person.id,
      name: person.name || "",
      character: person.character || "",
      profileUrl: person.profile_path ? IMAGE_BASE + "/w185" + person.profile_path : null,
    })).filter((person: any) => person.name);
    return NextResponse.json({ cast }, { headers: CACHE_HEADERS });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de charger les acteurs." }, { status: 502, headers: CACHE_HEADERS });
  }
}
