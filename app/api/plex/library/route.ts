import { createDecipheriv, createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const PROJECT_ID = "ai-free-movies";
const FIREBASE_API_KEY = "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw";

async function getSignedInUser(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!idToken) throw new Error("Connecte-toi pour accéder à la bibliothèque Plex.");
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Session expirée. Reconnecte-toi.");
  const identity = await response.json();
  if (!identity.users?.[0]?.localId) throw new Error("Utilisateur introuvable.");
  return idToken;
}

function decryptToken(fields: Record<string, { stringValue?: string }>) {
  const secret = process.env.PLEX_CONFIG_SECRET;
  if (!secret || secret.length < 32) throw new Error("Configuration secrète Plex manquante sur le serveur.");
  const key = createHash("sha256").update(secret).digest();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(fields.iv?.stringValue || "", "base64"));
  decipher.setAuthTag(Buffer.from(fields.authTag?.stringValue || "", "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(fields.encryptedToken?.stringValue || "", "base64")),
    decipher.final(),
  ]).toString("utf8");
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
  return { serverUrl: serverUrl.replace(/\/$/, ""), token: decryptToken(fields) };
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
    const idToken = await getSignedInUser(request);
    const { serverUrl, token } = await getPlexConfig(idToken);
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
        genres: Array.isArray(item.Genre) ? item.Genre.map((genre: any) => String(genre.tag || "")).filter(Boolean) : [],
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

    const sports = [...movies, ...series].filter((item: any) =>
      (item.genres || []).some((genre: string) => /sport|football|soccer|formula|racing|mma|boxing|basketball/i.test(genre)) ||
      /sport|football|formula|mma/i.test(item.library || "")
    );
    return NextResponse.json({ connected: true, serverName: sectionsData.MediaContainer?.friendlyName || "Plex", movies, series, sports });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Chargement de la bibliothèque Plex impossible." }, { status: 400 });
  }
}
