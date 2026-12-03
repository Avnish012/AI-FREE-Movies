import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const PROJECT_ID = "ai-free-movies";
const FIREBASE_API_KEY = "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw";

async function getAdminUser(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!idToken) throw new Error("Connecte-toi avec le compte administrateur.");
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Session expirée. Reconnecte-toi.");
  const identity = await response.json();
  const uid = identity.users?.[0]?.localId;
  if (!uid) throw new Error("Utilisateur introuvable.");
  const adminResponse = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${uid}`, { headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store" });
  if (!adminResponse.ok || (await adminResponse.json()).fields?.active?.booleanValue !== true) throw new Error("Accès temporairement réservé à l’administrateur pendant les tests Plex.");
  return idToken;
}

function readPlexToken(fields: Record<string, { stringValue?: string }>) {
  const token = fields.plexToken?.stringValue;
  if (!token) throw new Error("Connexion Plex à renouveler : reconnecte le serveur depuis l’administration.");
  return token;
}

async function getPlexConfig(idToken: string) {
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/integrations/plex`,
    { headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store" }
  );
  if (response.status === 404) throw new Error("Aucun serveur Plex n'est connecté. Connecte-le depuis l'administration.");
  if (!response.ok) throw new Error("Impossible de lire la connexion Plex.");
  const document = await response.json();
  const fields = document.fields || {};
  const serverUrl = fields.serverUrl?.stringValue;
  if (!serverUrl) throw new Error("Adresse du serveur Plex introuvable.");
  return { serverUrl: serverUrl.replace(/\/$/, ""), token: readPlexToken(fields) };
}

async function plexFetch(serverUrl: string, token: string, path: string) {
  const url = new URL(path, serverUrl);
  if (url.origin !== new URL(serverUrl).origin || !path.startsWith("/")) throw new Error("Chemin Plex invalide.");
  const response = await fetch(url, {
    headers: { "X-Plex-Token": token, Accept: "application/json" },
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Plex a répondu avec le code ${response.status}.`);
  return response;
}

export async function GET(request: NextRequest) {
  try {
    const idToken = await getAdminUser(request);
    const { serverUrl, token } = await getPlexConfig(idToken);
    const showKey = request.nextUrl.searchParams.get("show");
    if (showKey) {
      if (!/^\d+$/.test(showKey)) throw new Error("Identifiant de série invalide.");
      const seasonsResponse = await plexFetch(serverUrl, token, `/library/metadata/${encodeURIComponent(showKey)}/children`);
      const seasonsData = await seasonsResponse.json();
      const rawSeasons = seasonsData.MediaContainer?.Metadata || [];
      const seasonItems = Array.isArray(rawSeasons) ? rawSeasons : [rawSeasons];
      const seasons = [];
      for (const season of seasonItems) {
        if (String(season.type || "") !== "season") continue;
        const episodesResponse = await plexFetch(serverUrl, token, `/library/metadata/${encodeURIComponent(String(season.ratingKey || ""))}/children`);
        const episodesData = await episodesResponse.json();
        const rawEpisodes = episodesData.MediaContainer?.Metadata || [];
        const episodeItems = Array.isArray(rawEpisodes) ? rawEpisodes : [rawEpisodes];
        seasons.push({
          ratingKey: String(season.ratingKey || ""),
          index: typeof season.index === "number" ? season.index : 0,
          title: String(season.title || ""),
          summary: String(season.summary || ""),
          thumb: String(season.thumb || ""),
          episodes: episodeItems.filter((episode: any) => String(episode.type || "") === "episode").map((episode: any) => ({
            ratingKey: String(episode.ratingKey || ""),
            index: typeof episode.index === "number" ? episode.index : 0,
            title: String(episode.title || "Épisode"),
            summary: String(episode.summary || ""),
            duration: typeof episode.duration === "number" ? episode.duration : null,
            thumb: String(episode.thumb || ""),
            year: episode.year ? String(episode.year) : "",
            rating: typeof episode.rating === "number" ? episode.rating : null,
          })).sort((a: any, b: any) => a.index - b.index),
        });
      }
      seasons.sort((a: any, b: any) => a.index - b.index);
      return NextResponse.json({ seasons });
    }
    const sectionsResponse = await plexFetch(serverUrl, token, "/library/sections");
    const sectionsData = await sectionsResponse.json();
    const rawSections = sectionsData.MediaContainer?.Directory || [];
    const sections = Array.isArray(rawSections) ? rawSections : [rawSections];
    const movies: any[] = [];
    const series: any[] = [];

    for (const section of sections) {
      const type = String(section.type || "");
      if (type !== "movie" && type !== "show") continue;
      const endpointType = type === "movie" ? 1 : 2;
      const response = await plexFetch(serverUrl, token, `/library/sections/${encodeURIComponent(String(section.key))}/all?type=${endpointType}`);
      const data = await response.json();
      const rawEntries = data.MediaContainer?.Metadata || [];
      const entries = Array.isArray(rawEntries) ? rawEntries : [rawEntries];
      const normalized = entries.map((item: any) => ({
        ratingKey: String(item.ratingKey || ""),
        title: String(item.title || "Sans titre"),
        year: item.year ? String(item.year) : "",
        addedAt: typeof item.addedAt === "number" ? item.addedAt : 0,
        summary: String(item.summary || ""),
        tagline: String(item.tagline || ""),
        genres: Array.isArray(item.Genre) ? item.Genre.map((genre: any) => String(genre.tag || "")).filter(Boolean) : [],
        directors: Array.isArray(item.Director) ? item.Director.map((person: any) => String(person.tag || "")).filter(Boolean) : [],
        writers: Array.isArray(item.Writer) ? item.Writer.map((person: any) => String(person.tag || "")).filter(Boolean) : [],
        producers: Array.isArray(item.Producer) ? item.Producer.map((person: any) => String(person.tag || "")).filter(Boolean) : [],
        cast: Array.isArray(item.Role) ? item.Role.slice(0, 16).map((person: any) => String(person.tag || "")).filter(Boolean) : [],
        countries: Array.isArray(item.Country) ? item.Country.map((country: any) => String(country.tag || "")).filter(Boolean) : [],
        originalTitle: String(item.originalTitle || ""),
        studio: String(item.studio || ""),
        contentRating: String(item.contentRating || ""),
        releaseDate: String(item.originallyAvailableAt || ""),
        thumb: String(item.thumb || ""),
        art: String(item.art || ""),
        duration: typeof item.duration === "number" ? item.duration : null,
        rating: typeof item.rating === "number" ? item.rating : null,
        childCount: typeof item.childCount === "number" ? item.childCount : 0,
        leafCount: typeof item.leafCount === "number" ? item.leafCount : 0,
        type,
        library: String(section.title || ""),
      }));
      if (type === "movie") movies.push(...normalized);
      else series.push(...normalized);
    }

    const sports = [...movies, ...series].filter((item: any) => {
      const text = [item.title, item.originalTitle, item.summary, item.library, ...(item.genres || [])].filter(Boolean).join(" ");
      return /sport|football|soccer|fifa|uefa|premier league|champions league|world cup|formula\s?1|formula one|f1|grand prix|motorsport|racing|mma|ufc|bellator|one championship|mixed martial|boxing|boxe/i.test(text);
    });
    return NextResponse.json({ connected: true, serverName: sectionsData.MediaContainer?.friendlyName || "Plex", movies, series, sports });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Chargement de la bibliothèque Plex impossible." }, { status: 400 });
  }
}
